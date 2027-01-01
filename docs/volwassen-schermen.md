# RTG-schermen — tweede ontwerpimplementatie

Deze tweede versie volgt op de afwijzing van de eerste: zowel uitstraling als
inhoud misten volwassenheid. De zes aangeleverde beeldplaten zijn het vertrekpunt. De richting is een redactioneel reisproduct met bruikbare
werkruimtes: onderscheid tussen inspireren, kiezen, gegevens invullen,
communiceren en uitvoeren. Merkassets, Bodoni Moda en Inter blijven behouden.

## Reviewen

Open `/ds/atelier.html` op de bestaande RTG-server. De negen schermen zijn
Ontdekken, Selectie, Verblijf, Reisaanvraag, Gesprek, Omgeving, Voortgang,
Agenda en Werkruimte. De houder biedt licht, donker en RTG-bordeaux, met
mobiele, tablet- en desktopbreedte. De nieuwe compositie gebruikt de centrale DS-component `reisregie`, met
schil, inhoud en responsieve regels onder `componenten/reisregie/`. De
reviewhouder staat los van de bestaande toestelvoorbeelden.

Een vast reisdossier verbindt overzicht, programma, selectie en aanvraag.
Verblijven zijn vergelijkbaar in een dialoog; de gekozen accommodatie en
kamervoorkeur gaan mee naar de aanvraag. Dagkeuze, activiteitdetails,
verblijfstabs met toetsenbordbediening, datumcontrole en conceptberichten
zijn lokaal bedienbaar. Deze pagina doet geen API-aanvragen,
slaat geen persoonsgegevens op en verstuurt geen aanvragen of berichten.
Alle inhoud is expliciet fictief. De omgeving is een routeschema, geen
werkelijke kaart. De bestaande repositorybeelden zijn sfeer, geen bewijs
van beschikbaarheid of een partnerrelatie.

## Wat centraal verandert

- Zeven bestaande schermtypen: ruimere collectiehiërarchie, betere leesmaat
  voor taken en gesprekken, gestructureerde detailgegevens, begrensde
  canvasobjecten, responsieve statusbeelden en een sterkere covercompositie.
- Gedeelde componenten: rustige hoeken, minder gesperde labels, duidelijker
  kaarttypografie, zichtbare invoerfocus en tabs die op smalle schermen passen.
- Een herbruikbare dossierindeling met contextkolom en een tijdlijn voor
  agenda's, programma's en voortgang. De kolom wordt onder de inhoud geplaatst
  wanneer de eigen container te smal is.
- Expliciete donker/bordeaux-weergave zet uitsluitend semantische tokens.
  Zonder `data-ds-weergave` blijft het bestaande wereldthema gelden. De
  toevoeging van `--ds-oppervlak-zacht` aan `themabaar` zorgt dat ook
  gespreksvlakken het gekozen thema volgen. Geen nieuwe kleuren of fonts.

De centrale aanpassingen werken door waar bestaande schermen deze componenten
gebruiken. De nieuwe dossiercompositie en de themakeuze zijn in deze wijziging
beoordeeld in het atelier; ze zijn niet automatisch in iedere bestaande
productcontroller ingebouwd.

## Dekking en grens

Basis: `8d0d3f9f2ed95d793fd85a51a5e6c63d90884d85` van `origin/main`.
Lokale werkbranch: `codex/volwassen-schermen`.

De broninventaris van 27 december 2026 telt **332 HTML-bronnen**. Daarvan
kwalificeert de bestaande ontwerpsysteemcontrole **89 productbronnen** als
volledig DS-gemigreerd. Die laatste telling sluit DS-voorbeeldpagina's uit.
De overige bronnen zijn dus niet zonder meer 243 productpagina's: daar
zitten ook reviewbronnen en uiteenlopende migratiestanden tussen.

Dit is een tweede beoordeelbare ontwerpimplementatie van alle negen
schermfamilies uit de referenties, met centrale componentverbeteringen.
Het is **geen voltooiingsclaim voor alle 332 bronnen**. De overgebleven
legacyvormgeving en de routegebonden compositie vereisen migratie met behoud
van controllers, domeingegevens, rechten en bedieningsgedrag. Een globale
CSS-overlay is daarvoor geen geldige vervanging.

## Validatie

Op 27 december 2026 lokaal uitgevoerd:

- `npm run ontwerpsysteem:controle`: geen schendingen; 89 gemigreerde
  productbronnen. Geen normen verruimd of bestaande uitzonderingen toegevoegd.
- `node --test test/ontwerpvoorbeeld.e2e.js test/reizen-ds.e2e.js test/ds-atelier.e2e.js`:
  **16/16 geslaagd, geen skips**.
- Atelier: 9 × 3 × 3 combinaties zonder horizontale overloop; daarnaast smal
  RTL, filteren, datumvalidatie, agenda, lokale invoerovername en veilig
  tekstueel renderen van conceptberichten. Ook vergelijking, detailselectie,
  tabbediening en knopcontrast in drie thema's zijn getest. Geen schrijvende
  netwerkverzoeken.
- Bestaand TravelOS: coverbediening, reislijst, gesprekken/gezelschap,
  beeldvoorkeuren, reisacties en breedtes 320/820/1440 plus 390 RTL.
- Visuele inspectie van desktopwerkruimte, cover, collectie en mobiele
  detail-, formulier-, gesprek- en agendaschermen. Daarbij is de coverkleur
  hersteld zodat tekst ook zonder een extra hostklasse leesbaar blijft.

Niet geclaimd: volledige WCAG-audit, alle productroutes visueel goedgekeurd,
iOS Safari/Android-apparaatacceptatie, performancekwalificatie, remote CI of
productierelease. De wijzigingen zijn lokaal; geen merge of deployment.

## Resterende platformuitrol

1. De nieuwe composities toetsen in echte dossiers en agenda's met lege,
   gevulde, fout-, laad- en beperkte-toegangstoestanden.
2. De 332 bronnen per bestaande eigenaar en schermtype afhandelen; de
   stijlinventaris levert de actuele laadpaden en onzekerheden. Per route
   legacyvormgeving verwijderen, geen nieuwe laag eroverheen zetten.
3. TravelOS, de centrale schil en WorkOS eerst; daarna de overige werelden.
   Gedeelde componenten behouden één eigenaar in `public/ds/`.
4. Per migratie toetsenbord, RTL, mobiele schermen, echte domeinhandelingen
   en visuele acceptatie aantonen. Pas daarna de platformuitrol afsluiten.

## Verfijning — ontwerpreview 03

Op verzoek zijn knoppen als compacte tekstacties met een fijne lijn uitgevoerd,
met behoud van de centrale aanraakmaat en zichtbare toetsenbordfocus.
Kaartvlakken en kaderlijnen rond inhoud zijn vervangen door open secties.
Fotografie deelt de uitlijning met de tekst; de overzichtskop heeft een rustige
beeld-tekstcompositie. Beelden hebben iets minder verzadiging en consistentere
uitsneden. Vergelijkvakjes hebben een klein visueel teken binnen het bestaande
ruime bedieningsvlak. De drie kleurstanden behouden hun tekstcontrast.

Deze verfijning wordt op dezelfde private Sites-preview gepubliceerd. De
GitHub-productieomgeving en bestaande productcontrollers worden niet uitgerold.

## RTG-signatuur — ontwerpreview 04

De vier door de eigenaar aangeleverde merkvoorbeelden bepalen deze verfijning.
De bestaande originele assets worden ongewijzigd gebruikt: volledige naamlogo
met slogan, painted horizon, colourfield en geschilderde lippen. Het lichte
reviewthema gebruikt helder wit met het exacte bordeaux en goud uit de centrale
merktokens. Bordeauxkoppen en de terugkerende kleurband verbinden alle negen
schermen. De ontdekpagina geeft de originele kunstwerken een eigen plaats;
werkgegevens en formulieren blijven op egale vlakken. De subtiele acties van
versie 03 blijven behouden. Dezelfde private preview wordt bijgewerkt.

## Merkdetails in bediening — ontwerpreview 05

De eigenaar verduidelijkt dat de merkbeelden referenties voor gevoel en kleuren
zijn, geen verplichte inhoud. Logo, penseelband en kunstbeelden zijn daarom
uit de preview verwijderd. Titels en labels zijn weer inktkleurig. Het bestaande
RTG-palet verschijnt in een haarfijne lijn bij hover, toetsenbordfocus, selectie
en indrukken. Hover is beperkt tot apparaten met een fijne aanwijzer; touch
heeft eigen drukfeedback. Disabled controls blijven stil. Reduced motion
schakelt de overgang en drukverplaatsing uit; forced colors heeft een gewone
selectielijn. Leesbaar tekstcontrast en zichtbare focus blijven behouden.

Alle vijf atelier-browsertests slagen, inclusief het nieuwe interactiegedrag,
naast de bestaande controle van negen schermen in drie thema's en breedtes.

## Speelse functionele kleur — ontwerpreview 06

Het dikke kader uit de mobiele screenshots was de focusrand van de
programmatig gefocuste paginatitel. Alleen de niet-bedienbare h1 verliest
die rand; de focusverplaatsing voor voorlezen en de focusranden op echte
bediening blijven bestaan. Koppen gebruiken het lichtere displaygewicht.

Navigatie-iconen, agendadagen, tijdlijnen, gespreksranden, voortgang en
kaartdelen delen vier subtiele kleuraccenten uit het bestaande RTG-palet.
Selecties hebben een zachte kleurgrond, ook zonder hover op mobiel.
Licht en donker krijgen afzonderlijke leesbare tinten. De kaart is op
mobiel compacter, met grotere labels. Geen nieuwe logo- of kunstbeelden.

## Edge in de preview — ontwerpreview 07

Eén vaste Edge-balk is nu aanwezig op alle negen schermen, met de bestaande
centrale ds-edge-componentvorm. Home, Werelden, Rahul, Acties en Menu zijn
bedienbaar. Op mobiel opent een modaal onderpaneel, op desktop een modaal
zijpaneel. Context komt uit het huidige scherm en het lokale reisformulier.
Een wens via Rahul gaat naar het lokale concept; er is geen live AI of
verzending. Werelden benoemt alleen het beschikbare TravelOS-voorbeeld.

Dit is een ontwerpweergave en geen tweede productie-Edge: de echte appschil
en bevoegdheden blijven bij de canonieke loaders uit EDGE.md. Een extra
browsertest controleert positie, context, Escape, ARIA, navigatie en
het meenemen van een wens. De zes atelier-tests slagen.


## Ontwerpreview 08 — Edge als capsule

De door de eigenaar aangeleverde capsule-referentie en merkfilm zijn verwerkt in de bestaande atelierpresentatie. Eén donkere glazen balk met haarfijne champagne contour, originele geschilderde RTG-lippen centraal en uitsluitend iconen. Toegankelijke namen blijven aanwezig via aria-label; er staan geen zichtbare onderschriften onder de iconen. Kleurtinten verschijnen bij hover, aanraken en toetsenbordfocus. Minder beweging wordt gerespecteerd.

De balk wisselt lokaal tussen navigatie, apps (agenda, omgeving, berichten) en reiswensinvoer. Acties en menu openen een bijpassend paneel boven de capsule; Escape herstelt de bediening. Invoer gaat uitsluitend naar het bestaande lokale reisconcept. Geen gesimuleerde telefonie, externe berichten of live AI. De canonieke productiecontrollers zijn niet vervangen; dit is de privé ontwerpreview, geen productie-uitrol.

Gecontroleerd: zes browserproeven geslaagd (negen schermen, drie thema's, drie containerbreedtes, lokale formulieren, contrast, toetsenbord en Edge-modi); ontwerpsysteemcontrole zonder schendingen. Mobiele screenshots van navigatie, geopend paneel, apps en invoer geïnspecteerd, inclusief 320px breedte.


## Ontwerpreview 09 — Edge tijdens scrollen

Na 24px verticale scrollbeweging krimpt Edge naar de centrale lippen. Alleen het capsulemateriaal wordt 95% transparant (opacity .05); de lippen behouden hun zichtbaarheid en een aanraakvlak van minimaal 44px. Tikken ontvouwt de navigatie in 460ms met rustige vertraging. De eerste tik activeert niet tevens Rahul. Verborgen acties zijn inert en verdwijnen uit de toetsenbord- en toegankelijkheidsnavigatie. Een korte rustperiode na openen voorkomt terugklappen door resterende scrollbeweging. Actieve invoer en modale keuzes worden niet ingeklapt. Minder beweging schakelt de overgang uit.

Zeven browserproeven geslaagd, inclusief in-/uitklappen, transparantie, aanraakvlak, behoud van invoer en reduced motion. Mobiele open/dichte toestand visueel gecontroleerd. Alleen de privé ontwerpreview is bijgewerkt.


## Ontwerpreview 10 — geen halo of lichte drukvlakken

De eigenaar corrigeert de resterende rand rond de lippen. De ingeklapte materiaalpseudo-laag heeft nu opacity 0 in plaats van .05; de lippenknop krijgt ook bij aanraken geen achtergrond of schaduw. Het aanraakvlak en toetsenbordfocus blijven beschikbaar.

De geopende capsule en het paneel hebben een ondoorzichtige donkere materiaalondergrond, zodat achterliggende tekst niet doorschemert. Het paneel krijgt eigen donkere oppervlaktetokens; actieve links erven geen licht paginavlak meer. De native WebKit tap-highlight is alleen binnen Edge uitgezet en vervangen door de bestaande lokale drukstaat. Dialogfocus start op de titel, de sluitknop houdt bij toetsenbordbediening een fijne zichtbare focuslijn.

Acht browserproeven geslaagd; donkere aanraakstaten in drie thema's, titel- en toetsenbordfocus, verdwijnen van het compacte materiaal en bestaande interacties. Mobiele screenshots ook in Playwright WebKit gecontroleerd; geen fysieke iPhone-test. Ontwerpsysteemcontrole zonder schendingen. Privépreview bijgewerkt, geen productie-uitrol.


## Referenties doorvertalen naar de applicatiecode — 27 december 2026

De elf nieuwe referentiebeelden vormen één samenhangende richting. Ze zijn geen
bewijs van aanwezige voorraad, afspraken, betalingen of verstuurde berichten.
De bestaande zeven schermtypen blijven de eigenaar van de vorm; de bestaande
appcontrollers blijven eigenaar van inhoud en uitvoering.

| Referentie | Gedeelde code | Edge-inhoud |
| --- | --- | --- |
| Agenda, drie modi | `componenten/dagkalender.css`, `thema/weergave.css` | Afspraak, datum en bestaande agenda-acties |
| Gesprek | `schermen/gesprek.css` | Invoer via de gesprekseigenaar; concept behouden |
| Omgeving / canvas | `schermen/canvas.css` | Selectie en beschikbare objectacties |
| Status | `schermen/status.css` | Alleen door de eigenaar aangeboden herstel- of vervolgactie |
| Detail, drie modi | `schermen/detail.css` | Acties van het werkelijk geopende object |
| Tablet / desktop | `schermen/collectie.css`, bestaande wereldwerkruimte | Acties van het actieve werkblad, via framecontract |
| Cover / wereldhuizen | `schermen/cover.css` | Wereld binnengaan en bestaande persoonlijke beeldkeuze |
| Collectie | `schermen/collectie.css`, `componenten/chip.css` | Filters, selectie en beschikbare vervolgacties |
| Taak | `schermen/taak.css`, `componenten/knop.css` | Bestaande formulieractie; geen tweede uitvoering |
| Documenten | `componenten/daginhoud.css` | Upload, mappen en geselecteerd document via bestaande eigenaar |
| Berichten | `componenten/communicatie.css` | Nieuw gesprek, bellen, porren en antwoordhulp van de gesprekseigenaar |
| RTmail | `componenten/postvak.css` | Alle post, nieuw bericht en bestaande concepten |
| Mall | `componenten/winkel.css` | Selectie bekijken, vergelijken en bewaren indien beschikbaar |

De echte DS-shell laadt nu dezelfde vrijstaande Edge op alle aangesloten
hosts. Iconen hebben toegankelijke namen en tooltips, geen onderschriften.
Na scrollen klapt navigatie in tot de lippen met 5% dekking, zonder capsule,
rand of achtergrond. Aanraken opent de bestaande balk. Een open actieblad,
toetsenbordfocus, Rahul-invoer of object-/berichtmodus wordt niet automatisch
weggeklapt. Verminderde beweging en systeemcontrast blijven ondersteund.

Het Edge-menu biedt Licht, Donker en RTG Bordeaux. De keuze wordt als lokale
weergavevoorkeur bewaard en bij navigatie/herladen teruggezet. Dit slaat geen
persoonlijke context of autorisatie op. Wereldidentiteit en broninhoud blijven
bestaan. Foto's zijn geen voorwaarde om een scherm te vullen.

Dekking: de DS-controle telt nu 95 gemigreerde documenten. Ook de echte
Berichten-, RTmail- en Mall-hosts laden uitsluitend DS en de lokale fonts.
Hun inline stijlen en oude gedeelde vormlagen zijn vervangen; hun bestaande
controllers en domeinroutes blijven eigenaar. Dit is geen kwalificatie van alle RTG-applicaties.

Validatie van deze wijziging: `test/ds-schermen-edge.e2e.js` controleert de echte
Agenda-, Documenten- en Reizen-hosts op 390, 820 en 1440 pixels in alle drie
modi, themabehoud bij herladen, iconennamen, inklappen en behoud van invoer.
Dit zijn gastschermen en UI-contracten; geen bewijs van ingelogde domeinmutaties.
De bestaande atelierproeven blijven afzonderlijk voorbeeldinhoud testen.


### Vervolg: Berichten, RTmail en Mall

De drie resterende voorbeeldapps zijn in hun werkelijke HTML-host gemigreerd.
De componenten gebruiken dezelfde kleuren, typografie, focus- en doelmaten.
Overbodige sociale en winkelpresentatielagen zijn verwijderd. Berichten houdt
zijn twee panelen, RTmail zijn aandacht/gesprek/werk en volledige postvak,
Mall zijn actuele bronprojectie en volledige catalogus. Aanbieders en selectie
staan in horizontale, met toetsenbord bereikbare rijen. Generieke productfoto's
worden niet als werkelijk aanbod gepresenteerd.

De browserproef `test/ds-appkamers.e2e.js` controleert drie thema's op 390,
820 en 1440 pixels, RTL, één Edge en afwezigheid van oude stijlbladen. Daarnaast
bewaart en heropent zij een echt mailconcept via Edge zonder verzendaanroep,
en selecteert, vergelijkt en doorzoekt zij werkelijk lokaal Mall-aanbod.
De bestaande Comm-, communicatiebediening- en postvakproeven bewaken onder
meer expliciet verzenden, conceptbehoud, dubbele submit, ingebedde audio/video,
archiveren, zoeken en sterren. Media wordt in de bedieningstest lokaal
nagebootst; daarmee is geen gesprek tussen twee echte apparaten bewezen.

Bij de migratie zijn een dubbele postvakweergave na het verplaatsen door de
wereldwerkruimte en overlap van Edge met de conceptenlijst hersteld.
Deze controles zijn lokale ontwikkelvalidatie, geen productiekwalificatie.


### Vervolg: Mijn Mall

Ook het persoonlijke vervolgscherm gebruikt de gedeelde DS-root, de drie
weergavemodi en één Edge. De oude inline stijl en losse wereldnavigatie zijn
verwijderd. Winkelonderdelen staan als rustige, scrollbare tabs boven de inhoud;
de bestaande hashlinks blijven werken. Lijsten, bewaarde objecten, bestellingen,
zaakpost en aanvragen behouden hun domeincontrollers en bronstatussen.

Edge biedt Nieuwe lijst en Nieuwe reismand alleen in Bewaard aan, en Vraag
plaatsen alleen in Meer. De oorspronkelijke knoppen blijven de uitvoering
bezitten. Het formulier krijgt expliciete toegankelijke veldnamen. De browserproef
controleert de echte host op drie breedtes en in drie modi, bewaart een lijst
via Edge, leest haar na herladen terug en controleert de acties na tabwisseling.
Dit is lokale ontwikkelvalidatie; de open release- en kwalificatiepunten blijven gelden.


### Vervolg: aanbod, mand en retouren

Het ledenscherm Commerce gebruikt dezelfde DS-root en Edge. De oude inline CSS
is verwijderd. Aanbod en handelingen staan voorop; de volledige meting van de
beschikbare mogelijkheden blijft bereikbaar onder een uitklapbare samenvatting.
De lege mand krijgt een leesbare status met een duidelijke terugweg naar aanbod.

Edge biedt toegang tot mand en retouren en gebruikt de bestaande wisbediening.
Leegmaken is pas beschikbaar na een geladen, niet-lege mand. De browserketen
gebruikt twee echte lokale verkopers, controleert de gescheiden afrekeningen,
bereidt een retour voor zonder uitvoering en maakt de mand via Edge leeg.
De server bevestigt daarna de lege mand. De bestaande afhandeling van vertraagde
verkopersantwoorden en geweigerde retourstappen blijft beproefd.

De schermmatrix omvat Commerce in drie thema's op mobiel, tablet en desktop,
inclusief RTL en één Edge. Geen echte betaling, externe levering, volledige
platformmigratie of productiekwalificatie wordt hiermee geclaimd.


### Vervolg: ondernemersbeheer van verkoopwegen en retouren

De leveranciershost gebruikt DS voor alle drie de weergavemodi en één Edge.
Edge laat een verkoopweg voorbereiden en als concept aanmaken via de bestaande
leverancierssessie. Publiceren, retourbesluiten en uitbetalen behouden hun eigen
bediening en domeincontroles. Retourvelden zijn toegankelijk benoemd. Technische
uitleg over los beheerde instellingen is vervangen door compacte ondernemerstaal.

De echte lokale browserketen maakt via Edge een concept aan, leest het na
herladen terug en behandelt een aangevraagde retour via aanvaarden, beoordelen
en afhandelen. Een gedeeltelijke vergoeding van 500 cent staat daarna klaar;
de betaalroute is niet aangeroepen en de server meldt geen uitvoering. Dezelfde
host is gemeten op 390, 820 en 1440 pixels in drie modi en RTL, met één Edge en
zonder legacy-stijlbladen. Bewegingsreductie maakt de visuele themameting stabiel.
Dit bewijst geen echte uitbetaling of volledige productiekwalificatie.

### Vervolg: zakelijk RTmail-postvak

Het postvak van de zaak gebruikt de DS-root, drie kleurmodi en één Edge.
Berichtlijsten hebben dunne scheidingen en rustige typografie. Opstellen en
antwoorden worden vanuit de actuele schermbediening aan Edge aangeboden;
versturen blijft een expliciete handeling in het formulier. De bestaande
leverancierssessie, afzendercontrole en blokkade op onvertrouwde links blijven
bij de bestaande postvakcontroller. Formuliervelden hebben gekoppelde labels.

De browserproef gebruikt een geïsoleerde lokale server: via Edge voorbereiden,
expliciet intern versturen, precies één verzonden bericht teruglezen na herladen
en werkmail voorbereiden. De host past op 390, 820 en 1440 pixels in licht,
donker en bordeaux en in RTL. Alleen DS- en fontstijlen zijn actief.
Dit is geen bewijs van externe e-mailbezorging of productiekwalificatie.

### Vervolg: concierge-bureau

Het bestaande kantoor voor concierge-verzoeken gebruikt de DS-root en één Edge.
De secties Privékantoor, Rendez-vous, arrangementen, Circles en algemene
verzoeken blijven bij hun bestaande controllers en autorisatie. Edge brengt de
medewerker naar een werksectie; besluiten en bevestigingen blijven gekoppeld
aan het concrete verzoek. Formuliervelden zijn toegankelijk benoemd. Geweigerde
secties tonen een compacte melding met de volledige toegangsreden uitklapbaar.

De bestaande browserketen is uitgebreid: vanuit Edge naar het privékantoor,
voorstel voorbereiden, akkoord door het lid, vertraging doorrekenen, berichten
pas na controle versturen en afronden. De host is daarnaast gemeten in drie
kleurmodi op 390, 820 en 1440 pixels en RTL, met één Edge en uitsluitend DS- en
fontstijlen. De gedeelde kantoorcode blijft voor drie persoonlijke werksecties
geweigerd. De proef is lokaal en bewijst geen productie- of externe levering.

### Vervolg: Aandacht en persoonlijke relaties

Aandacht gebruikt de DS-root met rustige lijsten, toegankelijke relatieknoppen
voor toetsenbordgebruik en Edge-acties die aansluiten op lijst of detail.
Bewaren en giften noteren gebruiken de bestaande ledenroutes. Een gift is
expliciet een persoonlijke notitie, geen bestelling of betaling. De oude
wereldbalk en sociale overlays zijn vervangen door de gedeelde Edge en compacte
links naar agenda, berichten en privé. De relatiesecretaris blijft bereikbaar.

De echte lokale browserketen bewaart via Edge een relatie, opent het detail met
het toetsenbord, noteert een gift, herlaadt en wijzigt een notitie. De server
bevestigt de opgeslagen gift. Drie kleurmodi op mobiel, tablet en desktop, RTL,
één Edge en uitsluitend DS/fontstijlen zijn gecontroleerd. De weergavelaag geeft
ook de native browserbediening de juiste lichte of donkere kleurmodus; het
datumveld is daarop getoetst. Geen externe bestelling of productiekwalificatie.

### Vervolg: Table, gasten en menu

Table gebruikt de DS-root met drie kleurmodi en één Edge. Gelegenheden zijn
met het toetsenbord te openen. Edge biedt bewaren en de handelingen bij de
geopende gelegenheid; de bestaande ledenroutes blijven eigenaar van opslag.
Het scherm benoemt dat het om persoonlijke planning gaat, zonder reservering
of uitnodiging. Gasten, dieetwensen en menu blijven bij de gekozen gelegenheid.

De browserketen bewaart via Edge, opent met het toetsenbord, voegt een gast en
gerecht toe, leest beide na herladen terug en verwijdert alleen de gast. De
server bevestigt dat het menu behouden blijft. Drie kleurmodi op 390, 820 en
1440 pixels, RTL, één Edge en uitsluitend DS/fontstijlen zijn gecontroleerd.
De bestaande domeintests blijven groen. Geen externe reservering, verzending
of productiekwalificatie wordt hiermee geclaimd.

### Vervolg: Garderobe en vakcontacten

Garderobe gebruikt de DS-root, drie kleurmodi en één Edge. Kledingstukken en
vakcontacten worden via de bestaande ledenroutes bewaard. Edge biedt de twee
bewaaracties; invoervelden en verwijderknoppen hebben toegankelijke namen.
Het adresboek benoemt expliciet dat toevoegen geen bericht of opdracht verstuurt.

De lokale browserketen bewaart een kledingstuk via Edge en een vakcontact via
het formulier, leest beide na herladen terug en verwijdert alleen het kledingstuk.
De server bevestigt dat het vakcontact behouden blijft. Drie kleurmodi op 390,
820 en 1440 pixels, RTL, één Edge en uitsluitend DS/fontstijlen zijn gecontroleerd.
De zes gerichte browser- en domeintests slagen. Mobiel en desktop zijn visueel
bekeken. Dit is lokale validatie, geen externe levering of productiekwalificatie.

### Vervolg: Memo en de bestandenkluis

Memo gebruikt de DS-root met rustige opnametijd, drie kleurmodi en één Edge.
Edge leest de actuele knoptekst: Neem op vóór de opname, Stop en bewaar tijdens
de opname. De bestaande mediapoort en kluisroutes blijven eigenaar van toegang
en opslag. De bestandenkluis is ook vanuit Edge bereikbaar. De audiobron wordt
alleen aan een gecontroleerd HTMLMediaElement toegewezen.

De browserproeven hernoemen een memo en lezen hem na herladen terug, controleren
de transcript-samenvatting en verwijderen via de bestaande documentcapability.
Een tweede proef neemt via Edge op en bewaart bij vertraagd mapopzoeken; na
herladen blijft precies één bestand in de memomap staan. Een geweigerde
microfoon maakt geen tweede bestand. Microfoon en recorder zijn in deze proef
vervangen door testdubbelgangers; fysieke opname en afspelen zijn niet bewezen.
De kluisserver en opslag zijn echt. Vijf gerichte browser- en domeintests slagen.
Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en uitsluitend DS/fontstijlen
zijn gecontroleerd; mobiel en desktop zijn visueel bekeken. Geen productiekwalificatie.

### Vervolg: Doelen en Gedachtenboek

Beide persoonlijke schermen gebruiken de DS-root met drie kleurmodi, rustige
schrijfvelden en één Edge. Doelen biedt toevoegen vanuit Edge; Gedachtenboek
biedt notitie bewaren. De bestaande sectiekeuze, serverroutes, bevestiging bij
verwijderen en hulpkaart blijven bij hun huidige eigenaar. Notitietekst wordt
niet als Rahul-context aangeboden in de gecontroleerde browserketen.

De 17 gerichte browser- en domeintests slagen. Doelen voegt via Edge toe, legt
een meting vast, verschuift de streefdatum en behoudt de voortgang na herladen.
Gedachtenboek bewaart via Edge, behoudt een notitie bij de bestaande hulpkaart,
leest terug na herladen en bewijst annuleren en bevestigen van verwijderen.
De bestaande domeinproeven blijven ook de toegang en privacygrenzen bewaken.
Drie kleurmodi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
DS/fontstijl- en scriptketen zijn gecontroleerd. Mobiel en desktop zijn visueel
bekeken. De gedeelde browserhelper hergebruikt de bestaande DS-proeven.
Dit is lokale validatie; de volledige migratie en productiekwalificatie blijven open.

De aanvullende veiligheids- en grensregressies slagen eveneens: de laatste
gezamenlijke run telt 34 geslaagde tests, inclusief de 17 hierboven. De gedeelde
veiligheidsmodule gebruikt een bestaande opmaakklasse in plaats van een oude
hulpklasse. De repositorycontrole slaagt.

### Vervolg: Tijdlijn

Tijdlijn gebruikt de gedeelde DS-root, persoonlijke typografie en één Edge.
Edge biedt verversen en de bijbehorende doelen openen. De bestaande bronnen,
chronologie, lege toestand en melding bij ontbrekende brongegevens blijven
zichtbaar. Het scherm schrijft geen nieuwe gebeurtenissen of interpretaties.

De acht gerichte browser- en domeintests slagen. De browserketen leest een echt
serverdoel via Edge terug, opent Doelen, keert terug en controleert een gedeeltelijke
bronstoring en herstel. Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de
transitieve DS/fontstijl- en scriptketen zijn gecontroleerd. De mobiele en
desktopweergave zijn visueel bekeken. De ontwerpsysteemcontrole slaagt met
104 gemigreerde schermen. Dit is lokale validatie; platformbrede migratie en
productiekwalificatie zijn nog niet voltooid.

De repositorycontrole slaagt. De 912 verlopen APPWERKT-bewijzen blijven een
afzonderlijk open kwalificatiepunt; deze controle ververst ze niet.

### Vervolg: Cellier

Cellier gebruikt de gedeelde DS-root, drie kleurmodi en één Edge. De actie
Fles vastleggen gebruikt de bestaande domeinroute. Voorraad, herkomst, waarde
en drinkvenster blijven in het eigen kelderregister; schenken is een
voorraadwijziging en geen bestelling. Verwijderen vraagt de bestaande bevestiging.
De sectiekeuze en sommelierfunctie blijven bij hun huidige eigenaar.

De laatste gezamenlijke run telt 19 geslaagde browser- en domeintests. De echte
browserketen bewaart via Edge, leest terug na herladen, vermindert de voorraad
en bewijst annuleren en bevestigen van verwijderen. Drie modi op 390, 820 en
1440 pixels, RTL, één Edge en de transitieve stijl- en scriptketen zijn
gecontroleerd. Invoer op mobiel en de kelder op mobiel en desktop zijn visueel
bekeken. Modelkwaliteit is hiermee niet gekwalificeerd.

De repositorycontrole slaagt. De ontwerpsysteemcontrole telt 105 gemigreerde
schermen zonder schendingen. De volledige migratie, 912 verlopen APPWERKT-bewijzen
en productiekwalificatie blijven open.

### Vervolg: Vertaler

Vertaler gebruikt de gedeelde DS-root en drie kleurmodi. De taalkeuzes krijgen
op mobiel voldoende ruimte; Edge biedt talen wisselen, kopiëren en lokaal
bewaren. Reiszinnen en bewaarde zinnen zijn native knoppen met toetsenbordbediening.
De bestaande spraakpolicy en domeinroutes blijven behouden. De herkomstmeldingen
voor woordenboek en handmatige route hebben een eigen kleine presentatiemodule.

Een ingetypte wijziging maakt het vorige resultaat direct onbruikbaar voor
kopiëren en bewaren. Vertraagde antwoorden van een eerdere invoer worden
genegeerd. Verbindingsuitval krijgt een zichtbare melding en laat die acties
geblokkeerd. Zo wordt een oude vertaling niet bij een nieuwe bronzin bewaard.

Elf gerichte browser- en domeintests slagen, plus 25 aanvullende regressies voor
spraakpolicy, bronmeldingen en presentatierollen. De browserketen gebruikt het
echte woordenboek, bewaart via Edge, leest terug na herladen en opent een
reiszin met Enter. Vertraagde antwoorden en netwerkuitval zijn gecontroleerd
geïnjecteerd; drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
stijl- en scriptketen zijn gecontroleerd. Mobiel en desktop zijn visueel bekeken.
Werkelijke microfoon-, klembord- en spraakuitvoer zijn hiermee niet gekwalificeerd.
De ontwerpsysteemcontrole telt 106 schermen zonder schendingen. De volledige
migratie, 912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

De definitieve repositorycontrole voor deze stap slaagt.

### Vervolg: Maison

Maison gebruikt de gedeelde DS-root, drie kleurmodi en één contextuele Edge.
Personeelscontact, huishoudelijke taak en logboeknotitie bewaren gebruiken
de bestaande domeinroutes. Sectiekeuze, taaktoewijzing, datum, afronden,
heropenen en verwijderen blijven bij de huidige eigenaar. Het vinkje blijft
visueel klein met het centrale ruime aanraakvlak. Namen in taakmetadata worden
als tekst weergegeven. Er zijn geen nieuwe personeels- of communicatiebevoegdheden.

Zes gerichte browser- en domeintests slagen. De browserketen bewaart alle drie
onderdelen via Edge, herlaadt, controleert de servergegevens, heropent een taak
en verwijdert alleen die taak. Personeelscontact en logboek blijven behouden.
Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve stijl- en
scriptketen zijn gecontroleerd. De huismeesterfunctie krijgt hiermee geen
kwalificatie voor modelkwaliteit of zelfstandige uitvoering.

De ontwerpsysteemcontrole telt 107 gemigreerde schermen. De volledige migratie,
912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

Mobiel en desktop zijn visueel bekeken. De repositorycontrole slaagt.

### Zaakdoos: actuele status met Edge

Het Zaakdoos-scherm gebruikt de centrale DS-root, drie modi, rustige statusaccenten
en één Edge. Status verversen verwijst naar de bestaande leeshandeling; er is
geen nieuwe uitvoerings- of herstelbevoegdheid toegevoegd. Een onbereikbaar of
ongeldig statusantwoord wordt niet langer als 'geen doosmodus' weergegeven.
Bij onzekerheid verdwijnt het oude statuspaneel en verschijnt een herhaalbare
melding. Een ontbrekend dagrapport heet 'niet beschikbaar'.

De browserproef controleert de echte host zonder doosmodus en vervolgens
gecontroleerde statusantwoorden voor online, lokaal, serverfout, heropenen en
herstel. Dit is bewijs voor de schermlogica, niet voor fysieke hardware,
netwerkfailover of disaster recovery. De proef controleert bovendien drie modi
op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve DS-laadketen.
De ontwerpsysteemcontrole telt 108 gemigreerde schermen. Volledige migratie,
912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

De browserproef slaagt zonder overslagen. Mobiel en desktop zijn visueel
bekeken. De definitieve repositorycontrole slaagt.

### Nieuws: redactionele leesruimte en artikelcontext

RTG Nieuws gebruikt de centrale DS-root, de drie modi en één Edge. Rubrieken
hebben een benoemde actieve toestand; artikeltitels zijn echte knoppen die met
het toetsenbord openen. De leesruimte behoudt auteur, datum, tekst en de
herkomst van Rahuls antwoord. Edge biedt op het artikel 'Alle artikelen' en
'Vraag over dit artikel', via de bestaande domeinroutes. Vertraagde antwoorden
op een verlaten artikel worden niet in een nieuw geopend artikel weergegeven.

De browserketen leest daadwerkelijk gepubliceerd redactiewerk, filtert een
rubriek, opent met Enter en vraagt via Edge een lokale samenvatting. Een
gecontroleerd vertraagd antwoord toetst de scheiding tussen artikelcontexten.
De bestaande redactietests blijven de publicatiegrenzen controleren. Drie modi,
390/820/1440 pixels, RTL, één Edge en de transitieve DS-laadketen worden gemeten.
Op mobiel is extra scrollruimte gereserveerd boven de vaste acties, met een
bereikbaarheidscontrole voor de bronvermelding. Modelkwaliteit en productie
worden hiermee niet gekwalificeerd.

De gedeelde Uitvoer-owner behoudt bij herplaatsing nu zijn DS-container, ook
wanneer de werkruimte verandert. Voorheen kon de knop rechtstreeks uit die
container worden verplaatst. De dagelijkse-apps-proef opent een ingeklapte
Edge vóór de taalwissel, net zoals een gebruiker dat doet. De exportproeven
controleren dialoog, focusherstel, exportbytes en de bundelbron. De verplichte
websitebeelden zijn opnieuw uit de echte app vastgelegd waar hun bron wijzigde.
De ontwerpsysteemcontrole telt 109 gemigreerde schermen; volledige migratie,
912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

Alle 14 gerichte tests slagen zonder overslagen. Mobiel en desktop zijn
visueel bekeken.
De definitieve repositorycontrole slaagt.

### Voeding: weekplanning met contextuele Edge

Voeding gebruikt de centrale DS-root, de drie modi en één Edge. Het weekplan,
maaltijdformulier en de geheugensteun uit het zorgprofiel behouden hun bestaande
domeineigenaar. De grensinformatie blijft zichtbaar. Edge voert 'Maaltijd
toevoegen' uit via dezelfde knop en route; tijdens het verzoek is de knop
uitgeschakeld. Een opslagfout behoudt de ingevoerde tekst. Er worden geen
voedingsberekeningen, allergenencontroles of nieuwe deelrechten toegevoegd.

Negen gerichte tests slagen zonder overslagen. De browserketen voegt via Edge
een maaltijd met notitie toe, herlaadt, controleert de behouden gegevens, toont
een gecontroleerde opslagfout en verwijdert vervolgens de bestaande maaltijd.
De bestaande domeinproeven bewaken onder meer de planningsperiode, accountgrens
en het onderscheid tussen een geheugensteun en een veiligheidscontrole.
Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve DS-laadketen
zijn gecontroleerd. Mobiel en desktop zijn visueel bekeken.

De ontwerpsysteemcontrole telt 110 gemigreerde schermen. Volledige migratie,
912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.
De repositorycontrole slaagt.

### Medicijnen: eigen lijst en aftekeningen met Edge

Medicijnen gebruikt de centrale DS-root, de drie modi en één Edge. 'Middel
toevoegen' gebruikt de bestaande invoer en domeinroute. De knop blijft tijdens
het verzoek uitgeschakeld; fouten behouden de invoer. De uitleg over wat RTG
niet beoordeelt blijft zichtbaar. Voorraad, aftekenen, terugdraaien en verwijderen
blijven bij de bestaande eigenaar, zonder nieuwe doseer- of deelbevoegdheid.

Twaalf gerichte browser- en domeintests slagen zonder overslagen. De browserketen
voegt via Edge toe, herlaadt, vult voorraad in, tekent af en draait terug. Een
gecontroleerde opslagfout behoudt de invoer. Annuleren van verwijderen bewaart het
middel; bevestigen verwijdert het ook na herladen. Drie modi op 390, 820 en 1440
pixels, RTL, één Edge en de transitieve DS-laadketen zijn gecontroleerd. De
bestaande domeinproeven bewaken onder meer onbekende voorraad en de afzonderlijke
toestemming voor de noodkaart. Dit is geen medische productkwalificatie.

De ontwerpsysteemcontrole telt 111 gemigreerde schermen. Volledige migratie,
912 verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.
Mobiel en desktop zijn visueel bekeken. De repositorycontrole slaagt.

### Gereedschap: rekenen en tijd met contextuele Edge

Gereedschap gebruikt de centrale DS-root en drie modi. Rekentoetsen, keuzelijsten,
wekkers en wereldklokken delen dezelfde dunne lijnen en rustige kleuraccenten.
Het actieve onderdeel heeft een benoemde navigatiestatus; gesloten onderdelen
zijn ook voor hulptechnologie verborgen. Edge biedt de bestaande acties voor
wekker, timer en wereldklok uitsluitend bij het geopende onderdeel.

De bestaande serverklok blijft eigenaar van wekkers en timers. Instelknoppen
blokkeren tijdens hun verzoek. Een ontbrekende bevestiging of serverfout geeft
geen succesmelding en wist de invoer niet; er is geen automatische herhaling.
Dit voegt geen EAP-kwalificatie of garantie op achtergrondbezorging toe.

Drie gerichte tests slagen zonder overslagen. De browserproef controleert
rekenen, btw, rekening delen, instellen via
Edge, herladen, een echt serveralarm via SSE, stopwatchrondes en lokaal bewaarde
wereldklokken. Een gecontroleerde 503 zonder JSON behoudt de invoer en maakt geen
extra wekker. Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
DS-laadketen worden gecontroleerd. De twee domeinproeven bewaken de rekenmotor en
het eenmalig afgaan van de serverklok; dit is geen proef met fysieke luidsprekers.

Volledige schermmigratie, verlopen APPWERKT-bewijzen en productiekwalificatie
blijven open.
Mobiel en desktop zijn visueel bekeken. De ontwerpsysteemcontrole slaagt met
112 gemigreerde schermen.
De repositorycontrole slaagt.

### Bellen met RTG: gesprek en Edge in hetzelfde ontwerpsysteem

Het ledenbelscherm laadt alleen de centrale DS-root. De startkeuze, weigering,
gespreksstatus, videovlakken en meeleesbaan gebruiken dezelfde drie modi. Edge
biedt bellen, videobellen, een meekijksessie starten, scherm delen en ophangen
via de bestaande schermeigenaar. Schermdelen blijft uitgeschakeld totdat een
medewerker verbonden is. Een lopend startverzoek blokkeert de andere startknoppen.

De browserproeven gebruiken echte RTG-routes en WebRTC met gesimuleerde camera,
microfoon en schermkiezer. Ze controleren pasrechten, de weg naar menselijke
hulp, starten en ophangen via Edge, een vertraagd startantwoord, de meeleesbaan,
beeld met behoud van geluid en het behouden van lopende gesprekken bij nieuwe
oproepen. Het is geen bewijs voor fysieke apparaten of productieverbindingen.
De bestaande domeinproeven blijven eigenaar van de autorisatie en zaakstatus.

Vijftien gerichte tests slagen zonder overslagen. De weergaveproeven controleren
drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve DS-laadketen.
Mobiel en desktop zijn visueel beoordeeld.
De volledige schermmigratie, verlopen APPWERKT-bewijzen en productiekwalificatie
blijven open.

#### Stand van de volledige migratie (28 december 2026)

De actuele inventaris telt 330 productpagina's en twee DS-voorbeeldpagina's.
138 productpagina's voldoen aan de volledige migratiecontrole; 192 nog niet.
Dat laatste betekent niet dat ze geen gedeelde componenten gebruiken. Alleen
het laden van DS-tokens, Edge of de hoofdroot is onvoldoende: een gemigreerd
scherm heeft geen oude stijlbladen of eigen stijlblokken meer in zijn transitieve
laadketen en geen onbewezen stijlbronnen. Deze telling is geen bewijs dat alle
gebruiksstromen of alle voorbeeldontwerpen al volledig zijn uitgewerkt.
De repositorycontrole slaagt.


### Loopbaan: eigen overzicht en gedeelde regel

Beide loopbaanschermen gebruiken de centrale DS-root, dezelfde typografie en
dunne lijnen in drie modi. Edge biedt toevoegen en downloaden op het eigen
scherm, en bekijken bij een nog in te voeren deelcode. De bestaande controllers
blijven eigenaar van de acties. Een lopend toevoegverzoek blokkeert de knop;
een serverfout bewaart de invoer en geeft geen succesmelding.

De openbare ontvanger ziet uitsluitend de gedeelde regel, met herkomst en
voorbehouden. Er wordt geen ledenpaneel toegevoegd: de bestaande Randen-owner
maakt zonder zo'n paneel ook geen lege instellingenknop. De browserproef
controleert die grens expliciet, naast de strikte controle op het ledenoverzicht.

De gerichte browserketen controleert toevoegen via Edge, delen vanuit het
bestaande dialoogvenster, downloaden van het eigen ledger, een opslagfout,
handmatig bekijken via Edge en opnieuw openen na intrekking van de deelcode.
De 33 bestaande domeinproeven bewaken de onderliggende ledger- en deelregels.
Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
DS-laadketen worden gecontroleerd. Mobiel en desktop zijn visueel bekeken.
Dit is geen productie- of onafhankelijke kwalificatie; de volledige migratie
blijft open.

De 34 gerichte tests slagen zonder overslagen. De ontwerpsysteemcontrole
slaagt met 115 gemigreerde productpagina's.
De repositorycontrole slaagt. Verlopen APPWERKT-bewijzen blijven open.


### Post van RTG: expliciete voorkeuren, dezelfde Edge

Het voorkeurenscherm gebruikt alleen de centrale DS-root. De soorten post,
kanaalschakelaars, herkomst en geschiedenis volgen dezelfde typografie, dunne
lijnen en drie modi. Edge biedt de bestaande kanaalacties met hun richting
(aanzetten of uitzetten), alle optionele post uitzetten en de geschiedenis.
De bestaande server blijft eigenaar van toestemming en intrekking.

Een lopende wijziging blokkeert de andere kanaalknoppen op deze client, omdat
iedere wijziging de volledige kanaallijst voor die soort aanbiedt. HTTP-fouten,
onleesbare antwoorden en netwerkverlies geven geen succesmelding. Er is geen
automatische herhaling. Dit is geen garantie tegen gelijktijdige wijzigingen
vanaf verschillende apparaten en voegt geen EAP-kwalificatie toe.

De browserketen controleert standaard uit, toestemming via Edge met herkomst
bij de server, intrekking en heropenen, geschiedenis, een 503 zonder JSON en
een verloren antwoord nadat de server de wijziging heeft verwerkt. Heropenen
leest dan de werkelijke stand terug. Een vertraagde intrekking controleert dat
de andere schakelaars tijdelijk geblokkeerd zijn. Drie modi op 390, 820 en
1440 pixels, RTL, één Edge en de transitieve DS-laadketen worden gemeten.
Mobiel en desktop zijn visueel bekeken. De 21 bestaande domeinproeven slagen.
Volledige schermmigratie, verlopen APPWERKT-bewijzen en productiekwalificatie
blijven open.

De 22 gerichte tests slagen zonder overslagen. De ontwerpsysteemcontrole
slaagt met 116 gemigreerde productpagina's.
De repositorycontrole slaagt.


### Bewijsmap: leesbare status en opnieuw controleren via Edge

De Bewijsmap gebruikt de centrale DS-root, de drie modi en dunne lijnen.
Redenen, geldigheid en grenzen blijven onderdeel van de hoofdinhoud. Edge
biedt opnieuw controleren via de bestaande serverroute en de bestaande link
naar gegevensrechten. Tijdens het ophalen is de herhaalknop geblokkeerd en
is de lijst als bezig gemarkeerd voor hulptechnologie.

De browserketen controleert de echte eisenlijst voor een nieuw account,
het ontbreken van registratienummers, de redenen en de grenzen. Daarnaast
controleert zij opnieuw ophalen via Edge, een ontbrekende bron, een 503
zonder JSON, herstel vanuit de echte bron, heropenen en navigatie naar
gegevensrechten. Een storing vervangt de oude lijst door een melding en
wordt niet als een lege bewijsmap gepresenteerd. Er worden geen nieuwe
bewijzen of bevoegdheden aangemaakt.

Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
DS-laadketen worden gemeten. De acht bestaande domeinproeven slagen.
Volledige schermmigratie, verlopen APPWERKT-bewijzen en productiekwalificatie
blijven open.

De negen gerichte tests slagen zonder overslagen. Mobiel en desktop zijn
visueel bekeken. De ontwerpsysteemcontrole telt 117 gemigreerde productpagina's.
De repositorycontrole slaagt.


### Zakelijke kostprijs: dezelfde bron, volledig centraal ontwerp

Het zakelijke kostenscherm gebruikt nu uitsluitend de centrale DS-root en
behoudt de gedeelde kostenweergave en herkomstketen. Edge biedt opnieuw ophalen
en per zichtbare kostenregel de bestaande herkomstactie. De pagina gebruikt
dezelfde drie modi, rustige typografie en dunne lijnen. De zakelijke sessie,
autorisatie en kostenberekening blijven bij hun bestaande eigenaren.

Een fout bij opnieuw ophalen verwijdert de oude kostenregels en herkomstacties;
de pagina toont een foutmelding en geeft de herhaalknop vrij. Het ontbreken
van een vooruitblik blijft losstaan van het gemeten kostenbeeld. Zonder tarief
wordt geen bedrag gepresenteerd; onbekend wordt niet als gratis weergegeven.

De browserproeven controleren zowel de bestaande ledenweergave als de zakelijke
weergave, het toevoegen van een testtarief via de kantoorroute, de herkomstketen
en de bestaande eigen verbruiksgrens van het lid. Op de zakelijke pagina worden
Edge, heropenen, een 503 zonder JSON, herstel vanuit de server, drie modi op
390, 820 en 1440 pixels, RTL en de transitieve DS-laadketen gecontroleerd.
Dit voegt geen nieuwe financiële berekening of productiekwalificatie toe.
Volledige schermmigratie en verlopen APPWERKT-bewijzen blijven open.

De twaalf gerichte browser- en domeintests slagen zonder overslagen. Mobiel en
desktop zijn visueel bekeken. De centrale migratiecontrole telt 118
productpagina's en meldt geen schendingen. De gedeelde herkomstweergave gebruikt
nu semantische DS-klassen in plaats van oude hulpklassen; het websitebeeld en
de bronregistratie zijn opnieuw gegenereerd.

De repositorycontrole slaagt. De 912 verlopen APPWERKT-bewijzen blijven een
afzonderlijk open releasepunt; deze lokale controles kwalificeren geen productie.


### Mijn loon: eigen stroken en hun onderbouwing in het centrale ontwerp

Mijn loon gebruikt de centrale DS-root in plaats van de eigen stijlregels en
legacybladen. Bedragen, regels, herkomst en identiteit blijven bij de bestaande
looneigenaren. De gedeelde export en de waarschuwing voor ongecontroleerde
tabellen blijven behouden. Edge biedt opnieuw ophalen en per zichtbare strook
de bestaande onderbouwing, met periode en werkgever in de actienaam.

Bij een leesfout verdwijnen oude stroken en hun dossieracties. De exportbron
wordt bij opnieuw ophalen leeggemaakt en pas na een geslaagde lezing gevuld.
Een mislukte dossierlezing kan opnieuw worden geprobeerd door de toelichting
te sluiten en te openen. Er wordt geen loonrun of betaling vanuit Edge uitgevoerd.

De bestaande ketenproef van werving, contract, uren, vier ogen en definitieve
loonrun is uitgebreid met de echte medewerkersbrowser. Deze controleert de
waarschuwing, dossierinzage via Edge, een 503 zonder JSON, herstel vanuit de
server, opnieuw ophalen en heropenen. Drie modi op 390, 820 en 1440 pixels,
RTL, één Edge en de transitieve DS-laadketen worden gemeten. Dit kwalificeert
geen belastingtabellen, betalingen of productieomgeving.

Alle drie tests, inclusief de browserproef, slagen zonder overslagen. Mobiel
en desktop zijn visueel bekeken. De DS-controle telt 119 gemigreerde
productpagina's zonder schendingen; de repositorycontrole slaagt. De 211
overige productpagina's en 912 verlopen APPWERKT-bewijzen blijven open.


### Passkeys: herkenbaar beheer met bestaande identiteitsbevestiging

Het passkeyscherm gebruikt de centrale DS-root, de drie modi en Edge voor
inloggen, toevoegen en verwijderen. De zichtbare veldnaam vervangt het verborgen
label en de sleutellijst gebruikt typografie in plaats van een emoji. De uitleg
maakt onderscheid tussen de passkey en de bevestiging op het toestel. De
bestaande WebAuthn-ceremonies, serverautorisatie en herbevestiging blijven intact.

De gedeelde wachtwoordbevestiging kiest op een gemigreerde host de bestaande
DS-dialoog; overige hosts behouden hun huidige kaart. De browserproef gebruikt
een virtuele authenticator in Chromium, registreert via Edge na herbevestiging,
heropent de pagina en verwijdert via de bestaande zware handeling. Daarna leest
zij de lege lijst terug uit de server en na heropenen. Voor bezoekers zonder
sessie wordt de route naar de inlog via Edge gecontroleerd.

Vijf gerichte tests slagen zonder overslagen. De browserproef controleert drie
modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve DS-laadketen.
Mobiel, desktop en het bevestigingsvenster zijn visueel bekeken. Dit is geen
kwalificatie van alle authenticatoren, apparaten of het volledige identitydomein.

De DS-controle telt 120 volledig gemigreerde productpagina's zonder
schendingen. De repositorycontrole slaagt. De 210 overige productpagina's,
912 verlopen APPWERKT-bewijzen en productiepoorten blijven open.


### Mijn bescherming: centrale vormgeving, actuele status en herstelacties

Mijn bescherming gebruikt de DS-root, de drie modi en één Edge. De bestaande
keuzes en herstelstappen zijn vanuit Edge bereikbaar; hun voorwaarden blijven
bij de server. Ook de melding over schaduwstand blijft zichtbaar. Een gekozen
stand wordt daarmee niet gepresenteerd als bewijs van actieve handhaving.

Opnieuw ophalen leest de bestaande statusroute. Bij een leesfout verdwijnen de
oude stand en acties; de pagina zegt dat de status niet is opgehaald. Een
vertraagde lezing mag een nieuwere lezing niet overschrijven. De herstelknoppen
volgen de servervoorwaarden en het afbreken van een herstelaanvraag zet de
bescherming niet terug. De oude inline-opmaak van herstelstappen is vervangen
door centrale klassen met logische richtingen voor RTL.

De browserketen controleert wijzigen via Edge, herstel aanvragen en afbreken,
heropenen, een 503 zonder JSON, herstel vanuit de bron en een vertraagde oude
lezing naast een nieuwe beschermingskeuze. Drie modi op 390, 820 en 1440 pixels,
RTL, één Edge en de transitieve DS-laadketen worden gemeten. Mobiel en desktop
zijn visueel bekeken. De elf bestaande ledendomeintests slagen.

De twaalf gerichte tests slagen zonder overslagen. De DS-controle telt 121
volledig gemigreerde productpagina's zonder schendingen. De overige 209
productpagina's, verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

De definitieve repositorycontrole slaagt. Er is niets naar productie uitgerold.


### Scanner: centrale vormgeving en documentacties in Edge

Scanner gebruikt de centrale DS-root zonder oude stijlbladen of eigen
stijlblokken. Camera, foto-keuze, paginastrook en bewaren staan in één geldig
hoofdscherm. Edge biedt de bestaande camera-, verwijder- en bewaaracties aan;
de cameralabels volgen de actuele toestand. De cameraweergave wordt met het
hidden-attribuut geopend en gesloten, en sluiten stopt de mediatracks.

Een uploadantwoord zonder JSON of met een foutstatus wordt niet meer als
succes gepresenteerd. Bij de geteste storing blijven de lokale pagina's staan
en vraagt het scherm eerst de kluis te controleren. Dit is geen algemene
kwalificatie van idempotentie of herstel bij gedeeltelijke foto-uploads.

Vijf gerichte tests slagen zonder overslagen: twee browserketens en drie
PDF-tests. De browserketens toetsen virtuele camera-opname, stoppen, kiezen en
verwijderen via Edge, een onbevestigde upload, echte PDF-opslag in de map Scans,
heropenen en een gecontroleerde storing tijdens het opzoeken van de kluismap.
Die laatste proef houdt de mislukte lezing vast tot de eerste bewaaractie,
zodat een oude foutmelding niet voor een nieuwe mislukking kan doorgaan.
Drie modi op 390, 820 en 1440 pixels, RTL, één Edge en de transitieve
DS-laadketen zijn gecontroleerd. Mobiel en desktop zijn visueel beoordeeld.
Fysieke camera's zijn hiermee niet gekwalificeerd.

De inventaris telt nu 122 volledig gemigreerde productpagina's; 208 blijven
open. Ook verlopen APPWERKT-bewijzen en productiekwalificatie blijven open.

De definitieve repositorycontrole slaagt. Deze wijziging is niet naar productie uitgerold.


### Vijf schermen in één ronde: Galerij, Meet, Leerhuis en Handel

Galerij, Meet, Mijn leerhuis, Leerhuis aan het werk en Handel gebruiken nu de
centrale DS-root, de drie weergavemodi en één Edge. Hun oude stijlbladen en
lokale stijlblokken zijn verwijderd; de schermspecifieke indeling staat in
centrale, afgebakende componenten. De actuele inventaris telt 127 volledig
gemigreerde productpagina's en 203 resterende productpagina's.

- Galerij behoudt Salon en Bestanden als bron. Favorieten, albums en de kijker
  zijn via Edge te bedienen. Beelden worden als echte image-elementen gezet,
  zodat de laadcontrole beeldbronnen van uitvoerbare bronnen kan onderscheiden.
- Meet behoudt kamerrechten, deelcodes, WebRTC en meelezen. De gespreksruimte is
  een werkgebied met bereikbare Edge, geen modaliteit die Edge inert maakt.
  De oude extra Social-presentatieschil maakt plaats voor de centrale schil;
  een expliciete ingang naar Privéruimtes blijft beschikbaar.
- De leerhuisschermen behouden de scheiding tussen leerling, trainer, assessor
  en kenniseigenaar. Edge noemt bij een handeling ook de bijbehorende kaart,
  zodat meerdere knoppen met dezelfde naam niet zonder onderwerp verschijnen.
  De oorspronkelijke knop en server blijven eigenaar van de uitvoering.
- Handel behoudt de door de server geleverde toegestane stappen. Edge noemt
  aanvraag en leverancier bij vervolgstappen; het invoerformulier heeft
  zichtbare labels, ook nadat bedragen en zaakcodes zijn ingevuld.

De vijf browserketens toetsen echte serveropslag en teruglezing: beelden uit
twee bronnen en een album, een gesprek tussen twee afzonderlijke gebruikers,
leerhuisrelaties en rolgrenzen, kennisreview met verplichte eigen bron en een
handelsaanvraag met offerte en directe bestelling. De modi licht, donker en
bordeaux zijn op 390, 820 en 1440 pixels gecontroleerd, evenals RTL, één Edge
en de transitieve stijlketen. Mobiel en desktop zijn visueel beoordeeld.
De camerabronnen van Meet zijn virtueel; fysieke apparaten zijn niet bewezen.

De afzonderlijke domein- en trainerreeks telt 56 geslaagde tests; de
handelsketen telt tien geslaagde domeintests. Samen met de vijf browserketens
zijn dat 71 verschillende gerichte tests, zonder overslagen. Dit is geen
volledige product- of productiekwalificatie. Verlopen APPWERKT-bewijzen,
remote CI, staging en de overige schermen blijven afzonderlijke afrondingspunten.

De definitieve repositorycontrole slaagt. Deze reeks is niet naar productie uitgerold.


### Foundation: Kompas, Bericht en Mijn banden (28 december 2026)

Drie volgende productpagina's gebruiken uitsluitend de centrale DS-root. De
bestaande Foundation-sessie blijft eigenaar van toegang en gezinsrechten. De
sessiebalk krijgt op deze pagina's rustige, transparante bediening; alle
bestemmingen blijven bereikbaar. Kompas gebruikt dunne accentlijnen en een
leesbaar gesprek, het postvak een compacte berichtenlijst en native dialogen,
en Mijn banden houdt openstaande verzoeken en gegeven rechten zichtbaar apart.

Edge kan een onderwerp klaarzetten zonder te versturen, een coachbericht op
uitdrukkelijke bediening versturen, een nieuw bericht openen en een ingevulde
bandaanvraag aan de bestaande eigenaar doorgeven. Een relatie geeft niet vanzelf
inzage. De bestaande bevestigings- en deelknoppen blijven bij de betreffende
persoon staan, zodat de betekenis van toestemming zichtbaar blijft.

De browserproeven omvatten mobiele, tablet- en desktopbreedten, drie modi,
RTL, echte postbezorging aan het eigen adres, een voorbereide coachvraag zonder
netwerkmutatie, zelf versturen en het verdwijnen van het gesprek na herladen.
De bestaande levenspasproef bevestigt dat alleen de ontvanger een band kan
bevestigen en een nieuwe band nog geen informatie deelt. Bewijs en beelden staan
lokaal in `.review/foundation-next-final*`; dit is ontwikkelbewijs, geen
productiekwalificatie. Actuele inventaris: 130 gemigreerd, 200 resterend.


### Foundation: Schrijven, Toetsplanner en School-Bibliotheek (28 december 2026)

Deze drie leerlingenschermen gebruiken de centrale DS-root en de bestaande
Foundation-sessie. Een gedeelde component `foundation-leren` verzorgt rustige
invoervelden, dunne scheidingslijnen, leesbare feedback en responsieve rijen.
De toetsplanner houdt veldlabels zichtbaar en gebruikt native `progress` voor
het aantal afgeronde leerstappen. Bewaarde teksten zijn echte knoppen geworden,
ook via het toetsenbord te openen.

Edge biedt een andere schrijfopdracht, tekstcontrole, bewust bewaren en het
plannen van een toets via de bestaande eigenaren. School-appacties noemen de
naam van de app; toevoegen en opruimen gebruiken dezelfde serverroutes als de
zichtbare knoppen. De persoonlijke selectie heeft een toegankelijke ingedrukte
status. Er zijn geen nieuwe leerrechten, AI-antwoorden of scoremechanismen.

De browserketens gebruiken een echte ouderregistratie en tienerprofiel met
leeftijdspas. Ze controleren tekstcontrole en duurzame teruglezing, toetsen
plannen/afvinken/herladen, annuleren en bevestigen van verwijdering, en een app
via Edge toevoegen/teruglezen/opruimen. De schermen zijn gemeten op 390, 820 en
1440 pixels in drie modi en RTL. Lokale bewijslogs en beelden:
`.review/foundation-leren-*`. De inventaris telt 133 gemigreerde pagina's en
197 resterende pagina's; dit is geen productie- of volledige RTG-kwalificatie.


### Foundation: Overhoren en Leerpaspoort (28 december 2026)

Ook deze twee leerlingenschermen gebruiken nu de centrale DS-root en de
component `foundation-leren`. Overhoren behoudt de bestaande delen voor eigen
lijsten, oefenen, herhalen en samen oefenen. Edge biedt benoemde acties voor
lijstbeheer en antwoorden; een verborgen onderdeel levert geen actieve actie.
Het Leerpaspoort behoudt de bestaande leerlingserver als eigenaar van
inschrijving, leerlijn, oefening en examentraining. Leeftijdsgebonden keuzes en
serverweigeringen blijven onafhankelijk van de nieuwe presentatie gelden.

Negen browserketens en achttien domeintests zijn lokaal geslaagd. Daaronder
vallen een eigen overhoorlijst bewaren en heropenen, twee antwoorden via Edge,
inschrijving via Edge, weigering voor ouders en niet-passende leeftijdsfasen,
en servergestuurde oefeningen, inclusief alle tien vragen en de volledige
examenterugblik. De drie eerdere leerschermen zijn opnieuw
meegenomen. Mobiel, tablet en desktop zijn gecontroleerd op 390, 820 en 1440
pixels, in drie modi en RTL. Bewijs: `.review/foundation-leren2-*`.
De inventaris telt 135 gemigreerde pagina's en 195 resterende pagina's.
Dit is lokaal ontwikkelbewijs, geen volledige RTG- of productiekwalificatie.


### Foundation: Presenteren, Projecten en Klas (28 december 2026)

Drie volgende werkvormen gebruiken nu de centrale DS-root en `foundation-leren`.
Presenteren houdt de opbouw op het toestel zolang het scherm open is; de
contextuele Edge toont Start, Pauze of Verder volgens de echte klokstatus,
en kan de klok resetten of het eigen spiekbriefje voorbereiden. De tijdverdeling
gebruikt centrale, subtiele kleuraccenten in plaats van inline stijlen.

Projecten gebruikt benoemde Edge-acties voor maken, taken en notities toevoegen,
het bestaande vaste sjabloon en uitnodigen. De lege taakknop is hersteld naar
Oppakken/Loslaten, gekoppeld aan de werkelijke toewijzing. Projecten in het
overzicht zijn native knoppen en openen ook met Enter. Checkboxes en toevoegknoppen
hebben expliciete toegankelijke namen. Rechten en uitnodigingsacceptatie blijven
bij de bestaande servereigenaar.

Klas behoudt deelname met klascode, een eigen deelnemertoken en de door de
leraar bestuurde vraagstroom. Alleen de eigen terugblik wordt getoond; er is
geen ranglijst. Edge biedt deelname aan de ingevulde les en behoudt de centrale
bediening tijdens wachten, antwoorden en afsluiten.

Lokaal zijn drie nieuwe browserketens, de bestaande modelvrije leerketen en
veertien domeintests geslaagd (18 totaal, geen skips). De browserproeven omvatten
390/820/1440 pixels, drie modi, RTL, werkende timer, lokale reset na herladen,
taaktoewijzing, duurzame teruglezing, echte lesdeelname en afsluiting. De bestaande
regressieketen volgt nu expliciet de tabbladen naar lijsten en projecten en
controleert nog steeds verbindingsverlies, herstel en eigendomsgrenzen.
Bewijs en beelden staan onder `.review/foundation-werkvormen-*`.
Stand: 138 gemigreerd, 192 resterend. Geen volledige productiekwalificatie.

### Ochtendritme, Verjaardagen en Foundation-reis

Drie volgende schermen gebruiken de centrale DS-root en de gedeelde component
`foundation-gezin`. De oude stijlbladen en inline stijlblokken zijn verwijderd.
Dunne lijnen, rustige velden en benoemde bediening gelden ook voor dynamische
stappen en wensen. De cadeauvoortgang gebruikt een native progress-element.
Edge biedt een ochtendstap toevoegen, een verjaardag toevoegen en het expliciet
versturen van de Foundation-reisaanvraag. Cadeauclaims en bijdragen blijven bij
hun persoon; de bestaande serverrechten en het verrassingsslot blijven eigenaar.
Deze Foundation-reisroute is niet de zakelijke EAP-reisaanvraag.

Drie browserketens en dertien domeintests slagen zonder overslagen. Getoetst:
ochtendstap toevoegen, afvinken, teruglezen en verwijderen; een gezinslid koppelen,
een wens reserveren en de reservering en het potje verborgen houden voor de
jarige; reisvalidatie, voordracht, foutantwoord zonder succesmelding en echte
serverontvangst. De browserproeven omvatten 390/820/1440 pixels, drie modi, RTL,
één Edge en uitsluitend centrale DS-stijl. Mobiele en desktopbeelden zijn
visueel beoordeeld. Bewijs: `.review/foundation-gezin-*`.

Stand: 141 van 330 gemigreerd, 189 resterend. Geen productie-uitrol of
onafhankelijke productiekwalificatie.

Build en de volledige repositorycontrole zijn geslaagd. De ontwerpratel en de
genereerde testregisters zijn bijgewerkt; 912 vervallen APPWERKT-bewijzen blijven
als bestaande releasewaarschuwing zichtbaar.

### Hulp & Zorg, Belangrijke info en Privacy

Deze drie pagina's gebruiken de centrale DS-root en `foundation-zorg`. Hulp &
Zorg behoudt de drie inhoudelijke standen (Vandaag, Hulp en Begeleider), maar
plaatst de eigen navigatie bij de inhoud zodat één centrale Edge onderaan
blijft. Edge opent de hulpvraag en de bestaande bron voor een passende eerste
stap. De pagina verzint geen begeleider, zorgafspraak of medische deling.

Bij de oppasinfo volgen de zichtbare Edge-acties de lees- en bewerkstand en de
bestaande serverrechten. Noodcontacten en tekstvelden hebben vaste namen voor
hulptechnologie. Medische wijzigingen blijven de afzonderlijke toestemming
vragen. Het toestemmingsvenster gebruikt op DS-schermen de centrale dialoog;
nog niet gemigreerde schermen behouden hun bestaande presentatie. Privacy
houdt alle informatiedelen en laat de noodinformatie buiten de tabs staan.

Lokaal slagen drie nieuwe browserketens, één bestaande toestemmingsketen en
twintig domein-/broncontroles (24 totaal, geen overslagen). Bewijs omvat weigeren
zonder opslag, expliciet akkoord, teruglezen, annuleren zonder mutatie,
verborgen bewerking voor het kinderprofiel en de echte modelvrije hulpbron.
De lees- en bewerkstanden zijn gecontroleerd op 390/820/1440 pixels, drie modi,
RTL en uitsluitend DS-stijl. Mobiele en desktopbeelden zijn visueel beoordeeld.
Bewijs: `.review/foundation-zorg-*`. De cache-ingang voor het oude zorgblad is
vervangen door de centrale DS-root en shell; dit is geen volledige offlineproef.
Stand: 144 van 330 gemigreerd, 186 resterend. Geen productie-uitrol of
onafhankelijke productiekwalificatie.

Build en de definitieve repositorycontrole slagen. De ontwerpratel en
gegenereerde testregisters zijn bijgewerkt; de bestaande 912 vervallen
APPWERKT-bewijzen blijven een afzonderlijk releasepunt.

### Samen Thuis, Gezondheid & Welzijn en Veilig & Vertrouwd

Alle elf bestaande inhoudsstanden van deze drie ingangen gebruiken nu de
centrale DS-root, de gedeelde component `foundation-dag` en één Edge. De eigen
navigatie staat bij de inhoud. Typografie, dunne lijnen, hoveraccenten en
formulierweergave volgen de centrale thema's; de oude decoratieve beelden en
routegebonden stijlbladen worden niet meer geladen. Profielinitialen gebruiken
centrale kleuren. De oude bladen zijn ook uit de Foundation-cachelijst gehaald.

Edge biedt de bestaande schermhandelingen: een gezinsafspraak voorbereiden,
de actuele taak/hulpvraag bewaren, het eigen ritme aanpassen en lokaal bewaren,
een status expliciet met het gezin delen of de kring en hulp bekijken. De
schermowner en server behouden hun rechten en uitvoering. Openen van de
hulppagina deelt niets; de korte status bevat geen GPS-coördinaten.

Bij lokale ritme- en gevoelsopslag verschijnt geen succesmelding meer wanneer
het toestel opslag weigert. Het eerder opgeslagen ritme blijft behouden. Eigen
ritmetekst wordt als tekst weergegeven, ook wanneer iemand HTML invoert.

Lokaal zijn 19 controles geslaagd: drie browserketens en zestien broncontroles,
zonder overslagen. De browserketens gebruiken een echte tijdelijke server en
gezinsprofielen. Getoetst zijn taak/agenda, hulpbericht, gedeeltelijke agendafout,
kinderrechten, lokaal bewaren en heropenen, opslagweigering, profielscheiding,
status delen en teruglezen, en een geweigerde statuswijziging. De opslag- en
weigeringfouten worden doelgericht geïnjecteerd; de succesvolle gezinsmutaties
lopen door de echte server. Alle elf standen zijn gecontroleerd op 390/820/1440
pixels, drie modi, RTL, één Edge en uitsluitend centrale DS-stijl. Mobiele,
tablet- en desktopbeelden zijn visueel beoordeeld. Bewijs:
`.review/foundation-dag-*`.

Stand: 147 van 330 schermen gemigreerd; 183 resterend. Dit is lokale
schermvalidatie, geen onafhankelijke productiekwalificatie of uitrol.

Build, centrale DS-controle en volledige repositorycontrole zijn geslaagd.
De ontwerpratel is aangescherpt en de testregisters zijn bijgewerkt. De bestaande
912 vervallen APPWERKT-bewijzen blijven een afzonderlijk releasepunt.

### Leren, geld en meedoen — centrale schermen en eigen context

Leren & Groei, Geld & Later en Meedoen & Ontdekken gebruiken nu de centrale
DS-schil, semantische kleuren en één contextuele Edge. Elf hoofdstanden,
vier geldformulieren en vijf native dialogen delen dezelfde presentatie op
mobiel, tablet en desktop. Oude route-CSS is losgekoppeld; domeinfuncties en
bestaande toegangscontroles blijven behouden.

Edge biedt per scherm de passende voorbereiding: leerhulp en een live les,
een geldplan of spaardoel, en lokale belangstelling voor een buurtactiviteit.
Belangstelling bewaren is uitdrukkelijk geen inschrijving of reservering.
Budgetten en belangstelling zijn gescheiden per gezinsprofiel. Oude lokale
gegevens zonder aantoonbare eigenaar worden niet automatisch overgenomen;
de bestaande CV-opslag is niet aangepast. Opslagweigering geeft geen valse
succesmelding. Een mislukte spaardoelaanvraag laat geen eerdere succesmelding
staan. De echte spaardoelketen bewaart het doel zonder geld te verplaatsen.

Lokaal zijn 24 controles geslaagd zonder overslagen: vijf nieuwe browserketens,
drie browserregressies van de gezinsdagschermen, vijftien broncontroles en de
bestaande les-toegangscontrole. De browserketens gebruiken een echte tijdelijke
server met gezinsprofielen, een ingerichte buurtactiviteit en lesaccounts.
Getoetst zijn bewaren/heropenen, opslagweigering, profielscheiding, een geweigerde
spaardoelaanvraag, handmatige leerhulp, een ongeldige lescode en het maken en
betreden van een echte les. Lescodes uit een fragment worden vóór overige
verzoeken uit de adresbalk verwijderd; deelname blijft een bewuste handeling.
Foutantwoorden en opslagweigering worden gericht geïnjecteerd.

Schermen en dialogen zijn gecontroleerd op 390/820/1440 pixels en drie modi;
de schermproeven controleren ook RTL, één Edge en uitsluitend centrale DS-CSS.
Representatieve beelden zijn visueel beoordeeld. Bewijs:
`.review/foundation-route-*`. Build, DS-controle en volledige repositorycontrole
zijn geslaagd; de registers en ontwerpratel zijn bijgewerkt.

Stand: 150 van 330 schermen gemigreerd; 180 resterend. Dit is lokale validatie,
geen productiekwalificatie. De 912 vervallen APPWERKT-bewijzen blijven open.

### CV, maandbegroting en beroepen — één loopbaanpresentatie

CV-maker, Maandbegroting en Beroepenbibliotheek zijn aangesloten op de centrale
DS-schil met één Edge. Bewerken en voorbeeld, begroting en spaartijd, catalogus,
eigen selectie en lege zoekresultaten zijn gecontroleerd op 390/820/1440 pixels,
drie modi en RTL. De bestaande desktopwerkruimte, gezinsbalk en domeinrechten
blijven bij hun eigen runtime. De begroting toont invoer en uitkomst samen in
een doorlopend formulier; de vorige automatische onderverdeling is daar
verwijderd. Edge opent de relevante CV-, begrotings- en selectiehandelingen.

De CV-maker bewaart per gezinsprofiel. Geld & Later en Werk lezen dezelfde
profielgebonden sleutel. Oude lokale CV-gegevens zonder bekende eigenaar
worden niet automatisch overgenomen of gewist. Dit is een scheiding binnen de
app, geen versleuteling van browseropslag. Opslagweigering wordt zichtbaar;
leegmaken bij geweigerde opslag verliest het open concept niet. Velden hebben
namen en labels, het voorbeeld behandelt invoer als tekst en de printweergave
gebruikt een witte documentgrond met donkere tekst, onafhankelijk van de modus.
De browserproef test de printweergave en het aanroepen van de printdialoog;
zij kwalificeert geen fysieke printer of uiteindelijke PDF-download.

De maandbegroting meldt dat invoer bij sluiten verloren gaat. Er wordt geen
geld verplaatst. De verdeling gebruikt native meters en uitgeschreven waarden,
zonder stijlinjecties. Ook dubbele tekstgrootte op 390 pixels is gecontroleerd.
De beroepenbron registreert een selectie; de interface belooft daarom geen
softwaredownload. Synthetische winkelwaarden, sterren en bestandsgroottes zijn
uit scherm en export verwijderd. De bestaande catalogus en selectie-API blijven
behouden. Een geweigerde verwijdering houdt de selectie zichtbaar en toont een
herstelbare melding.

Zestien lokale controles zijn geslaagd zonder overslagen: drie nieuwe
browserketens, vijf regressieketens van leren/geld/buurt, drie bestaande
catalogusproeven en vijf broncontroles van Geld & Later. De CV-keten controleert
ook profielscheiding, opslagweigering, heropenen, de twee bestaande afnemers en
het behouden van de sollicitatiegrens voor minderjarigen. Selectie bewaren en
verwijderen lopen via een echte tijdelijke server; opslag- en serverweigering
worden gericht geïnjecteerd. Representatieve beelden zijn visueel beoordeeld.
Bewijs: `.review/foundation-loopbaan-*`.

Stand: 153 van 330 schermen gemigreerd; 177 resterend. De centrale documenttokens
vereisen bijgewerkte websitebeelden: drie echte appbeelden en hun bronregister
zijn opnieuw gegenereerd. Dit is lokale schermvalidatie, geen onafhankelijke
productiekwalificatie of productie-uitrol. De vervallen APPWERKT-bewijzen blijven
een afzonderlijk releasepunt.

Build, centrale DS-controle en volledige repositorycontrole zijn geslaagd.
Registers en ontwerpratel zijn bijgewerkt; 912 vervallen APPWERKT-bewijzen
blijven zichtbaar in de afzonderlijke releasecontrole.


### Dromen, Klusjes en Zakgeld — wensen en afspraken in het gezin

De drie schermen laden uitsluitend de centrale DS met zelf gehoste fonts.
De bestaande sessies, domeinroutes en Workspace Runtime blijven eigenaar van
het gedrag. De centrale component `foundation-wensen` gebruikt dunne lijnen,
transparante velden en rustige accenten; profielinitialen vervangen vrije
inline avatar- en randkleuren. Er zijn geen foto's toegevoegd. Formulieren en
registers blijven samen zichtbaar; de vroegere deelmenu-opdeling vervalt hier.

Edge biedt per scherm de bestaande handelingen: een droom opschrijven,
een gesprekskaart trekken, een klusje voorbereiden (alleen zichtbaar voor de
beheerder), klusjes bekijken, een bedrag bijhouden of een spaardoel voorbereiden.
De acties openen of focussen de eigen bediening; ze voeren niet ongemerkt een
mutatie uit. Aanmoedigingen hebben een toegankelijke ingedrukte toestand,
spaardoelen een native meter, invoervelden en verwijderknoppen een naam.

Dromen worden gedeeld binnen het gezin; het coachgesprek wordt niet als droom
gepubliceerd. Klusjes behouden de ouder/kind-keten: klaar melden is nog geen
goedkeuring. De geldschool en Zakgeld zeggen expliciet dat zij bedragen
registreren en geen bankbetaling uitvoeren. Een mislukte leesactie verschijnt
als laadfout, niet als leeg register of nulsaldo. Bij Zakgeld blijft een
onbevestigde mutatie herkenbaar en vindt geen automatische herhaling plaats.
De lokale mutatiebediening is tijdens een verzoek geblokkeerd; dit is geen
claim van duurzame idempotentie over meerdere apparaten of EAP-kwalificatie.

`test/foundation-wensen-ds.e2e.js` bewijst met een echte tijdelijke server:
dromen plaatsen, aanmoedigen, afronden, terugzetten en verwijderen; een
modelvrije coachreactie; ouder/kind-goedkeuring en sterren verzilveren;
zakgeld bijschrijven, sparen en terugboeken; heropenen; mislukte verwijdering;
en een servercommit waarvan het browserantwoord verloren gaat. Na heropenen
wordt de eenmaal opgeslagen bijschrijving teruggelezen. De foutantwoorden en
het verloren netwerkantwoord worden gericht geïnjecteerd; de domeinopslag is
echt. De browsermetingen omvatten 390, 820 en 1440 pixels, drie modi, RTL,
200% tekstgrootte, één Edge en uitsluitend centrale DS-stijlbladen.

De nieuwe browserketens, eerdere gezinsschermen en domeinregressies slagen:
16 tests, geen skips. Representatieve mobiele beelden zijn visueel beoordeeld.
Bewijs: `.review/foundation-wensen-*`. Stand: 156 van 330 schermen gemigreerd,
174 resterend. Geen productie-uitrol of onafhankelijke productiekwalificatie.

Build, DS-controle en volledige repositorycontrole zijn geslaagd. De
ontwerpratel is op drie schermen aangescherpt. De 912 verlopen APPWERKT-bewijzen
blijven zichtbaar en blokkeren een algemene releaseclaim.

## Clubportaal, Clubs & steden en Contact — 28 december 2026

Deze drie schermen gebruiken uitsluitend het centrale Design System en één
Edge. De component `foundation-contacten` verzorgt dunne lijnen, rustige
invoervelden, gezinsgesprekken en clubdossiers. Edge bereidt een club of bericht
voor en vernieuwt contacten via de bestaande bediening. De clubnavigatie houdt
onderaan ruimte voor Edge. Er zijn geen foto's of nieuwe stijluitzonderingen.

Clubportaal blijft achter de account- en clubcodedeur. De onbedoeld ingeladen
leerlingpascontrole is hier verwijderd; serverautorisatie en accountbinding
blijven ongewijzigd. Het kantoor beheert de samenwerking, programma's en
teamafspraken. Club en kantoor lezen elkaars opgeslagen logberichten terug.
Een mislukte mutatie krijgt geen succesmelding; een onbevestigd bericht houdt
zijn tekst en vraagt om het log te controleren voor opnieuw versturen.

Contact dedupliceert berichten op server-ID, zodat het livekanaal en het
POST-antwoord niet twee keer hetzelfde bericht tonen. Een laat antwoord op een
verlaten gesprek verschijnt niet in het volgende gesprek. Lezen met een
HTTP-fout wordt niet meer als leeg gesprek weergegeven. De bestaande
GezinRT-oproeplaag gebruikt op DS-schermen centrale CSS; de oudere schermen
behouden hun bestaande stijlroute en dezelfde media-eigenaar.

De browser- en domeinreeks slaagt met 27 tests zonder skips. Ze controleert de
clubketen, wederzijdse gezinsberichten, teruglezen na heropenen, uitval met
behouden concept, geweigerde mediarechten en gesloten account- en kantoordeuren.
De bestaande gerichte GezinRT-intrekkingsregressie slaagt afzonderlijk (1 test).
Drie breedtes (390, 820 en 1440), drie modi, RTL en 200% tekstgrootte zijn
gecontroleerd; representatieve mobiele beelden zijn visueel bekeken. Een echte
videobelverbinding tussen apparaten is hiermee niet gekwalificeerd.

Bewijs staat in `.review/foundation-contacten-*`. De ontwerpratel is drie
schermen aangescherpt: 159 van 330 gemigreerd, 171 resterend. Lokale controles
vervangen geen onafhankelijke productiebeoordeling of uitrolbesluit.

Build en de volledige repositorycontrole zijn geslaagd, inclusief het bijgewerkte
bundelregister. De 912 verlopen APPWERKT-bewijzen blijven zichtbaar; deze reeks
is geen algemene releasekwalificatie.

## App-Bibliotheek, Geloof & Wijsheid en Magazine — 28 december 2026

Drie volgende schermen gebruiken uitsluitend de centrale DS-root. De component
`foundation-lezen` verzorgt catalogi, tekstvensters en redactionele inhoud met
subtiele kleuraccenten, dunne lijnen en rustige bediening. Edge focust zoeken,
opent de eigen verzameling of brengt de lezer naar een onderdeel van Magazine.
Leeftijdsselectie, catalogi en opslag blijven bij de bestaande domeinroutes.

De bibliotheken negeren late antwoorden van een eerdere zoekvraag. Een
mislukte leesactie toont een fout in plaats van een lege verzameling; fouten bij
bewaren of verwijderen blijven zichtbaar zonder succes te suggereren. De
bibliothecaris benoemt de modelvrije catalogusselectie als zodanig. Geloof &
Wijsheid opent teksten in een native modaal venster met een naam, begrensde
Tab-bediening, Escape en focusherstel naar de leesknop.

Magazine heeft werkende inhoudsankers. Het vaste financiële rekenvoorbeeld is
vervangen door een toelichting dat het artikel geen financieel verslag is.
Absolute uitspraken over privacy, modelbegeleiding en gerealiseerde projecten
zijn begrensd. De bestaande verdelingsopzet is niet als betaal- of
bestedingsbewijs gepresenteerd; er zijn geen betaalregels aangepast.

De browserproeven gebruiken echte lokale servers en opslag. Bewaren,
heropenen, verwijderen, modelvrije selectie, leesvenster, Edge-ingangen en
uitval zijn gecontroleerd. Een vertraagd ouder zoekantwoord mag de nieuwere
lege zoekuitkomst niet vervangen. De bestaande domeinproeven bewaken onder
meer leeftijdsgrenzen en geweigerde toegang. De gecombineerde reeks slaagt
met 19 tests, zonder skips. Schermen zijn gecontroleerd op 390, 820 en 1440
pixels, in drie modi, RTL en met 200% tekstgrootte. Representatieve mobiele
beelden en het leesvenster zijn visueel bekeken.

Bewijs: `.review/foundation-lezen-*`. De huidige broninventaris telt 332 HTML-
bronnen, waarvan 162 gemigreerd en 170 resterend. De eerder genoemde noemer
330 was onvolledig; deze telling volgt nu rechtstreeks de inventaris van het
ontwerpsysteem. Drie schermen zijn aangescherpt in de ontwerpratel. Dit is
lokale validatie, geen onafhankelijke productiebeoordeling of uitrol.

Build en de volledige repositorycontrole zijn geslaagd. De 912 verlopen
APPWERKT-bewijzen blijven als open releasevoorwaarde zichtbaar.

## Memorie, Tellen en Kleuren & vormen — 28 december 2026

Deze drie oefenschermen gebruiken de centrale DS-root en `foundation-spelen`.
De speelvlakken, rustige knoppen, haarlijnen en selectietoestanden delen één
component. Edge start een nieuw memoriespel, een telronde of een kleurenronde
via de bestaande bediening. De gezins- en leerlingtoegang blijven ongewijzigd.

De zes bestaande oefenkleuren zijn van losse SVG-kleurwaarden naar centrale
semantische tokens verhuisd. Hun waarden blijven gelijk in iedere weergave:
een opdracht over rood verandert niet met de kleurmodus. De kleur en vorm
staan ook als tekst bij iedere keuze. Modusknoppen en getelde/gepakte objecten
hebben een toegankelijke ingedrukte toestand. Memorie behoudt de focus bij het
opnieuw tekenen van een kaart en maakt gesloten kaarten onderscheidbaar.

Een oude terugdraaitimer wordt bij het starten van een nieuw memoriespel
geannuleerd. Een verkeerd paar uit de vorige ronde kan daardoor geen beurt,
open kaart of bediening van de nieuwe ronde veranderen. De voormalige
sessietellers zijn verwijderd: Memorie toont alleen gevonden paren binnen
het huidige spel, de andere oefeningen alleen of de huidige ronde klaar is.
Er ontstaat geen stand over meerdere spelletjes of spelers heen.

Drie uitgebreide browserketens slagen zonder skips, op een echte lokale server:
alle geheugenparen vinden, samen spelen, focusbehoud, herstart tijdens een
wachtende timer; tellen, fout antwoord, herkansen, pakken en terugleggen; alle
vier kleur/vormmodi, kleurvastheid en het verdwijnen van voortgang bij een
nieuwe ronde of heropenen. Er zijn geen nieuwe zakelijke mutaties of
prestatieopslag toegevoegd. De timerproef gebruikt een browserklok en een
voorspelbare shuffle; antwoorden worden via zichtbare bediening gecontroleerd.

Alle drie schermen zijn gemeten op 390, 820 en 1440 pixels, in licht, donker en
bordeaux, met RTL en 200% tekstgrootte. Representatieve mobiele en desktopbeelden
zijn visueel beoordeeld. Bewijs: `.review/foundation-spelen-*`. De ontwerpratel
is drie schermen aangescherpt: 165 van 332 HTML-schermen gemigreerd, 167
resterend. Lokale validatie is geen onafhankelijke productiekwalificatie.

Build en volledige repositorycontrole geslaagd. De 912 verlopen APPWERKT-bewijzen blijven een open releasevoorwaarde.

## Gezinskeuken, Geldmaatje en Schooldag — 28 december 2026

Deze drie bestaande gezinsroutes gebruiken nu uitsluitend de centrale DS-root,
met de gedeelde gezinsbediening, kalender en een aanvullende huishoudcomponent.
De losse stijlblokken en legacybladen zijn verwijderd. Edge volgt het actieve
tabblad: weekmenu plannen, boodschappen toevoegen, een spaardoel of vraag aan
Meike voorbereiden, en een agendapunt openen. Deze ingangen verplaatsen de focus
of openen het formulier; zij bewaren of versturen zelf niets.

Gezinskeuken actualiseert de afvinkstand en opruimknop na een wijziging. Een
mislukte vaste boodschap blijft in het invoerveld en krijgt een zichtbare melding.
Geldmaatje gebruikt een toegankelijke voortgangsmeter, onderscheidt een laadfout
van een leeg overzicht en toont de bestaande handmatige route wanneer AI niet
beschikbaar is. Er wordt geen bankbetaling toegevoegd: het spaarpotje houdt
bedragen bij. Invoervelden hebben toegankelijke namen.

Schooldag gebruikt een native dialoog met focus, Escape en toetsenbordbediening
van lijstregels. Maand, week, lijst, herhaling, verjaardag en gezinskleuren blijven
werken. Schoolpunten blijven alleen-lezen. Een vertraagd antwoord mag een nieuwer
gekozen venster niet vervangen; bij een laadfout verdwijnt de nieuwe-afspraakknop.
De bestaande serverrechten blijven eigenaar van alle mutaties.

Vier nieuwe browserproeven slagen op een echte tijdelijke server, aangevuld met
54 bestaande domein-, school- en agendacontroles: 58 geslaagde controles zonder
skips. Bewaren en heropenen, gerichte serveruitval, modelvrije hulp, afvinken,
herhaling en de schoolgrens zijn inbegrepen. Alle drie routes zijn gecontroleerd
op 390, 820 en 1440 pixels, in licht, donker en bordeaux, met RTL en 200%
tekstgrootte. Representatieve mobiele en desktopbeelden zijn visueel beoordeeld.
Bewijs: `.review/huishouden-*`.

De ontwerpratel is drie schermen aangescherpt: 168 van 332 HTML-schermen staan op
het Design System; 164 resteren. Dit zijn lokale controles, geen onafhankelijke
productiekwalificatie of productie-uitrol.

Build en volledige repositorycontrole geslaagd. De 912 verlopen APPWERKT-bewijzen blijven een open releasevoorwaarde.

## Even rust en Voorleesverhaaltjes — 28 december 2026

Beide schermen gebruiken uitsluitend de centrale DS-root, de Foundation-schil
en contextuele Edge. Het gedeelde component `foundation-ontspanning.css`
combineert rustige leesvlakken, dunne lijnen en bestaande kleuraccenten. De
oude bewegende achtergrond is verwijderd: die schilderde een donkere grond
onder de lichte tekststand. De desktopwerkruimte en centrale toegangsdeur
blijven bij hun bestaande eigenaar.

Even rust biedt per actief onderdeel de passende Edge-actie: ademhaling starten
of stoppen, een stiltemoment beginnen of stoppen en een andere bemoediging lezen.
De losse starttimer is verdwenen; onmiddellijk stoppen of van onderdeel wisselen
kan de ademhaling niet alsnog starten. Verbergen of verlaten stopt de timers.
Kleurkeuzes zijn benoemde toetsenbordknoppen. Het tekenvlak behoudt de virtuele
16:9-verhouding en bestaande streken bij paneelwissels;
het blijft tijdelijk op dit scherm. Er wordt geen oefenresultaat opgeslagen.

Voorleesverhaaltjes behoudt alle zes bestaande verhalen en de napraatvragen.
Edge laat kiezen, bladeren en afsluiten. De verhaaltitel krijgt focus bij openen;
na sluiten keert focus terug naar het gekozen verhaal. Bladzijden slaan nooit
vanzelf om en er is geen nieuwe geluid- of opslagfunctie.

Vijf browserproeven slagen zonder skips, op echte tijdelijke servers: drie
nieuwe DS-proeven en de bestaande rust- en speelhoekproeven. Ze controleren
start/stop, fasewisseling, de volledige minuut, tekenen en wissen,
toetsenbordkleuren, alle verhalen, focusherstel, heropenen en de gesloten deur
zonder Foundation-pas. De bestaande rustproef gebruikt nu een echte toegestane
gezinssessie in plaats van programmaklikken achter de toegangsdeur.

Beide routes zijn gemeten op 390, 820 en 1440 pixels in licht, donker en bordeaux,
met RTL en 200% tekstgrootte. Actieve stijlen en één Edge zijn gecontroleerd;
representatieve mobiele en desktopbeelden zijn visueel beoordeeld. Bewijs:
`.review/ontspanning-gecontroleerd.log` en `.review/ontspanning-beelden/`.
De ontwerpratel telt 170 van 332 schermen; 162 resteren. Dit zijn lokale
controles, geen onafhankelijke productiekwalificatie of productie-uitrol.

Build en volledige repositorycontrole geslaagd. De 912 verlopen APPWERKT-bewijzen blijven een open releasevoorwaarde.

## Buurtruil en Wat speelt er — 28 december 2026

Beide ledenroutes laden nu uitsluitend de centrale DS-root en de lokale fonts.
De gedeelde component `foundation-buurt` gebruikt semantische kleuren, dunne
scheidingen, leesbare statussen en rustige formulieren. De bestaande desktop-
werkruimte, domeincontrollers en ledenautorisatie blijven eigenaar. De oude
route-CSS, premium/heritage-stijlbladen en levendekleur-injectie zijn verwijderd.

Edge biedt een aanbod of kwestie voorbereiden (focus op de invoer), eigen
bijdragen bekijken en kwesties bijwerken. Voorbereiden verstuurt niets; plaatsen,
intrekken en zichtbaar maken blijven afzonderlijke handelingen van de gebruiker.
Partijvoorstellen behouden hun gedeelde, ongewogen bronpresentatie.

Buurtruil negeert late antwoorden na een filter- of stadswissel. Beide formulieren
houden een tweede klik tegen zolang opslag loopt en wissen geen tussentijds
gewijzigde invoer. Een niet ontvangen opslagantwoord geeft een onzekere uitkomst,
geen succes of claim dat niets is gebeurd. Na heropenen leest de gebruiker de
bestaande bijdrage terug; de browser verstuurt die niet automatisch opnieuw.
Dit is behoud van de bestaande domeinroutes, geen nieuwe EAP-kwalificatie of
universele exactly-once-garantie.

Validatie: **28/28 gerichte tests, zonder skips**, inclusief vijf nieuwe
browserproeven, de bestaande burger/kantoor-keten en de Buurtruil/DoeNetwerk-
domeinproeven. Echte tijdelijke server en opslag voor plaatsen, teruglezen,
intrekken en samen-doen-toestemming. Gecontroleerde netwerkinterceptie voor late
resultaten, serverfout en verloren antwoord ná werkelijke opslag. Drie breedtes
(390/820/1440), licht/donker/bordeaux, RTL, 200% tekst, één Edge en uitsluitend
DS-stijlbladen. Mobiele en desktopbeelden visueel nagekeken.
Bewijs: `.review/buurt-gecontroleerd.log` en `.review/buurt-beelden/`.

Migratiestand: **172/332 HTML-schermen**, 160 resterend. Deze twee schermen zijn
geen bewijs dat de overige routes of de productie-/herstelketen gekwalificeerd zijn.

Build en volledige repositorycontrole (78 regels) geslaagd. De DS-ratel is op
twee verwijderde stijlblokken aangescherpt. De 912 verlopen APPWERKT-bewijzen
blijven een open releasevoorwaarde. Logs: `.review/buurt-build.log`,
`.review/buurt-check.log` en `.review/buurt-ratel.log`.

## Stadsraad en Kwesties behandelen — 28 december 2026

`partner.html` en `kwestiekantoor.html` laden uitsluitend fonts en de centrale
DS-root. De component `foundation-bestuur` bouwt voort op de gedeelde Foundation-
formulieren en lijsten: rustige scheidingen, semantische kleuren, leesbare
raadstafel en voortgangstellers. Desktopwerkruimte en domeincontrollers blijven
behouden; de oude stijlen, hulpklassen en levendekleur-injectie zijn verwijderd.

Edge biedt de raadstafel bijwerken en een voorstel bij een concrete lab-uitslag
voorbereiden. Het voorstel opent in een gelabelde native dialoog met focus op de
invoer; annuleren verstuurt niets. Stemmen en afsluiten blijven aparte bestaande
domeinhandelingen. Op het kwestiekantoor biedt Edge bijwerken en een registratie
voorbereiden, zonder zelf een partij in te schrijven of een uitkomst te bepalen.

De Stadsraad stuurt het bestaande ledenaccount expliciet mee naast de raadcode.
De server blijft de combinatie autoriseren. Na een mislukte verversing verdwijnen
oude raadgegevens en de exportbron, en wordt de fout zichtbaar buiten de toegangspoort.
Dubbele verzending tijdens een lopend voorstel wordt geblokkeerd. Ook als de
gebruiker het venster sluit, blijft een onzeker opslagresultaat zichtbaar; na
heropenen wordt het werkelijk opgeslagen voorstel teruggelezen. Geen automatische
herhaling en geen nieuwe EAP- of productiekwalificatieclaim.

**11/11 gerichte tests geslaagd, zonder skips**: vijf nieuwe DS-browserproeven,
de bestaande burger/kantoor-browserketen en vijf Stadsraad-domeinproeven. Echte
server en tijdelijke opslag voor voorstellen, stemmen, besluiten en kwestie-
behandeling. Dezelfde bestaande regel weigert afsluiten totdat beide kanten
hebben gestemd. Ontbrekend account en ontbrekende kantoorbevoegdheid blijven
gesloten. Gecontroleerde netwerkfouten bewijzen foutweergave en verloren antwoorden
na daadwerkelijke opslag. Drie breedtes (390/820/1440), drie weergaven, RTL, 200%
tekst, één Edge en uitsluitend DS-stijlbladen; mobiele en desktopbeelden bekeken.
Bewijs: `.review/bestuur-gecontroleerd.log` en `.review/bestuur-beelden/`.

Migratiestand: **174/332 HTML-schermen**, 158 resterend.

Build en volledige repositorycontrole (78 regels) geslaagd. Twee routes strakker
vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven een open
releasevoorwaarde; geen publicatie naar productie. Logs: `.review/bestuur-build.log`,
`.review/bestuur-check.log` en `.review/bestuur-ratel.log`.
## Eigen giften, hulpvraag en vrijwilligerswerk — 28 december 2026

De drie persoonsportalen `os-donateur.html`, `os-deelnemer.html` en
`os-vrijwilliger.html` gebruiken de centrale DS-root, de bestaande werkruimte
en één Edge. Eigen stijlblokken, losse legacybladen en de oude kleurinjectie
zijn verwijderd. Dunne statusaccenten, rustige koppen en toegankelijke
beschikbaarheidsknoppen komen uit `foundation-persoonsportalen.css`.

Edge opent de relevante plek: giften, toestemming, ureninvoer of
beschikbaarheid. Deze acties versturen niets. Giftbewijzen, intrekking en
wijzigingen blijven bij de bestaande domeinserver. Een account én de eigen
code blijven vereist; codes worden niet in browseropslag bewaard. De
noodroute blijft zonder account bereikbaar. Dubbel openen tijdens de
accountvraag of het ophalen wordt tegengehouden.

Vijf nieuwe browserproeven slagen op een tijdelijke echte database, zonder
skips. Ze bewijzen eigen giften en giftbewijs, intrekking met behoud van
reeds verrichte handelingen, opgeslagen beschikbaarheid en het onderscheid
tussen gemelde en bevestigde uren. Herladen vraagt opnieuw de code.
Een ander account krijgt 404 zonder dossier; een onbereikbare server toont
geen succes. Drie breedtes (390/820/1440), drie thema's, RTL, 200% tekst,
één Edge en uitsluitend DS-bladen zijn gecontroleerd. Mobiele en
desktopbeelden zijn visueel bekeken. De tien bestaande controles in
`rtfosdoelgroepen.e2e.js` en `rtfos-afmaak.test.js` slagen eveneens.

De eerste nieuwe proef verwachtte ten onrechte 403 voor een ander account;
de server verbergt het bestaan van diens code met 404. De proef volgt nu
dat bestaande contract en slaagt. Dit is geen verruiming van toegang.
Bewijslogs staan lokaal onder `.review/persoonsportalen-*`.
De DS-controle telt **177/332** gemigreerde HTML-schermen; **155** resteren.
Dit kwalificeert geen volledige platformmigratie, fiscale inhoud of productie.

Build en volledige repositorycontrole (78 regels) geslaagd. Drie routes strakker
vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven open.
Logs: `.review/persoonsportalen-build.log`, `.review/persoonsportalen-check.log`
en `.review/persoonsportalen-ratel.log`. Geen productiepublicatie.

## Organisatieportalen en toegewezen veldwerk — 28 december 2026

`os-portaal.html` en `os-veld.html` gebruiken nu uitsluitend de DS-root en
zelf gehoste fonts, met de bestaande werkruimte en één Edge. De partner-,
gemeente- en ondernemersprojectie behouden hun verschillende domeinantwoorden.
Na openen krijgt de dossierkop focus. Edge biedt per projectie de passende
leesactie; persoonsgegevens worden niet aan gemeentecijfers toegevoegd.
Codes blijven buiten browseropslag. Gelijktijdig openen is geblokkeerd en een
mislukt nieuw verzoek laat geen vorig dossier zichtbaar.

De werklijst behoudt toewijzing als grens. Edge bereidt een rapport voor of
vernieuwt de lijst. Een adres openen blijft een afzonderlijke geauditeerde
handeling. Een laat adresantwoord wordt na vernieuwen genegeerd. Noteren
blokkeert herhaalde klikken zolang het verzoek loopt; een verloren antwoord
wordt als onzeker gemeld, zonder automatische herhaling. Na herladen is het
werkelijk opgeslagen rapport terug te lezen. Een weigering om af te ronden
blijft de domeinmelding tonen. Bij mislukt ophalen verdwijnt oude dossierinhoud.

**18 gerichte controles geslaagd, zonder skips**: vijf nieuwe browserproeven,
vijf bestaande DS-proeven voor de drie persoonsportalen en acht bestaande
controles in `rtfosschermen.e2e.js` en `rtfos-afmaak.test.js`. De nieuwe proeven
gebruiken een echte server, tijdelijke database en benoemde accounts; alleen
fouten en vertraagde/verloren antwoorden worden gecontroleerd opgewekt.
Drie breedtes, drie thema's, RTL, 200% tekst, uitsluitend DS-bladen en één Edge
zijn gemeten. Mobiele en desktopbeelden zijn bekeken. De eerste fixture miste
de vereiste business_sponsorships-module; die is via de bestaande beheerroute
in de teststad geactiveerd, zonder productie- of autorisatiegrens te wijzigen.
Logs: `.review/werkportalen-tests.log`, `.review/werkportalen-gecontroleerd.log`.

Migratiestand: **179/332 HTML-schermen**, 153 resterend. Dit zijn twee routes
met vier rollen, geen vier extra HTML-migraties. Productiekwalificatie blijft
apart; de volledige repositorysuite is hiermee niet uitgevoerd.

Build en volledige repositorycontrole (78 regels) geslaagd. Twee routes strakker
vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven open.
Logs: `.review/werkportalen-build.log`, `.review/werkportalen-check.log` en
`.review/werkportalen-ratel.log`. Geen productiepublicatie.

### Leeftijdsoverzicht en Foundationwinkel — 28 december 2026

`rechten.html` en `winkel.html` laden uitsluitend de centrale DS-root. De
leeftijds- en onderwerpkeuzes hebben een uitgesproken selectiestatus voor
hulptechnologie en behouden toetsenbordfocus na hertekenen. Edge richt de
focus op de leeftijdskeuze of de werkurentabel; de selectie blijft lokaal en
wordt niet opgeslagen. De bestaande juridische en medische informatieteksten
zijn niet gewijzigd of inhoudelijk opnieuw gekwalificeerd.

De winkel hergebruikt de centrale lijst-, invoer- en statuscomponenten.
Artikel- en bestelkoppen zijn echte koppen. Edge bereidt de aankoop voor door
de aantalinvoer te openen en laat bestellingen bekijken; geen van die acties
koopt iets. De bestaande domeincontroller, accountdeur, serverprijs,
voorraadcontrole en kooproute blijven eigenaar. Geen kwalificatie als EAP-actie.

21 afzonderlijke controles geslaagd, geen overgeslagen: twee nieuwe DS-browser-
proeven, de bestaande volledige winkelbrowserketen en achttien bestaande
API-proeven voor gift en ruil. De browserketen koopt in een geïsoleerde echte
serverdatabase en leest de bestelling terug; ontbrekende ontvanger en te weinig
voorraad worden geweigerd. Geen echte betaling bij een externe provider getest.
Drie breedtes, drie thema's, RTL, 200% tekst, uitsluitend DS-bladen en één Edge
zijn gemeten. Mobiele en desktopbeelden zijn bekeken; de mobiele winkel kreeg
na de eerste beeldcontrole expliciet de gedeelde inhoudsgoten.
Log: `.review/informatie-gecontroleerd.log`; beelden: `.review/informatie-beelden/`.

De oude `veilig.html` is niet gemigreerd: de bestaande catalogus geeft deze
route geen toegang, terwijl `veilig-vertrouwd.html` de actieve geregistreerde
gezinsroute is. De eerste browserproef liep daarom op de bestaande gesloten
poort vast; de voorlopige wijzigingen aan die oude route zijn teruggenomen.
Er is geen toegangsuitzondering toegevoegd. De oude verzendmelding op die route
blijft een open opruimpunt, geen in deze batch opgeleverde reparatie.

Migratiestand: **181/332 HTML-schermen**, 151 resterend. De wijzigingen zijn
lokaal beproefd; volledige productiekwalificatie en verlopen APPWERKT-bewijzen
blijven afzonderlijke open punten.

Build en volledige repositorycontrole (78 regels) geslaagd. Twee routes
strakker vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven
open. Logs: `.review/informatie-build.log`, `.review/informatie-check.log` en
`.review/informatie-ratel.log`. Geen productiepublicatie.

### Gezondheidsmaatje en Fotoboekje — 28 december 2026

`gezondheid.html` en `babyboek.html` gebruiken één DS-root, de centrale gezins-
componenten en dezelfde Edge. De nieuwe gedeelde component gezinboek verzorgt
persoonskeuzes, formulieren, eigen foto's, meetbalken en de fotoviewer. Oude
stijlblokken, palet en levendekleur zijn verwijderd; er zijn geen nieuwe foto's
of medische adviezen toegevoegd. De bestaande deelkeuze blijft aanwezig.

Gezondheidsmaatje geeft invoervelden duidelijke toegankelijke namen. Edge
bereidt een medicijn of afspraak voor door het juiste veld te focussen; het
registreert geen inname en geeft geen toestemming. Gezinsleden hebben een
expliciete selectiestatus. Apart toestemming weigeren, geven en met WIS
intrekken blijven bestaande bronhandelingen. Een mislukte overzichtsaanvraag
wist oude weergave en exportmodel, in plaats van eerdere gezondheidsgegevens
als actuele informatie te laten staan. Alleen het nieuwste leesantwoord telt.

Fotoboekje biedt via Edge eerst boekvoorbereiding en daarna momentvoorbereiding.
Bij een ophaalfout biedt dezelfde actie opnieuw laden; een fout wordt niet als
een leeg boekje getoond. De fotoviewer is een native modale dialoog met
focusbegrenzing, Escape en focusherstel. Foto's openen ook met Enter of spatie;
filter- en favorietknoppen publiceren hun selectiestatus. Bewaren, favoriet en
verwijderen blijven bij de bestaande controller en domeinserver. De aanpassing
maakt deze handelingen niet tot EAP-acties.

33 afzonderlijke controles geslaagd, geen overgeslagen: vier nieuwe DS-browser-
proeven, de bestaande toestemmingsbrowserproef en 28 bestaande domeincontroles
voor gezondheid, gezondheidstoestemming en babyboek. De browserketens gebruiken
een echte server met tijdelijke database: toestemming weigeren bewaart niets;
gegeven toestemming bewaart een voorbeeldmiddel, een afspraak wordt teruggelezen,
intrekking wist de gegevens; een boekje met tekst en een kleine testafbeelding
wordt bewaard, heropend, favoriet gemaakt en verwijderd. Foutantwoorden worden
alleen voor de expliciete ophaalfoutproeven opgewekt.

Drie breedtes, drie thema's, RTL, 200% tekst, uitsluitend DS-bladen en één Edge
zijn gemeten; mobiele en desktopbeelden zijn bekeken. De eerste nieuwe
gezondheidsproeven wachtten op invoer achter de bestaande deelkeuze; de proef
opent nu eerst het deel Per gezinslid, zoals een gebruiker dat doet. De poort
of applicatie is hiervoor niet aangepast. Logs: `.review/gezinboek-gecontroleerd.log`
en `.review/gezinboek-domein.log`; beelden: `.review/gezinboek-beelden/`.

Migratiestand: **183/332 HTML-schermen**, 149 resterend. Geen volledige
productiekwalificatie, geen externe medische beoordeling en geen productie-
publicatie. De overige open kwalificatiepunten blijven gelden.

Build en volledige repositorycontrole (78 regels) geslaagd. Twee routes strakker
vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven open.
Logs: `.review/gezinboek-build.log`, `.review/gezinboek-check.log` en
`.review/gezinboek-ratel.log`. Geen productiepublicatie.

### Geven en Klimaatfonds — 28 december 2026

`geven.html` en `klimaatfonds.html` gebruiken één DS-root, de centrale shell en
contextuele Edge. De lokale stijlblokken, losse DS-deelbladen, legacybladen en
levendekleur zijn verwijderd. De gedeelde component `foundation-bijdragen`
verzorgt leesritme, dunne regels, bedragkeuzes, stadselectie en onderzoeksfasen
met semantische tokens. Sectiekoppen hebben een toegankelijk kopniveau;
meldingen worden aangekondigd zonder de focus te verplaatsen.

Edge biedt Gift voorbereiden en Idee voorbereiden uitsluitend in de bestaande
open invoeromgeving. Deze acties richten de focus op het bedrag of de vraag;
zij betalen niets, dienen niets in en brengen geen stem uit. De bestaande
accountdeur, gesloten giftstand, servergeleverde gevolgen, menselijke
bevestiging, aliaskeuze en bescherming tegen dubbele stemmen blijven intact.
De bestaande controllers worden hiermee niet als EAP-gekwalificeerd verklaard.

59 afzonderlijke controles geslaagd, geen overgeslagen: twee nieuwe DS-browser-
proeven, twee bestaande browserketens en 55 gift- en gift/ruil-domeincontroles.
De echte tijdelijke server bewijst de gesloten giftstand, voorbereiding zonder
betaling, weigering van een te korte buurtvraag, indiening in het Living Lab,
het duurzaamheidsfilter, verplichte alias en weigering van een tweede stem.
Drie breedtes, drie thema's, RTL, 200% tekst, één Edge en uitsluitend DS-bladen
zijn gecontroleerd. De nieuwe Edge-proeven voeren geen zakelijke mutatie uit.
De browserketen voor geven bevestigt geen echte betaling; fiscale inhoud en
productiegeldstromen zijn in deze ontwerpstap niet opnieuw gekwalificeerd.

Mobiele en desktopbeelden bekeken; checkboxvorm verfijnd en de browserproeven
herhaald. Logs: `.review/bijdragen-eindbrowser.log` en
`.review/bijdragen-domein.log`; beelden: `.review/bijdragen-beelden/`.
Migratiestand: **185/332 HTML-schermen**, 147 resterend. Geen productiepublicatie.

Build en volledige repositorycontrole (78 regels) geslaagd. Twee routes strakker
vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen blijven open.
Logs: `.review/bijdragen-build.log`, `.review/bijdragen-check.log` en
`.review/bijdragen-ratel-vast.log`. Geen productiepublicatie.

### Lesbord en leerlingenschrift — 28 december 2026

`bord.html` en `schrift.html` gebruiken één DS-root en centrale Edge. Lokale
stijlblokken, losse DS-deelbladen, legacybladen, palet en levendekleur zijn
verwijderd. `foundation-leswerk` verzorgt de responsieve bordruimte, invoer,
leerlinglijst, schriftbladen, gesprekken en dialoog. Op mobiel volgt het
begeleiderspaneel het bord in de pagina in plaats van de onderste helft vast
te bedekken. De eigen lesonderdelen blijven bereikbaar naast de centrale Edge.

Edge biedt Opgave voorbereiden en, binnen de geopende leerhulp, Leerhulp
voorbereiden. Beide richten focus op invoer zonder iets in te dienen. De
schoolpassen blijven tijdelijk in sessionStorage; de bestaande gezinspoort,
serverrollen, lescode, expliciete deelname en live-stroom blijven eigenaar.
De oorspronkelijke tekenkleuren en opgeslagen tekengegevens zijn behouden;
de gereedschap- en kleurkeuzes zijn nu echte benoemde knoppen. Ook bladkeuze
en de leerlinglijst werken met het toetsenbord. Selectiestatus en de open
stand van het begeleiderspaneel zijn toegankelijk benoemd. Schriftdialogen
gebruiken de centrale dialoogpresentatie.

De bestaande QR-deelfunctie laadt haar twee bestaande modules nu expliciet met
defer in de bordpagina; de QR wordt pas bij openen getekend. Dit lost de
onbesliste dynamische laadgraaf op zonder uitzondering op het DS-contract.
De lessleutel blijft in het fragment en komt niet in request-URL of Referer.

Tien afzonderlijke controles geslaagd, geen overgeslagen: één nieuwe volledige
DS-browserketen, twee bestaande browserketens en zeven domeincontroles voor
lesstroom, lesrechten en schoolsessies. De nieuwe keten gebruikt een echte
server met tijdelijke opslag: begeleider zet opgave klaar, leerling ontvangt
haar live, bewaart een bladzijde, leest die na herladen terug en de begeleider
opent het schrift met het toetsenbord. Escape herstelt focus. Edge-voorbereiding
verstuurt geen opgave of leerhulpvraag. Drie breedtes, drie thema's, RTL, 200%
tekst, uitsluitend DS-bladen en één Edge zijn gecontroleerd. De eerste nieuwe
proef gebruikte de verkeerde veldnaam voor lesdeelname; de fixture is aangepast
aan het bestaande servercontract, zonder de toegangsregels te veranderen.

Logs: `.review/leswerk-definitief-browser.log`, `.review/leswerk-domein.log` en
`.review/leswerk-ratel3.log`. Schermbeelden in `.review/leswerk-beelden/` zijn
bekeken. Geen nieuwe EAP-kwalificatie, geen herkwalificatie van alle bestaande
teken-/opslagfouten of AI-inhoud. Migratiestand: **187/332 HTML-schermen**, 145
resterend. Geen productiepublicatie.

De beeldcontrole vond ook een canvas dat vóór het openen van de gezinspoort
op 1×1 pixel was geïnitialiseerd. Het bord en het live leerlingbord volgen nu
hun eigen zichtbare afmetingen met ResizeObserver. De browserketen wacht op
een bruikbaar canvas en tekent een streek die de echte server accepteert.
De eerste repositorycheck vond twee achtergebleven legacy-hulpklassen; die
zijn verwijderd, zonder de oude stylesheet opnieuw toe te voegen.

Build en herhaalde volledige repositorycontrole (78 regels) geslaagd. Twee
routes strakker vastgelegd in de DS-ratel. De 912 verlopen APPWERKT-bewijzen
blijven open. Logs: `.review/leswerk-build2.log`, `.review/leswerk-check2.log`
en `.review/leswerk-ratel-vast.log`. Geen productiepublicatie.

### Registratie en de buurtingang — 28 december 2026

`registreren.html` en `os-publiek.html` laden uitsluitend de centrale DS-root
met zelf gehoste fonts. De lokale stijlblokken en losse legacybladen zijn
verwijderd. Twee kleine DS-componenten dragen de intake en buurtcompositie,
met logische richtingen, dunne lijnen en semantische kleuraccenten.

Registratie bewaart de vier bestaande deuren. Edge brengt de gebruiker naar
registratiekeuze of voortgang, zonder een aanvraag in te dienen. De school-,
vrijwilligers- en partnerintake krijgen focus bij openen; annuleren brengt die
terug naar de eigen keuze. Er staat slechts één intakepaneel open. De
server blijft eigenaar van toelating en vereiste bewijsstukken. Een fout na
succesvolle indiening door gebruik van `event.currentTarget` na `await` is
hersteld: de formulierreferentie wordt vóór de aanvraag bewaard. Een
onbereikbare catalogus meldt zichtbaar buiten het nog verborgen formulier.
Statusuitval wordt onderscheiden van een door de server geweigerde statuslink;
de bewaarde registratie blijft staan en de melding vraagt niet opnieuw in te
dienen. Dit is geen nieuwe EAP-uitvoeringsgarantie voor deze intakes.

De buurtingang toont haar eigen stadkiezer en inhoud ook op desktop direct,
zonder de extra generieke wereldcover en ingeklapte kopie van het overzicht.
De bestaande desktopwerkruimte, widgets, beeldbediening, routegeheugen,
Experience-controller en accountgrenzen blijven aanwezig. Het bestaande
sfeerbeeld blijft als zodanig benoemd; het levert geen aanbod of personenbewijs.
Edge opent hulp, projecten en activiteiten via dezelfde bronknoppen. Zonder
gekozen stad blijft de bestaande vraag om eerst een stad te kiezen leidend;
na keuze krijgt het werkelijke doelblok focus. De publieke stadsquery blijft
uitsluitend tegen de serverlijst gecontroleerd en haalt geen persoonlijke
Experience-projectie op. De gegenereerde appcatalogus is niet handmatig gewijzigd.

`experience-network.js` gebruikt voor bestaande navigatie `location.assign`
en voor het bestaande resultaatanker `setAttribute('href', ...)`. Hierdoor
onderscheidt de laadgraaf die navigatie van een dynamische script/stylesheetbron;
bestemming en handoff-server blijven ongewijzigd. Geen laadgraafuitzondering.

Gerichte verificatie: **23 unieke controles geslaagd, geen overgeslagen**:

- Nieuwe registratiebrowserproef: drie echte intakes, teruglezing na heropenen,
  Edge zonder indiening, annuleren/focus en echte netwerkonderbreking van
  catalogus en status.
- Nieuwe buurtbrowserproef: echte open stad en activiteit, Edge vóór en na
  stadskeuze (ook desktop), onbekende slug en publieke gegevensgrens.
- Beide: 390, 820 en 1440 px, Licht/Donker/Bordeaux, RTL, 200% tekst,
  geen horizontale overloop, één Edge en uitsluitend DS-presentatie.
- Bestaande gezinsregistratiebrowserproef: verschillende pincodes geweigerd,
  vervolgens daadwerkelijk gezin aangemaakt en naar beheer doorgestuurd.
- Vier bestaande doelgroepbrowserketens en elf buurt-/netwerkregressies.
- Vier domeinregistratieproeven: catalogus, vereiste bevoegdheid,
  Boardroom-toelating en minderjarige vrijwilliger.

Logs: `.review/ingangen-eindbrowser.log`, `.review/ingangen-browser-definitief.log`,
`.review/registreren-gezin.log`, `.review/ingangen-regressie.log` en
`.review/registreren-domein.log`. Schermbeelden in `.review/ingangen-beelden/`.
Niet opnieuw gekwalificeerd: alle Experience-dialogen, gezinsuitnodigingen,
alle registratieopslagstoringen of de volledige Foundation-wereld. De eerdere
EAP-/Trust Anchor-productiebeperkingen blijven open. Migratiestand:
**189/332 HTML-schermen**, 143 resterend. Geen productiepublicatie.

Build en volledige repositorycontrole (78 regels) geslaagd. De eerste controle vond één nieuwe browserproef met een eigen pageerror-luisteraar; die gebruikt nu de voorgeschreven gedeelde helper. De buurtproef en volledige controle zijn daarna opnieuw geslaagd. De DS-ratel is voor beide routes aangescherpt. De 912 verlopen APPWERKT-bewijzen blijven open. Logs: `.review/ingangen-build2.log`, `.review/ingangen-check2.log` en `.review/ingangen-buurt-hercontrole.log`.

### RTG School en Lesmaker — leerpaspoort en lesregie

`/apps/rtgschool.html` en `/apps/lesmaker.html` gebruiken één DS-root en de
centrale component `school.css`. Oude stijllagen, lokale stijlblokken en
paletscripts zijn verwijderd. Work en Foundation behouden hun wereldaccent;
leerresultaten blijven persoonlijk en worden geen ranglijst.

Edge biedt leerfase, leerlijn en bijlesvraag voorbereiden op het zichtbare
schooldeel. In Lesmaker wisselt de beschikbare actie van les voorbereiden naar
klasvoortgang bekijken zodra de echte les bestaat. Deze acties verplaatsen de
focus; inschrijving, bijlesverzoek, lesaanmaak en lesregie blijven expliciet bij
de bestaande controllers en serverroutes. Labels en live status zijn toegevoegd.
Lesmaker belooft geen AI wanneer alleen lokale basisstof beschikbaar is. Een
mislukte statuslezing of afsluiting krijgt een zichtbare melding en wordt niet
als geslaagde afsluiting weergegeven.

**18 unieke gerichte controles geslaagd**: twee nieuwe DS-browserketens, de
bestaande deelmenu-/deep-linkproef en vijftien onderwijs-, bijles-, advies- en
schoolniveautests. De browser gebruikt echte inschrijving en teruglezing na
heropenen, een echte les en deelnemer, een echte vraag en afsluiting, plus een
netwerkonderbreking tijdens afsluiten. Edge veroorzaakt geen inschrijving of
lesmutatie. Beide schermen gecontroleerd op 390, 820 en 1440 px, drie thema's,
RTL, 200% tekst, horizontale overloop, één Edge en uitsluitend DS-presentatie.
Schermbeelden zijn visueel bekeken. Logs: `.review/school-browser-final.log`,
`.review/school-deelmenu.log`, `.review/school-domein.log`; beelden:
`.review/school-beelden/`.

Niet opnieuw gekwalificeerd: alle examenvarianten, bibliotheekzoekgedrag,
langdurige leshervatting of de volledige onderwijsomgeving. De bestaande
EAP-/Trust Anchor-productiebeperkingen blijven open. Stand: **191/332
HTML-schermen**, 141 resterend. Geen productiepublicatie.

De eerdere eindcontrole werd onderbroken door ENOSPC. Na de eerste hervatting
zijn de twee resterende oude hulpklasse-afhankelijkheden verwijderd. De twee
browserketens zijn op die definitieve bron opnieuw geslaagd
(`.review/school-browser-hervat.log`). Na vrijmaken van schijfruimte is ook de
build geslaagd (`.review/school-build-herkansing.log`). De tijdelijke
onvolledige minificatie-uitvoer van de eerdere mislukte build is vervangen
door de volledige nieuwe build.

Build en volledige repositorycontrole (78 regels) zijn op de definitieve bron geslaagd. De DS-ratel is aangescherpt naar 191 gemigreerde schermen. De 912 verlopen APPWERKT-bewijzen blijven open; dit is geen productiekwalificatie. Logs: `.review/school-build-herkansing.log` en `.review/school-check-herkansing.log`.

### Identiteitsverificatie en vertegenwoordiging — toestemming en status

`/apps/verificatie.html` en `/apps/vertegenwoordiging.html` gebruiken de centrale
DS-component `vertrouwen.css`, zonder lokale stijllagen. Wereldaccenten blijven
behouden. Edge biedt status, privacyuitleg, team, eigen grens en handelingen als
contextuele leesacties. Uploaden, accepteren, begrenzen en intrekken blijven
expliciete handelingen bij de bestaande controllers en serverroutes.

Statusmeldingen blijven leesbaar en worden toegankelijk aangekondigd. Het
toestemmingsvenster opent bij de uitleg, niet bij de bevestigingsknop. Interne
documentnamen zijn uit de gebruikersuitleg verwijderd; bevoegdheidsregels zijn
ongewijzigd. Intrekken wist de eerdere handelingen niet.

**35 gerichte controles geslaagd, zonder overgeslagen tests**, waaronder twee
echte browserketens: upload, menselijke beoordeling en teruglezing; voorstel,
mislukte bevestiging, expliciet accepteren, begrenzen, intrekken en heropenen.
Edge veroorzaakt geen mutatie. Beide schermen zijn gecontroleerd op 390, 820
en 1440 px, drie thema's, RTL, 200% tekst, overloop en één Edge. Het
toestemmingsvenster is tevens op alle drie formaten gecontroleerd. De mobiele
simulatie is visueel bekeken. Log: `.review/vertrouwen-definitief.log`; beelden:
`.review/vertrouwen-beelden/`.

Stand: **193/332 HTML-schermen**, 139 resterend. Deze proeven kwalificeren niet
de volledige identiteitsketen, alle delegatievarianten of productievoorzieningen.
De bestaande EAP- en Trust Anchor-beperkingen blijven open. Geen productiepublicatie.

Build en volledige repositorycontrole (78 regels) geslaagd. De DS-ratel is aangescherpt naar 193 schermen. De 912 verlopen APPWERKT-bewijzen blijven open. Logs: `.review/vertrouwen-build.log` en `.review/vertrouwen-check.log`.

### Privé binnen Social en de festivalgast — gezelschap

`/apps/sociaal-prive.html` en `/apps/festival-gast.html` gebruiken één DS-root
en de centrale component `gezelschap.css`. De privéhub houdt de zes bestaande
ingangen; de aparte suitebalk en het Reality-commandodeck zijn vervangen door
de gedeelde Edge. Toegang wordt niet algemeen als Lifestyle-recht voorgesteld:
de bestemming blijft eigenaar van voorwaarden en gegevens.

Edge opent besloten ruimtes, festivalpas, programma of groepscode. Verborgen
festivalonderdelen leveren geen acties. Aanmaken, deelnemen, code vernieuwen
en pascode tonen blijven expliciete bronhandelingen. Een verbindingsfout is
geen leeg festivaloverzicht of bevestigde mutatie. Na de eerste deelname komt
ook de editie-selector weer terug. Eenmalige codes blijven na herladen verborgen.

44 gerichte controles, waaronder één echte browserketen voor beide schermen,
festivalgast- en groepsregels en Social-regressies. De browser beproeft deelname,
groepsaanmaak, een onderbroken aanvraag, teruglezing, één Edge zonder mutaties,
390/820/1440 px, drie thema's, RTL en 200% tekst. De mobiele schermbeelden zijn
visueel bekeken. De Social-bronproef herkent nu gemigreerde DS-roots in plaats
van ook daar de oude Intelligence-stijllaag te eisen.

Deze batch bewijst niet de volledige ticketverkoop, alle pascodes of alle
Social-bestemmingen. Stand: **195/332 HTML-schermen**, 137 resterend. De bestaande
EAP-, Trust Anchor- en productiebeperkingen blijven open. Logs:
`.review/gezelschap-eindproef.log`; beelden: `.review/gezelschap-beelden/`.

Build en volledige repositorycontrole (78 regels) geslaagd. DS-ratel aangescherpt naar 195 schermen. De 912 verlopen APPWERKT-bewijzen blijven open. Logs: `.review/gezelschap-build.log` en `.review/gezelschap-check.log`. Geen productiepublicatie.

### Living Lab en Labpas — onderzoek en deelname

`/apps/livinglab.html` en `/apps/labpas.html` gebruiken de centrale
`labwerk.css`-component en één DS-root. De lokale stijlblokken en paletscripts
zijn verwijderd. De bestaande onderzoekscontroller, accountdeur, deelmenu en
dossierbediening blijven eigenaar. Het bewonersscherm benoemt nu de vereiste
accountdeur in plaats van ten onrechte accountloze toegang te beloven.

Edge bereidt een onderzoek of buurtvraag voor en opent onderzoeken,
Observatorium of labpas. De juiste bestaande sectie opent met toetsenbordfocus;
Edge maakt geen studie of bijdrage aan. Status blijft leesbaar, netwerkuitval
wordt als onbevestigde uitkomst benoemd en een geweigerde dossierstap toont de
reden in het open dossier. De onderzoeksroute gebruikt fijne kleuraccenten en
loopt op mobiel over meerdere regels.

De gerichte reeks omvat 30 controles: twee bestaande browserketens (waaronder
de volledige onderzoekscyclus), een nieuwe DS-browserketen voor beide routes,
plus domein-, toegangs- en terugtrekproeven. De DS-proef meet 390/820/1440 px,
drie thema's, RTL, 200% tekst, één Edge, voorbereiding zonder mutatie, echte
studie- en buurtvraagopslag met teruglezing, een geweigerde hypothese en
verbindingsverlies bij het openen van een labpas. Mobiele beelden zijn visueel
bekeken. Logs: `.review/labwerk-eindproef.log`; beelden:
`.review/labwerk-beelden/`.

Dit kwalificeert niet alle instrumenten, publicatievarianten of de volledige
onderzoeksomgeving. Stand: **197/332 HTML-schermen**, 135 resterend. De bestaande
EAP-, Trust Anchor- en productiekwalificatiepunten blijven open.

De dynamische deelnemers-, ethiek-, bewijs-, apparatuur- en herstelblokken
gebruiken nu eveneens de centrale tussenruimte. De laatste herhaling op deze
bronversie slaagt: 30/30 controles, zonder skips
(`.review/labwerk-afgerond.log`). De volledige foutreden in het dossier is
ook op zichtbare positie gecontroleerd.

Build en volledige repositorycontrole (78 regels) geslaagd. Logs:
`.review/labwerk-build-final.log` en `.review/labwerk-check-final.log`.
De 912 verlopen APPWERKT-bewijzen blijven open. Geen productiepublicatie.

### Veilig en isolatie — overzicht, voorbereiding en grenzen

`/apps/veilig.html` en `/apps/isolatie.html` gebruiken één DS-root en de centrale
`veiligwerk.css`-component. Lokale stijlblokken en losse paletbladen zijn
verwijderd. Ook de dynamische veiligheidsstanden gebruiken centrale tussenruimte.
De bestaande controllers, kring, serverklok en autorisatie blijven eigenaar.
De oude veiligheidsnavigatie staat in de inhoud; alleen Edge blijft zweven.
Het extra keuzepaneel is een gewone uitklapbare regio, geen nagebootste modale laag.

Edge opent het actuele veiligheidsbeeld, bereidt de thuiswacht voor of toont de
kring. In de cockpit verplaatst Edge de focus naar de maatregel, effectieve
stand of het uitvoeringsspoor. Geen van deze Edge-acties verstuurt een alarm,
wijzigt een kring of verstrengt een stand. De bestaande expliciete knoppen
blijven verantwoordelijk voor uitvoering. Een onbereikbare veiligheidsbron wordt
niet langer ten onrechte als een ontbrekende inlog getoond.

De browserreeks slaagt met 15 controles, zonder skips. De bestaande vier standen,
codewoordafscherming, telleropruiming en echte cockpitautorisatie zijn behouden.
De nieuwe proef controleert 390/820/1440 px, drie thema's, RTL, 200% tekst,
één Edge, voorbereiding zonder mutatie, verbindingsverlies, een echte
isolatieproef zonder standwijziging en weigering zonder inlog. Mobiele beelden
zijn visueel beoordeeld. Logs: `.review/veiligwerk-browser-final.log`; beelden:
`.review/veiligwerk-beelden/`.

Stand: **199/332 HTML-schermen**, 133 resterend. Deze schermmigratie kwalificeert
niet de volledige alarmbezorging, alle isolatieceremonies of productieherstel.
De EAP-, Trust Anchor- en overige productiepoorten blijven afzonderlijk gelden.

De aanvullende domeinreeks slaagt met 30/30 controles, zonder skips
(`.review/veiligwerk-domein.log`), inclusief servergestuurde thuiswacht,
kringtoegang, de eerlijke veiligheidsgrens en isolatiebeheer. Samen met de
schermreeks zijn dat 45 geslaagde gerichte controles.

Build en volledige repositorycontrole (78 regels) geslaagd. Logs:
`.review/veiligwerk-build.log` en `.review/veiligwerk-check.log`.
De 912 verlopen APPWERKT-bewijzen blijven open. Niet gemerged of gepubliceerd.


## Enterprise Campus en RTG AI-kantoor

De twee kantoorhosts gebruiken één DS-root en centrale `kantoorwerk.css`-presentatie.
Alle zestien dynamische afdelingsschermen delen dezelfde werktafel. De native
inklapbare kantoorselectie houdt mobiel ruimte vrij. Lokale stijlblokken en losse
paletbladen zijn verwijderd; bestaande controllers en toegangscontrole blijven eigenaar.

Edge opent werkpunten, bezetting, gereedheid, journaal of onderzoeksvraag met focus.
Deze voorbereiding schrijft niets en start geen training of roeroverdracht. Een
verbindingsfout meldt dat de actuele uitkomst onbevestigd is. De kantoorcontroller
gebruikt voor getallen en tijden de document- of browsertaal.

52 gerichte controles geslaagd zonder skips: 50 domein- en markupcontroles en twee
browserketens. Alle zestien afdelingen openen; een werkelijk opgeslagen werkpunt
komt na herladen terug. Beide hosts zijn gemeten op 390/820/1440 px, drie thema's,
RTL, 200% tekst en één Edge. Ook voorbereiding zonder mutatie, verbindingsverlies,
kantoorinlog en weigering zonder inlog zijn beproefd. Mobiele beelden zijn visueel
beoordeeld. Logs: `.review/kantoorwerk-browser-final.log` en
`.review/kantoorwerk-domein-final.log`; beelden: `.review/kantoorwerk-beelden/`.

Stand: **201/332 HTML-schermen**, 131 resterend. De zestien afdelingen tellen als
dynamische schermen binnen één host, niet als zestien gemigreerde HTML-bestanden.
Dit kwalificeert niet alle kantoorinstrumenten, autonome AI-uitvoering of
productieherstel. De EAP- en Trust Anchor-productiepoorten blijven afzonderlijk gelden.

Build en volledige repositorycontrole (78 regels) geslaagd. Logs:
`.review/kantoorwerk-build.log` en `.review/kantoorwerk-check.log`.
De 912 verlopen APPWERKT-bewijzen blijven open. Niet gemerged of gepubliceerd.

## Verslaggever en redactiekantoor

De verslaggevers-PDA en het RTG-redactiekantoor gebruiken één DS-root en
`redactiewerk.css`. De schrijftafel, drukkerij en nieuwstips delen fijne lijnen,
leesbare formulieren, statusaccenten en dezelfde Edge. Legacybladen en lokale
stijlblokken zijn verwijderd. Controllers zijn naar eigen scripts verplaatst;
de leveranciersredactie en kantoorredactie houden hun eigen gegevens en rechten.

Edge opent de verslaginvoer, recente stukken en bestaande redactiepanelen zonder
publicatie of statuswijziging. Publiceren, eindredactie en drukstatus blijven
expliciete bronhandelingen. Formuliervelden hebben toegankelijke namen en
foutmeldingen blijven leesbaar in de pagina. Bij transportverlies wordt geen
succes gemeld en blijft de verslaginvoer behouden. De introductie adviseert
feitencontrole voordat een verslag wordt gepubliceerd.

25 gerichte controles geslaagd zonder skips: 23 domein- en herkomstcontroles en
twee browserketens. De browser bewijst conceptopslag en teruglezing, een editie
in samenstelling, Edge zonder mutaties, verbindingsverlies en afgesloten
invoer zonder inlog. Beide hosts en alle drie kantoorpanelen zijn gemeten op
390/820/1440 px, drie thema's, RTL, 200% tekst en één Edge. De mobiele beelden
zijn visueel beoordeeld. Logs: `.review/redactiewerk-browser-final.log` en
`.review/redactiewerk-domein.log`; beelden: `.review/redactiewerk-beelden/`.

Stand: **203/332 HTML-schermen**, 129 resterend. Deze schermmigratie kwalificeert
niet de volledige nieuwsdistributie, fysieke drukstraat of alle redactieroutes.
EAP, Trust Anchor en de overige productiepoorten blijven afzonderlijk gelden.

Build en volledige repositorycontrole (78 regels) geslaagd. Logs:
`.review/redactiewerk-build-final.log` en `.review/redactiewerk-check-final.log`.
De DS-controle bevestigt 203 gemigreerde schermen zonder schendingen. De 912
verlopen APPWERKT-bewijzen blijven open. Niet gemerged of gepubliceerd.

## Persoonlijk inzicht, voorkeuren en sessies

Mijn neigingen, Wat weet RTG van mij en Waar ben ik aanwezig gebruiken één
DS-root en de centrale `persoonlijk-inzicht.css`. De losse stijlblokken en
legacybladen zijn verwijderd. Voorkeuren, gegevensherkomst en sessiebewijs blijven
bij de bestaande controllers en domeinen. Onbekend blijft een afzonderlijke
uitslag; de gegevenskaart toont soorten gegevens, geen persoonlijke waarden.

Edge biedt uitsluitend navigatie naar aanwezige informatie. Een leeg of verborgen
onderdeel levert geen actie. Wijzigen, vergeten, toestelbinding en sessie-intrekking
blijven expliciete bronhandelingen. Transportverlies geeft een onbevestigde
uitkomst. Na een mislukte voorkeurinzending blijven de gekozen opties staan en
wordt de knop weer beschikbaar; er volgt geen automatische herhaling. Sessiemeldingen
blijven leesbaar in de pagina in plaats van naast Edge te verdwijnen.

72 gerichte controles geslaagd zonder skips: 62 domeincontroles en 10
browsercontroles. De bestaande ketens bewijzen intake, werkende bestemmingen,
vergeten, gegevensherkomst en het intrekken van andere sessies met behoud van de
eigen sessie. De nieuwe schermproef meet alle drie hosts op 390/820/1440 px, drie
thema's, RTL, 200% tekst, één Edge, voorbereiding zonder mutaties, verbindingsverlies
en afgesloten informatie zonder inlog. Ook een bewust afgebroken antwoordpoging
behoudt de selectie. De bestaande contrast- en aanraakproeven slagen. Mobiele
beelden zijn visueel beoordeeld. Logs: `.review/inzicht-browser-final.log`,
`.review/inzicht-context-final.log` en `.review/inzicht-domein.log`; beelden:
`.review/inzicht-beelden/`.

Stand: **206/332 HTML-schermen**, 126 resterend. Dit is geen volledige
productiekwalificatie van identiteit, toestelbinding of gegevensverwijdering.
EAP, Trust Anchor en de overige productiepoorten blijven afzonderlijk gelden.

Build en volledige repositorycontrole (78 regels) geslaagd. Logs:
`.review/inzicht-build.log` en `.review/inzicht-check.log`. De DS-controle bevestigt
206 gemigreerde schermen zonder schendingen. De 912 verlopen APPWERKT-bewijzen
blijven open. Niet gemerged of gepubliceerd.

### Openbare hulpschermen — 28 december 2026

`foundation/onveilig.html` en `foundation/wegwijzer.html` gebruiken nu de
centrale DS-root en `hulpruimte.css`: dunne scheidingen, gedeelde typografie,
subtiele accenten en passende bediening in licht, donker en bordeaux.
De losse Foundation-, Heritage- en inline stijllagen zijn verwijderd.

De bestaande privacykeuze blijft leidend: deze twee openbare schermen houden
hun neutrale titel, noindex/no-referrer en directe uitstap. Er wordt geen
persoonlijke Edge, wereldrail of iOS-navigatieschil toegevoegd. De noodnummers
blijven voor de categorieën en het formulier staan. Meenemen blijft beschikbaar
in de documentstroom, zodat het de uitstapknop niet overlapt. Verbindingsuitval
bij de voordeur geeft een voorleesbare onzekere uitkomst zonder automatisch
opnieuw versturen.

De onderzochte derde route `foundation/veilig.html` wordt door de bestaande
serverdeur geweigerd omdat `rtf-veilig` niet meer in de appcatalogus staat. De
catalogus bevat `veilig-vertrouwd`. De oude route is in deze batch niet gewijzigd
of als werkende migratie geteld; de autorisatie is niet verruimd.

Bewijs: 33 gerichte domein/regressietests en 2 echte browserproeven geslaagd,
zonder skips. De bestaande verzoek-code-stand-intrekken-keten blijft werken.
De nieuwe proef controleert 390/820/1440 pixels, drie thema's, RTL, 200% tekst,
geen legacybladen of persoonlijke Edge, en een afgebroken statusverzoek zonder
onterechte bevestiging. Logs: `.review/hulp-domein.log`,
`.review/hulp-browser-final.log`; beelden: `.review/hulp-beelden-final/`.

Stand: **208/332 HTML-schermen**, 124 resterend. De gedeelde vormgeving is geen
herkwalificatie van de inhoud of bereikbaarheid van externe hulplijnen. De
bestaande inhoud is behouden. EAP, Trust Anchor en productiepoorten blijven
afzonderlijk van toepassing; deze batch vormt geen publicatie of productiekwalificatie.

Build en de volledige repositorycontrole (78 regels) zijn geslaagd:
`.review/hulp-build.log` en `.review/hulp-check-final.log`. De DS-controle
bevestigt 208 gemigreerde schermen zonder schendingen. De 912 verlopen
APPWERKT-bewijzen blijven open. Niet gemerged of gepubliceerd.


### Zakelijke aanvraag en merkbeheer — 28 december 2026

`partner-worden.html` en `merken.html` gebruiken de centrale DS-root en
`zakelijk-schermen.css`. De losse stijllagen zijn vervangen door gedeelde
kleuren, typografie, dunne scheidingen en responsive formulieren.
Edge bereidt de partneraanvraag voor en opent aanvragen, beoordeling en
merkbeheer. Versturen en uitrollen blijven expliciete bronhandelingen;
annuleren van de uitrolbevestiging veroorzaakt geen mutatie.

De partneruitleg sluit nu aan op de bestaande zakelijke-paseis. Bestaande
controllers en serverautorisatie blijven leidend. Bij verbindingsverlies
blijft de invoer behouden en wordt de uitkomst als onbevestigd gemeld.

Bewijs: 38 domeintests en 1 echte browserproef geslaagd, zonder skips.
De browser controleert voorbereiding zonder mutatie, aanvragen en
merk/vestigingskoppelingen na heropenen, uitrol annuleren, gasttoegang,
verbindingsverlies, drie thema's, 390/820/1440 pixels, RTL en 200% tekst.
De bewust afgebroken aanvraag is vóór verzending gestopt; dit bewijst geen
algemene idempotentie bij een verloren antwoord na opslag.
Logs: `.review/zakelijk-domein.log`, `.review/zakelijk-browser-final.log`;
beelden: `.review/zakelijk-beelden/`.

Build, repositorycontrole (78 regels) en DS-controle zijn geslaagd.
Stand: **210/332 HTML-schermen**, 122 resterend. Logs:
`.review/zakelijk-build.log`, `.review/zakelijk-check.log` en
`.review/zakelijk-ds-final.log`. De 912 verlopen APPWERKT-bewijzen blijven
open. Deze batch kwalificeert EAP of Trust Anchor niet opnieuw en is geen
productiepublicatie.


### Leven en Het Vooruitzicht — 29 december 2026

`leven.html` en `living-os.html` gebruiken één DS-root met `leefruimte.css`.
De oude wereld-, Leven- en LivingOS-bladen zijn van deze routes verwijderd.
Panelen passen zich aan de beschikbare ruimte aan; de mobiele navigatierijen
scrollen binnen hun eigen breedte. Kleuren voor routekeuzes komen uit de
centrale tokens, niet langer uit JavaScript. Edge opent de bestaande
bronpanelen op telefoon en desktop. De avondplanner blijft van `avond.html`.

De bronlijn en het aanbod worden teruggelezen en niet aangevuld met verzonnen
beschikbaarheid. Het Vooruitzicht onderscheidt opgeslagen intentie,
voorbereiding en providerbevestiging. Een verbindingsfout zegt nu dat de uitkomst
onbevestigd is; JSON-fouten worden niet meer als een leeg succes behandeld.
Annuleren van het toestemmingsvenster werkt ook zonder het verplichte vakje aan
te vinken. Alleen expliciet akkoord geeft de bestaande voorbereiding vrij.
Dit is geen nieuwe EAP-aansluiting of kwalificatie van deze oudere actieroute.

Bewijs: 23 domein-/waarheidstests en 10 gerichte regressie-/browsercontroles
(waarvan 2 echte browserproeven) geslaagd, zonder skips. Ze controleren de
werkelijke levenslijn en zaakfilter, bereikbaarheid via Edge op mobiel en
desktop, broninvoer na heropenen, annuleren zonder mutatie, expliciete
voorbereiding zonder onterechte providerbevestiging en behoud van lokale
invoer bij verbindingsverlies. De browsermatrix omvat 390/820/1440 pixels,
licht/donker/bordeaux, RTL, 200% tekst en uitsluitend DS-stijlen.
De gedeelde testhelper ontvouwt nu ook een ingeklapte DS-Edge voordat hij Acties
opent; de oude adapter wordt op een DS-scherm niet ten onrechte aangesproken.
Logs: `.review/leefruimte-domein.log`, `.review/leefruimte-browser-final.log`;
beelden: `.review/leefruimte-beelden/`.

Stand: **212/332 HTML-schermen**, 120 resterend. De bronstatusproef gebruikt
plaatselijke testgegevens. Volledige productiekwalificatie en de 912 verlopen
APPWERKT-bewijzen blijven open. Niet gemerged of live gepubliceerd.

Na de wijziging van de gedeelde browserhelper is ook het taalbewijs opnieuw
gemeten: 27 aanvullende tests geslaagd; de drie taalrapporten zijn vernieuwd
met hun bestaande beperkingen. Dit is geen kwalificatie van alle 114 talen.
Log: `.review/leefruimte-language.log`.

Build, DS-controle (212 schermen, geen schendingen) en de definitieve
repositorycontrole (78 regels) zijn geslaagd. Logs:
`.review/leefruimte-build.log`, `.review/leefruimte-ds-final.log`,
`.review/leefruimte-check-final.log`.


### Platformregister en App Store-inkoopdossier — 29 december 2026

`platformregister.html` en `appstore-dossier.html` gebruiken de centrale DS-root
met `registerruimte.css`. Oude stijllagen en beide inline stijlblokken zijn
verwijderd. Gedeelde typografie, fijne scheidingen, subtiele statusaccenten en
flexibele lijsten vervangen de lokale vormgeving. De registerkaart heeft een
benoemd native dialoogvenster met toetsenbordbediening.

Edge zoekt in het register, wist filters, bladert en leest het dossier opnieuw.
Het appdossier kan terug naar het kanaaldossier. Deze handelingen lezen alleen;
schakelen blijft van de boardroom. Leden- en kantoortoegang blijven door de
bestaande server afgedwongen. Bij verbindingsverlies verschijnt een leesfout,
verdwijnt de oude paginasamenvatting en stopt paginering totdat herladen slaagt.
JSON-fouten worden niet meer als een leeg succesvol antwoord behandeld.

Bewijs: 17 domeintests en 1 echte browserproef geslaagd, zonder skips. De proef
vergelijkt registerregels en dossierbewijs met de werkelijke serverantwoorden,
controleert paginering, lege filters, het aandachtsfilter, native dialoogfocus,
leesfouten en herstel, en toegang zonder sessie. De browsermatrix omvat
390/820/1440 pixels, licht/donker/bordeaux, RTL, 200% tekst en alleen DS-stijlen.
De app voor de dossierproef wordt uitsluitend in de tijdelijke testdatabase
gepubliceerd; de toegankelijkheidskeuring is een expliciete fixture. Dit is
geen certificering van een echte app of van de uitgeversketen.
Logs: `.review/registerruimte-domein.log`, `.review/registerruimte-browser.log`;
beelden: `.review/registerruimte-beelden/`.

Stand: **214/332 HTML-schermen**, 118 resterend. De 912 verlopen APPWERKT-bewijzen
blijven open. Deze schermmigratie is geen herkwalificatie van EAP, Trust Anchor
of productie. Niet gemerged of live gepubliceerd.

Build, DS-controle (214 schermen, geen schendingen) en volledige
repositorycontrole (78 regels) zijn geslaagd. Logs:
`.review/registerruimte-build.log`, `.review/registerruimte-ds-final.log`,
`.review/registerruimte-check.log`.

## 29 december 2026 — Uitgeverswerkplek en App Store-keuring

`appstore-uitgever.html` en `appstore-kantoor.html` gebruiken nu uitsluitend de
DS-root en het gedeelde component `uitgeefruimte.css`. Twee inline stijlblokken
en de oude stijlimports zijn verwijderd. Formulieren, bronbewerking,
machtigingen, versiehistorie, afdracht en keuringsbevindingen behouden hun
bestaande eigenaar. Tabellen scrollen binnen hun eigen vlak; velden, tekst en
acties passen ook in een smal werkruimtevenster. De kleuren komen uit de
centrale tokens voor licht, donker en bordeaux.

Edge opent de versievoorbereiding, het naslagwerk, de inzendingen, uitgevers en
het kanaaldossier. Alleen de bestaande leesactie voor de wachtrij is toegevoegd
aan Edge. Publiceren, weigeren, intrekken, afdracht en teruggaven blijven
expliciete bronhandelingen onder serverautorisatie. Mislukte leesverzoeken naar
afdracht en teruggaven tonen een onbekende stand in plaats van afwezigheid van
de betaalmodule of een lege lijst. Ongeldige JSON is geen succesvol leeg antwoord.

De bestaande basisprojectbron staat nu als JSON naast de editor, gescheiden van
de uitvoerende werkplekcode. Een mislukte of vertraagde levering vervangt geen
gewijzigd werk; de knop blokkeert dubbele starts. De export blijft een lokale
JSON-download. De laadgraaf wordt hiermee zonder nieuwe uitzonderingen bewezen.

Bewijs: **39 tests geslaagd**, zonder skips: 37 App Store-, toegankelijkheids-
en vierogentests, één nieuwe browserproef en de bestaande volledige privéketen
(bronbewerking, export/import, privétester, echte cel, versie-update, feedback en
intrekking). De nieuwe proef bewaart en exporteert een werkelijk project, doet
een proefkeuring zonder inzending, zendt daarna expliciet in en controleert dat
publicatie zonder toegankelijkheidsbewijs wordt geweigerd. Vervolgens weigert
de bevoegde beoordelaar de lokale testinzending. Edge-navigatie doet geen
inzending. Ook gasttoegang, twee onderbroken leesroutes, herstel, 390/820/1440
pixels, drie thema's, RTL, 200% tekst en uitsluitend DS-stijlen zijn gecontroleerd.
De uitgebreidere privéketen gebruikt haar bestaande lokale keuringsfixtures;
dit is geen productiecertificering. Logs: `.review/uitgeefruimte-domein.log`,
`.review/uitgeefruimte-browser.log`, `.review/uitgeefruimte-prive.log`.
Beelden: `.review/uitgeefruimte-beelden/`.

Stand: **216/332 HTML-schermen**, 116 resterend. De 912 verlopen APPWERKT-bewijzen
blijven open. Geen herkwalificatie van EAP, Trust Anchor of productie; niet
samengevoegd of live gepubliceerd.

Build, DS-controle (216 schermen, geen schendingen) en volledige
repositorycontrole (78 regels) zijn geslaagd. Logs:
`.review/uitgeefruimte-build.log`, `.review/uitgeefruimte-ds-final.log`,
`.review/uitgeefruimte-check.log`.


## Entourage en Cercle — 29 december 2026

Beide persoonlijke registers gebruiken nu de centrale DS-root en de gedeelde
Edge. De eigen stijlblokken, oude stijllagen en dubbele sociale overlays zijn
verwijderd. Sociale regie blijft bereikbaar via de bestaande applicatie.
Dunne scheidingslijnen, rustige invoervelden en bescheiden kleuraccenten volgen
de drie thema's. De exportknop staat in de normale schermindeling, zodat hij op
mobiel geen invoer of opslaan bedekt; dezelfde bronactie blijft in Edge beschikbaar.

Edge opent de voorbereiding via het bestaande deelmenu en de echte invoervelden.
Ook wijzigen vanuit een lijst opent eerst het juiste onderdeel. Reizigers
controleren, clubgegevens doorzoeken en het overzicht opnieuw lezen gebruiken
de bestaande broncontrollers. Voorbereiden schrijft niets. Documentgegevens,
clubgegevens, gastpassen en toegangsrechten blijven bij hun domeineigenaar.
Onvolledige antwoorden worden als leesfout getoond en de exportbron wordt bij
opnieuw laden leeggemaakt, zodat oude gegevens niet als actuele export blijven staan.

Validatie: **19 tests geslaagd, geen overgeslagen**: 17 domeincontroles, de
bestaande deelmenu-browserproef en de nieuwe kringbeheer-browserketen. Die keten
controleert opslaan en wijzigen, documenten, de gereedheidscontrole tegenover de
server, gastpas gebruiken en terugboeken, duurzaam herladen, leesfouten,
voorbereiden zonder mutatie en de inloggrens. Drie thema's op 390/820/1440 pixels,
RTL, 200% tekst en uitsluitend DS-stijlen zijn gecontroleerd. Beelden op mobiel
en desktop zijn bekeken. Logs: `.review/kringbeheer-domein.log`,
`.review/kringbeheer-deelmenu.log`, `.review/kringbeheer-browser-final.log`;
beelden: `.review/kringbeheer-beelden/`.

Stand: **218/332 HTML-schermen**, 114 resterend. De 912 verlopen APPWERKT-bewijzen
blijven open. Deze lokale proeven zijn geen productiekwalificatie en geen nieuwe
kwalificatie van EAP of Trust Anchor. Niet samengevoegd of live gepubliceerd.

Build, DS-controle (218 schermen, geen schendingen) en volledige
repositorycontrole (78 regels) zijn geslaagd. Logs:
`.review/kringbeheer-build.log`, `.review/kringbeheer-ds-final.log`,
`.review/kringbeheer-check-final.log`.


## Horeca Command en PDA Service — 29 december 2026

De twee resterende centrale servicewerkplekken gebruiken nu de DS-root, de
bestaande horeca-componenten en een gedeelde servicecomponent. De oude
Command-, WorkOS-, zaakscherm- en PDA-stijlen zijn verwijderd. Zaal, keuken,
werkstanden, wijklens, gerechten, venue en offlinebestellingen blijven onder
hun bestaande controllers. De bedrijfsroutes en serverautorisatie zijn niet
gewijzigd.

Edge opent zaal/keuken, gerechten en de werklijst via de echte bronbediening.
De leesacties versturen geen bestelling, publicatie of servicebesluit. De
PDA heeft geen tweede onderste WorkOS-balk. De navigatie neemt ook binnen de
smalle desktopwerkruimte niet langer een halve pagina in. De vaste
veiligheidsclaim in de kop is vervangen door een neutraal serviceopschrift;
het controlepaneel toont vóór de bronrespons dat controles nog laden.

Validatie: **36 tests geslaagd, geen overgeslagen**: 32 domeintests voor
rekening, keuken, werklijst en offlineverwerking; vier browserketens voor de
zaal/keuken, PDA, echte verbindingsuitval en de DS/Edge-presentatie. De bestaande
PDA-proef bedient nu de expliciete DS-actie voor verversen. De inhoudelijke
beweringen zijn behouden, inclusief allergie, wijkfilters, ontvangst, uitgifte
en de lokale betaalfixture. De offlineproef controleert ook een verloren
antwoord en voorkomt een dubbele bestelling. Dit is een lokale proef, geen
validatie van echte betaalrails of een operationele horeca-installatie.

Drie thema's op 390/820/1440 pixels, RTL, 200% tekst, uitsluitend DS-stijlen,
Edge-leesacties zonder zakelijke schrijfaanroepen en de uitgelogde deur zijn
gecontroleerd. Mobiele en desktopbeelden zijn bekeken. Logs:
`.review/horeca-service-domein.log`, `.review/horeca-service-browser.log`
(geslaagde zaal-/keukenproef; eerdere PDA/DS-fouten staan eveneens in dit log),
`.review/horeca-service-browser2.log` (PDA en DS geslaagd),
`.review/horeca-service-final-browser.log` (offline en DS geslaagd),
`.review/horeca-service-ds-browser.log` (laatste DS-versie geslaagd).
Beelden: `.review/horeca-service-beelden/`.

Stand: **220/332 HTML-schermen**, 112 resterend. De 912 verlopen APPWERKT-bewijzen
blijven een open releasevoorwaarde. Geen productie- of EAP/Trust Anchor-keuring;
niet samengevoegd of live gepubliceerd.

Build, DS-controle (220 schermen, geen schendingen) en volledige
repositorycontrole (78 regels) zijn geslaagd. Logs:
`.review/horeca-service-build-final.log`, `.review/horeca-service-ds-final.log`,
`.review/horeca-service-check.log`.

## 29 december 2026 — Bedrijfspakketten, catalogus en contextuele Edge

Bedrijfspakketten gebruikt nu uitsluitend de DS-root, de gedeelde shell en
wereldwerkruimte. De catalogusselectie, werkplekken, apps, technieken en
voorgestelde indeling delen semantische kleuren, dunne lijnen en responsieve
velden. De plattegrond is leesbaar van boven weergegeven; de oude claim van
een 3D-weergave is verwijderd. QR-codes worden als demonstratielabels benoemd,
het kantoor als voorstel zonder bevestigde beschikbaarheid.

Edge biedt bij een geopend pakket de bestaande advieshandeling. De server,
autorisatie en catalogus blijven eigenaar. Zonder persoonlijk advies toont het
scherm dat de situatie niet beoordeeld is, in plaats van een ongefundeerde
passendheidsclaim. Een nieuwe selectie wist het oude exportmodel en advies;
een laat antwoord van een vorige selectie kan de nieuwe niet overschrijven.
Tijdens een adviesverzoek is de knop uitgeschakeld.

Validatie: zeven controles geslaagd, niets overgeslagen: zes bestaande
catalogus- en routetests plus een browserketen met echte registratie en
catalogus, Edge-advies zonder model, mislukte bronlezing en herstel, herladen,
uitgelogde toegang, drie thema's op 390/820/1440 pixels, RTL, 200% tekst en
uitsluitend DS-stijlen. Mobiele en desktopbeelden zijn bekeken. Logs:
`.review/bedrijfspakketten-tests.log`,
`.review/bedrijfspakketten-browser-final.log`; beelden:
`.review/bedrijfspakketten-beelden/`.

Stand: **221/332 HTML-schermen**, 111 resterend. Dit is lokale validatie;
geen productie- of EAP/Trust Anchor-kwalificatie, geen merge of livepublicatie.

Build, DS-controle (221 schermen, geen schendingen) en alle 78
repositoryregels zijn geslaagd. De 912 verlopen APPWERKT-bewijzen blijven
open voor release. Logs: `.review/bedrijfspakketten-build.log`,
`.review/bedrijfspakketten-ds-final.log`, `.review/bedrijfspakketten-check.log`.

## 29 december 2026 — Stadsdoos en Gemeente-PDA

Beide buitendienstschermen gebruiken de DS-root, de gedeelde Edge en hun
bestaande wereldwerkruimte. De bronlijsten, ploegkeuze, statusbediening,
formulieren en Rahul-weergave delen semantische kleuren en responsieve
opmaak. De oude inline stijlblokken en losse stijlingangen zijn verwijderd.
Stadsdoos behoudt het bestaande deelmenu; Gemeente-PDA behoudt zijn ploegfilter.

Edge biedt expliciet opnieuw lezen en op de ingelogde Gemeente-PDA het
bestaande gesprek met Rahul. Domeinroutes, autorisatie, statuswijzigingen,
apparaatregistratie en hartslag blijven bij hun oorspronkelijke controllers.
De wisselknop staat in de eigen schermkop. Afmelden wist de oude werklijst,
exportbron, pincode en Rahul-uitkomst en verbergt dienstacties. Een oud
lijstantwoord kan een nieuwe ploeg of afgemelde dienst niet overschrijven.
Een laat Rahul-antwoord wordt niet overgenomen in een andere sessie.

Bij Stadsdoos annuleert het sluiten van de notitievraag nu ook het klaarmelden.
Een mislukte bronlezing verwijdert de oude vloot en exportbron. Online/offline
staat in tekst naast de kleur; de apparaatsleutel heeft een afgeschermd veld.

Validatie: **20 controles geslaagd, geen overgeslagen**: 19 bestaande
Gemeente/Stad-domeintests en één browserketen voor beide schermen. De browser
registreert een inwoner, maakt een echte melding, meldt een medewerker aan,
wijzigt de status en leest die bij de melder terug. Ook ploegwisseling,
Edge-lezen, Rahul openen, heropenen van de dienst, afmelden, annuleren zonder
schrijfaanroep, bronuitval/herstel en uitgelogde toegang zijn gecontroleerd.
Drie thema's op 390/820/1440 pixels, RTL, 200% tekst en uitsluitend DS-stijlen
slagen. Mobiele en desktopbeelden zijn bekeken. Dit is een lokale proef met
seeddata, geen fysieke stadsinstallatie of productiegebruik.

Logs: `.review/buitendienst-final-tests.log`,
`.review/buitendienst-ds-final.log`; beelden: `.review/buitendienst-beelden/`.
De eerdere browserproef gebruikte ten onrechte een verborgen deel van het
Stadsdoos-deelmenu; de definitieve proef bedient eerst het bestaande deelmenu.

Stand: **223/332 HTML-schermen**, 109 resterend. Geen merge, livepublicatie
of productie- en EAP/Trust Anchor-kwalificatie.

Build en alle 78 repositoryregels geslaagd. De 912 verlopen APPWERKT-bewijzen
blijven een open releasevoorwaarde. Logs: `.review/buitendienst-build.log`,
`.review/buitendienst-check.log`.

## 29 december 2026 — RTG Command en de kantoorwerkplekken

Command gebruikt de centrale DS-root, gedeelde Edge en wereldwerkruimte.
De volledige werkpleknavigatie, zoekbalk, kaarten, tabellen, formulieren,
herstelketens, bewijsstanden en meldingen delen nu één component. De oude
stijlroot en inline presentatie in de bronfragmenten zijn verwijderd; de
berekende breedte van de capaciteitsmeter blijft brondata. De bundel is vanuit
de oorspronkelijke fragmenten opnieuw opgebouwd.

Edge biedt opnieuw lezen van de huidige werkplek en openen van de bestaande
kantoorzoeker. Beide gebruiken de oorspronkelijke controller. De leesactie
roept uitsluitend de startbron aan; bestuurlijke mutaties, goedkeuringen en
herstel blijven onder hun bestaande routes en controles. Bij terugkeer naar
de inlog worden oude puls, startgegevens, plan en object gewist en zijn de
leesacties verborgen. Een onbekende/laadstand krijgt een neutrale indicator.

Validatie: **21 controles geslaagd, geen overgeslagen**. Negentien bestaande
Command-domeintests en de bestaande browserketen voor werkplekken, operator,
objectdossier, bewijsuitklap, incidenten en tijdlijn slagen. De aanvullende
DS-browserketen leest alle werkplekken uit de daadwerkelijke rail en opent
ze elk op 390 en 1440 pixels. Ook Edge-lezen zonder bestuursmutatie, zoeken,
heropenen van de werkplek, verlopen sessie en uitgelogde toegang zijn getoetst.
Drie thema's op 390/820/1440 pixels, RTL, 200% tekst, één Edge en uitsluitend
DS-stijlen zijn gecontroleerd. Mobiele en desktopbeelden zijn bekeken.

Logs: `.review/commandkantoor-browser.log`, `.review/commandkantoor-tests.log`;
beelden: `.review/commandkantoor-beelden/`.
Stand: **224/332 HTML-schermen**, 108 resterend. Command telt als één
HTML-scherm; zijn interne werkplekken zijn geen extra pagina's in die teller.
Dit is lokale validatie, geen productiekwalificatie of EAP/Trust Anchor-keuring.

Build, DS-controle (224 schermen, geen schendingen) en alle 78 repositoryregels
zijn geslaagd. De bundelindex is opnieuw gegenereerd nadat de eerste
repositorycontrole die als verouderd aanwees. De 912 verlopen APPWERKT-bewijzen
blijven open voor release. Logs: `.review/commandkantoor-build.log`,
`.review/commandkantoor-ds-final.log`, `.review/commandkantoor-check-final.log`.
Niet samengevoegd of live gepubliceerd.

## 29 december 2026 — zakelijke betalingen en websitebeheer

`zaakpay.html` en `zaakweb.html` gebruiken één DS-root en de bestaande
WorkOS-werkruimte, met eigen scoped componenten `zaakpay` en `zaakwebsite`.
De oude stijlblokken en losse erfenisbladen zijn verwijderd. Saldo, transacties,
tegoeden, sitegegevens, personeel en publicatie blijven bij hun oorspronkelijke
domeincontrollers en serverrechten. De mobiele betaalwerkplek gebruikt één
leesbare kolom; kleuren, dunne lijnen en focus volgen de gedeelde thema's.

Edge kan saldo/tegoeden opnieuw lezen en de betaalcode- of tegoedinvoer
focussen. Dit int niets en zet geen geld klaar. Bij websitebeheer opent Edge
de bestaande cijfers, versies, teamlijst en het publicatiespoor, of vernieuwt
de bron. Publiceren, offline zetten en wijzigen blijven aparte bronhandelingen.

Een nog niet gelezen saldo wordt niet als nul getoond. Bij een mislukte
saldo-opvraag worden oude bewegingen en hun exportbron gewist; niet beschikbare
tegoeden krijgen een uitleg. Een verlopen sessie toont de bestaande deur.
Een ongeldig publicatiemoment geeft nu een begrijpelijke melding zonder
verzoek, in plaats van een onbehandelde datumfout.

**39 afzonderlijke lokale tests geslaagd**: twee bestaande Zaakpay-browserketens,
zeven betaal-/tegoedtests, 28 webplatformtests en twee nieuwe DS-browserketens.
Dit omvat echte lokale geldboekingen, managerweigering, tegoedverzilvering,
lokale websitegeneratie, offline/online, bronuitval en herstel, heropenen,
uitgelogde toegang en Edge zonder mutatie. Beide schermen zijn getoetst op
390/820/1440 pixels in drie thema's, RTL, 200% tekst, één Edge en uitsluitend
DS-stijlen. Mobiele en desktopbeelden zijn visueel gecontroleerd.

Bewijs: `.review/zaakpay-final-tests.log`, `.review/zaakpay-auth-final.log`,
`.review/zaakwebsite-tests.log`, `.review/zaakwerk-browser-final.log`;
beelden: `.review/zaakwerk-beelden/`.
Stand: **226/332 HTML-schermen**, 106 resterend. Deze lokale proef bewijst geen
externe betaalprovider, productiepublicatie of EAP/Trust Anchor-kwalificatie.

Build, DS-controle (226 schermen, geen schendingen) en alle 78 repositoryregels
zijn geslaagd. De eerste repositorycontrole wees een breed streepje in de
laadtekst af; dat is vervangen door de tekst "Laden". De 912 verlopen
APPWERKT-bewijzen blijven open voor release. Logs:
`.review/zaakwerk-build-final.log`, `.review/zaakwerk-ds-final.log`,
`.review/zaakwerk-check-final2.log`. Niet samengevoegd of live gepubliceerd.

## 29 december 2026 — naamaanvragen en gedeeld spelscherm

`klankwerk-kantoor.html` en `spelscherm.html` gebruiken het centrale designsysteem
met scoped componenten `naamkantoor` en `spelscherm`. De oude stijlblokken en
losse stijlbladen zijn verwijderd. Stand: **228/332 HTML-schermen**, 104 resterend.

In het kantoor leest Edge de naamaanvragen opnieuw. Goedkeuren en afwijzen
blijven menselijke bronhandelingen met de bestaande kantoorbevoegdheid.
Een mislukte bronopvraag wist oude kaarten en exportgegevens; een mislukte
beslissing geeft geen succesmelding. Annuleren van de bevestiging schrijft niets.

Het gedeelde spelscherm krijgt een vrijstaand lippenicoon met toegankelijke
uitleg, sluitbediening en focusterugkeer. Het laadt geen persoonlijke Edge-shell.
De bestaande projectiesessie, spelstand en telefoonbediening blijven behouden.
Een gevonden privacyfout is hersteld: lokale toegankelijkheidsvoorkeuren blijven
werken, maar een achtergebleven accounttoken wordt op een projectiescherm niet
gebruikt om persoonlijke voorkeuren op te halen.

**49 afzonderlijke lokale tests geslaagd**: 35 domein-, browser- en
toegankelijkheidscontroles plus 14 desktopcontroles. De twee nieuwe schermproeven
controleren drie thema's op 390/820/1440 pixels, RTL, 200% tekst, uitsluitend
DS-stijlen en één Edge. De bestaande vier-spelerprojectie bewijst dat de geheime
spelkaart zowel uit de projectie-DOM als uit de netwerkgegevens blijft.
Drie verouderde Foundation-desktopverwachtingen zijn aangepast aan de huidige
schermen, inclusief controle van de daadwerkelijk opgeslagen agenda-inhoud.

Bewijs: `.review/uitgave-projectie-final-tests.log`,
`.review/uitgave-projectie-desktop-final.log`,
`.review/projectie-privacy-final.log`; beelden:
`.review/uitgave-projectie-beelden/`. Mobiele en desktopbeelden zijn bekeken.
De build vereiste nieuwe brongebonden websitebeelden; alle drie zijn opnieuw
vastgelegd en visueel gecontroleerd. De build en DS-controle (228 schermen,
geen schendingen) slagen. De repositorycontrole vereiste vervolgens vernieuwing
van het taalbewijs door de gewijzigde bouwstempel.

Dit is lokale schermvalidatie, geen productiekwalificatie van EAP of Trust Anchor.
De 912 verlopen APPWERKT-bewijzen blijven open voor release. Niet samengevoegd
of live gepubliceerd.

Na vernieuwing van het taalbewijs (27 aanvullende controles geslaagd) slagen
alle 78 repositoryregels. Logs: `.review/uitgave-projectie-build-final.log`,
`.review/uitgave-projectie-ds-final.log`, `.review/uitgave-projectie-taal.log`,
`.review/uitgave-projectie-check-final2.log`.

## 29 december 2026 — eigen trainingen en De Zaal

`training.html` gebruikt de bestaande persoonlijke DS-component met een kleine
trainingaanvulling; `zaal.html` gebruikt de gedeelde uitgeefruimte met een eigen
collectieaanvulling. Beide laden één DS-root. Hun oude stijlblokken en losse
stijlbladen zijn verwijderd. Stand: **230/332 HTML-schermen**, 102 resterend.

Edge kan het trainingsschema opnieuw lezen en de bestaande invoer openen.
Daarbij opent de bestaande deelmenu-owner eerst het juiste deel en gaat de
focus naar de naam. Aftekenen, verwijderen, behandelaarvoorstellen en metingen
blijven bij de oorspronkelijke controllers. Bij bronuitval verdwijnen oude
schema- en logregels; de fout staat bij de actuele stand. De bestaande uitleg
over de grenzen van RTG blijft behouden.

In De Zaal biedt Edge de bestaande drie filters en stoppen met afspelen.
Filteren schrijft niets. Makers, codenamen, volgorde en eindpunt van de
collectie blijven behouden. Niet-aangemelde bezoekers krijgen geen actieve
filter- of stopactie. Fouten bij ophalen of reageren geven geen succesmelding;
een niet-bevestigde reactie blijft in het invoerveld. Een mislukte lijstlezing
wist ook de oude exportbron. De audiomotor is niet gewijzigd; de nieuwe
schermproef gebruikt uitsluitend een stille metadatafixture en start geen audio.

**25 afzonderlijke lokale tests geslaagd**: twee nieuwe DS-browserketens, de
bestaande trainingsschermketen, twaalf trainingsschematests en tien uitgavetests.
De browserketens meten drie thema's op 390/820/1440 pixels, RTL, 200% tekst,
DS-only stijlen, één Edge, nul mutaties bij voorbereidende acties, annuleren,
bronuitval en herstel, heropenen en uitgelogde toegang. De bestaande
trainingsschermtoets gebruikt nu de DS-Edge in plaats van de oude actiebalk.
De laatste gastcontrole is apart herhaald met beide nieuwe browserketens.

Bewijs: `.review/leefritme-final-tests.log`,
`.review/leefritme-guest-final.log`; beelden: `.review/leefritme-beelden/`.
Mobiele en desktopbeelden zijn visueel gecontroleerd. De 912 verlopen
APPWERKT-bewijzen blijven een releasebeperking. Deze schermmigratie kwalificeert
EAP of Trust Anchor niet voor productie. Niet samengevoegd of live gepubliceerd.

Build, DS-controle (230 schermen, geen schendingen) en alle 78 repositoryregels
slagen ook na de laatste wijziging. Logs: `.review/leefritme-build-final.log`,
`.review/leefritme-ds-final.log`, `.review/leefritme-check-final.log`.

## 29 december 2026 — Een avond en de Krant

`avond.html` en `krant.html` laden één DS-root, zonder oude stijlblokken of
losse stijlbladen. Hun semantische componenten volgen de drie thema's. De
Krant hergebruikt bovendien `webblok` voor de eigen gepubliceerde site van de
uitgever. Stand: **232/332 HTML-schermen**, 100 resterend.

Edge opent in Een avond de planner, de eigen avonden en de deelvoorkeuren.
Het aanvragen blijft een expliciete bronhandeling. Een nieuw voorstel wist de
oude uitvoerbare selectie voordat de server antwoordt; een geweigerd voorstel
laat dus geen oude aanvraagknop achter. Aanvragen, voorstellen en bevestigingen
houden hun eigen domeinstatus. Onzekere netwerkuitkomsten beloven geen afwezig
zakelijk effect. De vaste aanvraagbalk is vervangen door een regel bij het
voorstel. Vrije ruimte onder de inhoud houdt ook de onderste opslagknop buiten
Edge, ongeacht de handenvrije schil.

In de Krant opent Edge de krantengids. Artikelen zijn met Enter en spatie
bereikbaar en hun bronadres blijft bij herladen behouden. Een ingetrokken
artikel toont de serverweigering zonder oude artikeltekst. De accountdeur bouwt
na het inloggen de gids opnieuw op. Publicatie, auteurs, correcties en de
vormgeving van uitgevers blijven bij hun oorspronkelijke eigenaren. Het
uitgeversaccent kleurt de scheidingslijn, niet de leestekst van de RTG-schil.

**38 afzonderlijke lokale tests geslaagd**: twee DS-browserketens, de bestaande
avondschermketen en 35 domeincontroles voor avondplanning en journalistiek.
De browserketens meten 390/820/1440 pixels in licht/donker/bordeaux, RTL, 200%
tekst, DS-only stijlen, één Edge, bronuitval, heropenen, gastinlog en het
behouden van niet-bevestigde deelinvoer. Na de laatste tabverfijning zijn beide
nieuwe browserketens opnieuw geslaagd. Mobiele en desktopbeelden zijn visueel
gecontroleerd.

Bewijs: `.review/avond-krant-final-tests.log`,
`.review/avond-krant-layout-final.log`; beelden: `.review/avond-krant-beelden/`.
Deze lokale schermproeven vormen geen productiekwalificatie van EAP of Trust
Anchor. De 912 verlopen APPWERKT-bewijzen blijven een releasebeperking.
Niet samengevoegd of live gepubliceerd.

Build, DS-controle (232 schermen, geen schendingen) en alle 78 repositoryregels
slagen. Logs: `.review/avond-krant-build-final.log`,
`.review/avond-krant-ds-final.log`, `.review/avond-krant-check-final.log`.

### Restaurants en Uitgaan — gedeelde DS en brongetrouwe avond

Restaurants (`foodcourt.html`) en Uitgaan gebruiken nu uitsluitend de centrale
DS-stijlen, met één gedeelde component voor zoeken, filters, locaties, vrije
tijden en de eigen avond. Stand: **234/332 HTML-schermen**, 98 resterend.
Edge opent restaurantzoeken, het opnieuw lezen van de avond en de bestaande
Rahul-invoer. De vijf bestaande bestemmingen blijven bereikbaar via Edge en
navigatie in de inhoud; er staat geen tweede vaste navigatiebalk boven Edge.

Een restaurantaanvraag blijft een aanvraag totdat de aanbieder bevestigt.
Voorbereiden schrijft niets. Onbereikbare vrije tijden verwijderen oude
keuzemogelijkheden. Uitgaan herleest na aanmelden de opgeslagen gastenlijst en
behoudt die na browserherladen. Tijdens aanmelden worden dubbele klikken
tegengehouden. Een onbereikbare bron wordt expliciet als onvolledige avond
getoond, niet als een lege agenda. Aanbiederrechten en betaalde toegang blijven
bij de bestaande domeinserver.

**23 lokale tests geslaagd**: vier browserketens en negentien domein- en
voorzijdecontroles. De twee nieuwe schermproeven meten 390/820/1440 pixels,
licht/donker/bordeaux, RTL, 200% tekst, één Edge, DS-only stijlen, bronuitval,
gasttoegang en herladen. De bestaande dinerketen toetst ook een verloren
antwoord na opslag, reconciliatie, leverancierbevestiging en agenda op mobiel
en desktop. Mobiele en desktopbeelden zijn visueel gecontroleerd; de te grote
checkbox is daarna verfijnd en de volledige gerichte suite is opnieuw geslaagd.

Bewijs: `.review/uiteten-final-tests.log`; beelden:
`.review/uiteten-beelden/`. Deze lokale proeven zijn geen productiekwalificatie
van EAP of Trust Anchor. De 912 verlopen APPWERKT-bewijzen blijven open.
Niet samengevoegd of live gepubliceerd.

Build, DS-controle (234 schermen, geen schendingen) en alle 78 repositoryregels
slagen. Twee achtergebleven hulpklassen bij gastinlog zijn verwijderd. De laatste
browserherhaling gebruikt de opnieuw gebouwde stijlen. Logs:
`.review/uiteten-build.log`, `.review/uiteten-ds-final.log`,
`.review/uiteten-check-final.log`, `.review/uiteten-layout-final.log`.

### Sport en Clubkantoor — wedstrijddag en zeven werkplekken

Sport en het Clubkantoor gebruiken nu de centrale DS-root zonder oude
stijlbladen of eigen stijlblokken. Wedstrijdbeelden, standen, vakken,
toegangstickets, clubcijfers en beheerformulieren delen een component.
Stand: **236/332 HTML-schermen**, 96 resterend.

Edge opent in Sport het bord, de stand, ticketkeuze, eigen tickets en de club.
De tweede vaste sportnavigatie is verwijderd; de vijf tabbladen blijven in de
inhoud bereikbaar. In het Clubkantoor opent Edge de zeven afdelingen en het
bestaande cluboverzicht zonder AI. Wisselen van medewerker blijft een expliciete
actie en wist het werkbeeld. Clubrechten, capaciteit, eenmalige ticketcodes,
betalingen en bestuursbesluiten blijven bij hun bestaande domeincontrollers.

Bij het opnieuw lezen van Sport verdwijnen oude bord- en ticketgegevens ook
uit de deelbron. De sponsorhandeling heet nu "Toon interesse aan de club",
omdat deze knop werkelijk interesse registreert. De neutrale tabmarkering,
haarlijnen en wereldaccenten komen uit de centrale tokens. De clubcijfers
staan op mobiel compact naast elkaar; formulieren kunnen bij grote tekst
omvouwen zonder dat de pagina horizontaal uitloopt.

**26 afzonderlijke lokale tests geslaagd**: vier browserketens, zeven
voorzijde- en onvolledige-standcontroles en vijftien domeintests. De browser
controleert de echte ticketaanvraag, QR-code, herladen, bronuitval, gasttoegang,
teamopslag en het wissen na afmelden. De bestaande clubketen doorloopt alle
zeven afdelingen op 390 en 1440 pixels en controleert rechten, bronwijziging,
vertraagde antwoorden en herstel. De domeinproeven bewijzen onder meer dat
eenzelfde ticketsleutel na een servercrash geen tweede reservering oplevert.

Nieuwe schermproeven meten 390/820/1440 pixels, licht/donker/bordeaux, RTL,
200% tekst, één Edge en uitsluitend DS-stijlen. Mobiele en desktopbeelden zijn
visueel bekeken. Bewijs: `.review/sport-tests-final.log`,
`.review/sport-domain.log`; beelden: `.review/sport-beelden/`.
Dit is lokale schermvalidatie, geen productiekwalificatie van EAP of Trust
Anchor. De 912 verlopen APPWERKT-bewijzen blijven open. Niet samengevoegd of
live gepubliceerd.

Build, DS-controle (236 schermen, geen schendingen) en alle 78 repositoryregels
slagen. Logs: `.review/sport-build-final.log`, `.review/sport-ds-final.log`,
`.review/sport-check-final.log`. De ontwerpgrens is aangescherpt met de twee
verwijderde schermstijlbronnen.

## Meldkamer en Defensie — gedeelde werkplek (29 december 2026)

Stand: **238/332 HTML-schermen**, 94 resterend. Beide routes laden uitsluitend
het centrale Design System, met de nieuwe component `dienst`. De eigen
stijlblokken, legacybladen en gegenereerde stijlhulpklassen zijn verwijderd.
De bestaande controllers, deelmenu's, organisatiekeuze en domeinservers blijven
verantwoordelijk voor toegang en zakelijke handelingen.

De vormgeving omvat meldingen, eenheden, bedden en opnames, consulten,
wachtkamer, SEH, recepten, verwijzingen, afspraken, ketenoverleg en het
rampenoverzicht. Het logistieke bord gebruikt dezelfde typografie, rustige
secties en invoervelden voor paraatheid, materieel, bevoorrading, oefeningen,
veldopvang, verplaatsingen en de bestaande stafwerkkaart. Dit voegt geen
medische of operationele besluitvorming toe. De vijf bestaande triagekleuren
staan nu als semantische tokens in het DS; de geschreven kleur blijft zichtbaar.

Edge biedt aanmelden, materieel of een eenheid voorbereiden, een
voorraadverzoek klaarzetten en het bestaande modelvrije korpsoverzicht lezen.
De beschikbare acties volgen de zichtbare werkplek. Voorbereiden focust alleen
het betreffende veld en voert niets uit. Bij Meldkamer sluit Edge ook aan op
de bestaande aanmelddialoog met Rahul; het verborgen vangnetformulier wordt
niet als beschikbare actie aangeboden.

**25 controles slagen** in `dienst-ds.e2e.js`, `defensie.test.js`,
`hulpdienst-modelvrij.e2e.js`, `hulpdienst-modelvrij.test.js`,
`hulpdienst.test.js` en `hulpdiensten-bord.test.js`. Daaronder vallen de twee
nieuwe browserketens en bestaande proeven met zes korpssoorten op mobiel en
desktop. De nieuwe schermproeven meten drie thema's op 390/820/1440 pixels,
RTL, 200% tekst, uitsluitend DS-stijlen, één Edge, herladen, aanmelden zonder
sessie en voorbereiding zonder zakelijke mutatie. Na de laatste verplaatsing
van de invoerlistener zijn beide nieuwe browserketens opnieuw uitgevoerd.

Mobiele en desktopbeelden zijn visueel gecontroleerd. De openbare
websitevoorbeelden zijn opnieuw vastgelegd nadat de gedeelde tokenbron
veranderde. Bewijs: `.review/dienst-tests-final.log`,
`.review/dienst-browser-final.log`, `.review/dienst-beelden/`,
`.review/dienst-build-final.log` en `.review/dienst-ds-final.log`.
Dit is lokale schermvalidatie; geen volledige APPWERKT-, EAP- of
Trust Anchor-productiekwalificatie. Niet samengevoegd of live gepubliceerd.

Build, DS-controle (238 schermen, geen schendingen) en alle 78 repositoryregels
slagen. Log: `.review/dienst-check-final.log`. De ontwerpgrens is aangescherpt;
de 912 verlopen APPWERKT-bewijzen blijven buiten deze lokale schermkwalificatie.

## Ontdekken en Onderzoekslab — centrale verkenningsschermen (29 december 2026)

Ontdekken (`connect.html`) en het Onderzoekslab (`lab.html`) laden nu de
centrale DS-root. Hun eigen stijlblokken, legacybladen en gegenereerde
stijlhulpklassen zijn verwijderd. De gedeelde component `verkenning` verzorgt
koppen, bronkaarten, filters, invoer en statusregels. De bestaande controllers,
leden- en gezinsdeur, kantoorbevoegdheden en domeinservers blijven eigenaar
van gegevens en handelingen.

Edge biedt plaats invullen, een onderzoeksproject voorbereiden en de
kennisbank doorzoeken wanneer het betreffende onderdeel zichtbaar is. Deze
acties focussen uitsluitend het invoerveld. Een project wordt pas gemaakt
met de bestaande startknop; de menselijke veiligheids- en ethiektoets en
fasevolgorde blijven ongewijzigd. Een ingevulde plaats is een zoekopdracht,
geen opgeslagen voorkeur. De ontdekschuif blijft wel behouden na herladen.

Ook het afdrukbare onderzoeksdossier gebruikt centrale DS-typografie en
kleuren. Het statische `ds/sjablonen/lab-dossier.html` is het afdruksjabloon; projectgegevens
worden ontsnapt in een tijdelijk document geplaatst. Het sjabloon bevat de
expliciete stylesheetverwijzingen, zodat de ontwerpcontrole de laadweg kan
beoordelen. Het afdrukdocument heeft bewust geen Edge. Een niet beschikbaar
sjabloon geeft een foutmelding in plaats van een leeg dossier.

De nieuwe browserketens meten drie thema's op 390/820/1440 pixels, RTL,
200% tekst, uitsluitend DS-stijlen, één Edge per app, voorbereiding zonder
mutatie, opslaan en herladen. Het dossier wordt ook op mobiel en met
printmedia gecontroleerd. De bestaande proeven behouden leden- en
gezinsroutes, expliciete werkimport, broninformatie, Lab Pro, projectfasen,
menselijke goedkeuring en afscherming van onderzoeksgegevens.

Bewijs: `.review/verkenning-tests-final.log`, `.review/verkenning-beelden/`,
`.review/verkenning-build-final.log` en `.review/verkenning-check-final.log`.
Mobiele en desktopbeelden en het afdrukbare dossier zijn visueel beoordeeld.
Dit is lokale schermvalidatie, geen volledige APPWERKT-, EAP- of Trust
Anchor-productiekwalificatie. Niet samengevoegd of live gepubliceerd.

De DS-controle bevestigt **240 gemigreerde schermen**, zonder schendingen.
Van de oorspronkelijke 332 schermen resteren er 92. Het nieuwe interne
DS-afdruksjabloon is geen zelfstandige app en telt niet mee als gemigreerd
appscherm. De ontwerpgrens is aangescherpt van 79 naar 77 schermen met een
eigen stijlblok.

Alle twaalf geselecteerde browser- en domeintests, build en alle 78
repositoryregels slagen op de definitieve indeling. De 912 verlopen
APPWERKT-bewijzen blijven buiten deze lokale schermkwalificatie.

## Gemeente- en Rijksloket — medewerkerswerk (29 december 2026)

De DS-controle bevestigt **242 gemigreerde schermen**, zonder schendingen.
Van de oorspronkelijke 332 schermen resteren er 90. `gemeenteloket.html` en
`rijksloket.html` gebruiken nu de centrale component `loket`; hun zes eigen
stijlblokken en legacybladen zijn verwijderd. De grens voor schermen met
eigen stijlblokken is aangescherpt van 77 naar 75. Ook de dynamische
Wissel-knop krijgt zijn presentatie uit het DS.

De vier gemeenteonderdelen en negen rijksonderdelen houden hun bestaande
controllers en toegangsregels. Koppen, aantallen, dunne tabselecties, dossiers,
velden en meldingen delen dezelfde vormgeving. Edge kan een bekendmaking
voorbereiden en in de rijksbibliotheek het zoekveld focussen; dit plaatst
niets en neemt geen ambtelijk besluit. De bestaande knop Plaatsen blijft de
expliciete bronhandeling. Inloggen, herladen en wisselen blijven werken.

De volledige tabproef vond een bestaande fout: de stemmingstab stuurde een
medewerkerstoken naar een inwonersroute en werd daardoor afgemeld. Het
Rijksloket leest nu de geaggregeerde stemstand via de al bestaande, met
`supplierAuth` en de rijksbevoegdheid beschermde regieroute. Alleen titel,
open/gesloten, opties, aantallen en identificatie worden toegevoegd; geen
persoonsgebonden stemrecht of stemkeuze. Er is geen nieuwe route of ruimere
autorisatie toegevoegd. Openen en sluiten blijven expliciete bronhandelingen.

**40 controles slagen** in `loket-ds.e2e.js`, `gemeente.test.js`,
`overheid.test.js` en `overheidschermen.e2e.js`. De twee nieuwe browserketens
openen alle onderdelen, controleren voorbereiding zonder mutatie, eenmaal
plaatsen, teruglezen na herladen en afmelden. De deur, werkplek en
bekendmaking worden in drie thema's op 390/820/1440 pixels gemeten; daarnaast
worden RTL, 200% tekst, uitsluitend DS-stijlen en één Edge gecontroleerd.
De bestaande proeven bewaken onder meer de scheiding tussen inwoners en
medewerkers, eigen dossiers en menselijke besluitvorming.

Mobiele en desktopbeelden zijn visueel gecontroleerd. Bewijs:
`.review/loket-tests-final.log`, `.review/loket-beelden/`,
`.review/loket-build.log`, `.review/loket-ds-final.log` en
`.review/loket-check-verified.log`. Dit is lokale schermvalidatie, geen volledige
APPWERKT-, EAP- of Trust Anchor-productiekwalificatie. Niet samengevoegd of
live gepubliceerd.

Build, DS-controle en alle 78 repositoryregels slagen op de definitieve
bron. De object- en commerceregisters zijn opnieuw gegenereerd voor de
uitbreiding van het regieantwoord. De 912 verlopen APPWERKT-bewijzen blijven
buiten deze lokale schermkwalificatie.

## RTG Geld — alle zeventien standen op één centrale huid

RTG Geld gebruikt nu uitsluitend de DS-root, de bestaande centrale
Geld-component en de gedeelde wereldnavigatie. De twee eigen stijlblokken,
legacybladen en gegenereerde hulpklassen zijn vervangen. Overzicht, Betalen,
Vooruit, Meer en de dertien onderliggende standen blijven bereikbaar. Dit is
één HTML-scherm met zeventien toestanden: **243 gemigreerde schermen, 89 van
de oorspronkelijke 332 resterend**.

Edge biedt de vier hoofdingangen en, wanneer Vooruit is geladen, ‘Spaardoel
voorbereiden’. Die laatste opent alleen het bestaande formulier. De eigen
opslagknop blijft de enige bevestiging; de domeinroutes, financiële rechten
en idempotentiesleutel zijn ongewijzigd. De voorbereiding veroorzaakt geen
opslag, één bevestiging bewaart één doel en herladen leest hetzelfde doel.

De browserproef wacht per stand op afgeronde verzoeken en meet de geladen
inhoud op 390/820/1440 pixels. Overzicht en voorbereiding worden daarnaast
in Licht, Donker en Bordeaux gecontroleerd, evenals RTL, 200% tekst,
uitsluitend DS-stijlen en één Edge. De positieve spaardoelproef gebruikt het
bestaande historische ledenfixture in een tijdelijke database; dit bewijst
geen nieuwe betaalde inschrijving. Gast- en premiumweigeringen blijven
zichtbaar. De bestaande proeven bewaken ook omleidingen, lidmaatschap
opzeggen en dubbele spaardoelverzoeken.

**Twaalf gerichte tests slagen.** Bewijs: `.review/geld-tests-release.log`,
`.review/geld-beelden/`, `.review/geld-build-release.log` en
`.review/geld-ds-release.log`. Herhaalde runs tellen niet als extra tests.
Lokale schermvalidatie, geen financiële productiekwalificatie, volledige
APPWERKT-keuring of uitbreiding van EAP/Trust Anchor. Niet live gepubliceerd.

Ook de definitieve repositorycontrole slaagt: alle 78 huisregels groen
(`.review/geld-check-release.log`). De 912 verlopen APPWERKT-bewijzen blijven
buiten deze lokale schermkwalificatie.

## 29 december 2026 — technische regie en tweede bedrijfsscherm

`techniek.html` en `scherm.html` gebruiken nu de centrale component
`bedrijfsborden`, de drie DS-weergaven en één contextuele Edge. Hun lokale
stijlblokken en legacybladen zijn verwijderd; de ontwerpratel is met twee
schermen aangescherpt. De centrale meting telt **245 gemigreerde schermen,
87 van de oorspronkelijke 332 resterend**.

De vier technische standen (Statusbord, Betaalproviders, De Wacht en
Controlekamer) zijn via Edge bereikbaar. Status vernieuwen gebruikt alleen
de bestaande leesroute. De bestaande bevestigingen, eigenaarsrechten en
servercontroles blijven verantwoordelijk voor technische mutaties.

Het tweede scherm biedt de werkplekken die de ingelogde zaak daadwerkelijk
beschikbaar heeft, plus het volgen van het hoofdscherm. De restaurantproef
loopt door keuken, bar, uitserveren, kassa en reserveringen. Het hotel toont
zijn beschikbare kassa en reserveringen; de ontbrekende `rooms`-capability
wordt niet verzonnen of alsnog toegekend. De spiegelproef gebruikt een echt
BroadcastChannel. De niet-aangesloten klokplaceholder en de letterlijke
iconcode voor de zaaknaam zijn verwijderd.

De browserproeven controleren de toegangsdeuren, ingelogde schermen,
herladen na uitloggen, 390/820/1440 pixels, Licht/Donker/Bordeaux, RTL,
200% tekst, uitsluitend DS-stijlen en één Edge. Vergrote tabteksten breken
nu af in plaats van buiten het scherm te vallen; statusregels behouden
voldoende tekstbreedte. De bedrijfsgegevens komen uit tijdelijke lokale
fixtures, niet uit productie.

**26 gerichte tests slagen.** Bewijs: `test/bedrijfsborden-ds.e2e.js`, de bestaande registratie-deurproef
en drie technische testbestanden; `.review/borden-tests-final.log` en
`.review/borden-beelden/`. Deze lokale scherm- en domeincontroles zijn geen
productiekwalificatie van EAP, SecurityOS of Trust Anchor en vervangen de
912 verlopen APPWERKT-bewijzen niet. Geen merge of livepublicatie.

Build en centrale DS-controle slagen (`.review/borden-build-definitief.log`,
`.review/borden-ds-definitief.log`); alle 78 repositoryregels slagen in
`.review/borden-check-release.log`. Herhaalde proefruns zijn niet als extra
tests geteld.

## 29 december 2026 — RTG iD en toegangsregie

`rtgid.html` en `mijn-relaties.html` gebruiken de centrale component
`identiteitsregie`, de drie weergaven en één Edge. De lokale stijlblokken,
legacybladen en oude zichtbaarheidshulp zijn vervangen door centraal
begrensde stijlen. De ontwerpratel is met twee schermen aangescherpt:
**247 gemigreerde schermen, 85 van de oorspronkelijke 332 resterend**.

Edge kan de koppelcode-invoer openen en een machtiging voorbereiden zonder
iets toe te kennen. In de toegangsregie wisselt Edge tussen de groeperingen
van het geopende onderdeel en opent het de inzagegeschiedenis via het
bestaande deelmenu. De echte bronknoppen blijven verantwoordelijk voor
passkeys, machtigingen en intrekken. Historische inzage blijft gescheiden
van actuele toestemming.

Een bestaande fout in RTG iD is hersteld: weigeren meldde ook succes wanneer
de server een fout teruggaf. Nu is zowel HTTP 200 als een expliciet `ok: true`
vereist. Zonder dat bewijs blijft de koppeling zichtbaar en wordt geen
succes gemeld. Een verbindingsfout krijgt eveneens een onzekere uitkomst.
De browserproef controleert een afgewezen antwoord, een leeg HTTP-200-antwoord
en daarna een echte weigering met teruggelezen serverstatus.

**31 gerichte tests slagen.** `test/identiteitsregie-ds.e2e.js` controleert
390/820/1440 pixels, Licht/Donker/Bordeaux, RTL, 200% tekst, uitsluitend
DS-stijlen, één Edge en voorbereiding zonder mutatie. Bestaande browser-
en domeinproeven bewaken onder meer scheiding tussen leden, gevolgen vóór
intrekken en de daadwerkelijke RTG-iD-keten. De bestaande passkey-tekstproef
is bijgewerkt naar de al aanwezige uitleg over publieke sleutels en het
niet ontvangen van biometrische gegevens; de test wacht nu ook op afsluiten
van de server voordat tijdelijke gegevens worden verwijderd.

Bewijs: `.review/idregie-verified-tests.log`, de gerichte herhaling na de
navigatieafwerking `.review/idregie-navigation-final.log`, en
`.review/idregie-beelden/`. Herhaalde runs tellen niet als extra tests.
Deze lokale schermvalidatie is geen productie- of releasekwalificatie van
EAP of Trust Anchor; de verlopen APPWERKT-bewijzen blijven een afzonderlijke
grens. Geen merge of livepublicatie.

Build slaagt (`.review/idregie-build-release.log`), de centrale DS-controle
meldt geen schendingen en 247 schermen (`.review/idregie-ds-correct.log`),
en alle 78 repositoryregels slagen (`.review/idregie-check-final.log`).

## Home Kit en Veilig thuis — 29 december 2026

`home.html` en `foundation/veilig.html` zijn aangesloten op de centrale
DS-root en Edge. De oude stijlblokken, losse stijlbladen en de oude levende
achtergrond van Veilig thuis zijn verwijderd. De ontwerpratel is met twee
schermen aangescherpt: **249 gemigreerde schermen, 83 van de oorspronkelijke
332 resterend**. Beide schermen delen de component `thuisbediening`;
Foundation behoudt de bestaande sessiebalk en toegangsdeur.

Home Kit biedt via Edge de bestaande scènekeuze, merken en apparaten.
Voorbereiden verandert geen apparaatstand. Bewaren en starten blijven aparte
bronhandelingen; dit betreft geregistreerde demoapparaten en bewijst geen
fysieke aansturing. De apparaatbediening en domeinservers zijn behouden.

Edge opent in Veilig thuis de gezinsstatus, gezinsberichten of hulpvraag.
Deze voorbereidingen vragen geen locatie en versturen niets. De bestaande
route ontbrak in de veilige Foundation-catalogus en bleef daardoor achter
de serverdeur gesloten; hij is als gezinsruimte geregistreerd onder dezelfde
centrale toegangscontrole. Zonder geldige sessie blijft toegang geweigerd.
Een hulpvraag voegt alleen na een afzonderlijke keuze de locatie toe.

De voorzijde meldt delen pas na `ok: true` van de bron. Een mislukt overzicht
is geen leeg gezin of bewijs dat delen is gestopt. Een opgeslagen hulpvraag
wordt niet als gelezen voorgesteld. Het noodbericht is een controleerbaar
concept voor de Berichten-app, zonder claim over satelliettransport of
bezorging. De browserproef leest de opgeslagen hulpvraag met een ander
gezinsprofiel terug.

De gerichte reeks slaagt met **19 unieke tests**: twee nieuwe DS-browserproeven,
twee bestaande Home Kit-browserproeven, zeven Home Kit-domeinproeven en acht
Foundation-toegangsproeven (`.review/thuis-verified-tests.log`). Na het compacter
maken van de mobiele navigatie slagen beide DS-browserproeven opnieuw
(`.review/thuis-compact-tests.log`; geen twee extra unieke tests). De reeks
controleert telefoon, tablet, desktop, drie thema's, RTL, 200% tekstgrootte,
precies één Edge, voorbereiding zonder mutatie, heropenen, echte opslag,
afgeschermde toegang, geweigerde locatie en ongeldige of mislukte antwoorden.
Beelden staan in `.review/thuis-beelden/`.

Dit is lokale scherm- en domeinvalidatie. Fysieke apparaten, bezorging buiten
RTG en productie-/releasekwalificatie van EAP, Edge en Trust Anchor vallen
niet onder deze bewijslast.

Build (`.review/thuis-build-release.log`), de DS-controle met 249 schermen
(`.review/thuis-ds-release.log`) en alle 78 repositoryregels
(`.review/thuis-check-final.log`) slagen. De bestaande melding over 912
vervallen APPWERKT-bewijzen blijft zichtbaar en wordt niet als releasebewijs
gepresenteerd.

## Festival — negen werkbladen, 29 december 2026

Festival gebruikt nu de centrale DS-root voor Dienst, Poort, Beeld, Terrein,
Podium, Vooruit, Gereed, Kassa en Inrichten. De losse schil en stijlblokken
zijn verwijderd. Dit zijn negen standen binnen **één HTML-scherm**: de teller
wordt **250 gemigreerde schermen, 82 van de oorspronkelijke 332 resterend**.
De navigatie gebruikt rustige kleuraccenten en een dunne actieve markering;
op mobiel scrolt alleen de navigatierij horizontaal. Edge blijft de centrale
systeemlaag met zijn eigen vormgeving.

Alle negen werkbladen zijn via Edge bereikbaar. De actuele werkbladen bieden
ook pascontrole, verkoop, norm en plek voorbereiden. Die ingangen verplaatsen
uitsluitend de focus naar de bestaande bediening; ze scannen, reserveren,
betalen of wijzigen niets. De bestaande serverrechten blijven bepalend.
Een werkelijk opgeslagen waterpunt wordt na heropenen uit de bron teruggelezen.

De eerste dienst wordt nu geladen zodra de festivalcontext beschikbaar is.
Een mislukt festivaloverzicht wordt niet als een leeg festival gepresenteerd;
een ongeldig dienstantwoord wordt niet als afwezigheid van een rooster gezien.
De actieve navigatiekeuze heeft ook een programmatisch leesbare status.

De gerichte reeks slaagt met **32 unieke tests**: de nieuwe browserproef en
31 bestaande HTTP-domeintests (`.review/festival-tests.log`). De browserproef
is na de laatste navigatieverfijning en controle op een ongeldig dienstantwoord
opnieuw geslaagd (`.review/festival-browser-final.log`; geen extra unieke test).
Ze controleert alle negen standen op telefoon, tablet en desktop, drie modi,
RTL, 200% tekstgrootte, één Edge en uitsluitend centrale vormgeving. Ook
voorbereiding zonder mutatie, bronopslag, heropenen, een ontbrekende sessie en
uitval zijn gecontroleerd. Beelden: `.review/festival-beelden/`.

Dit is lokale scherm- en domeinvalidatie, geen onafhankelijke productie- of
releasekwalificatie. EAP, Trust Anchor en de verlopen APPWERKT-bewijzen blijven
onder hun afzonderlijke kwalificatiegrenzen vallen. Geen merge of livepublicatie.

De uiteindelijke browserproef na build slaagt (`.review/festival-browser-release.log`). Build (`.review/festival-build-release.log`), DS-controle met 250 schermen (`.review/festival-ds-final.log`) en alle 78 repositoryregels (`.review/festival-check-final.log`) slagen. Een eerdere herhaling is door ENOSPC onderbroken en telt niet als bewijs. Voor het vastleggen zijn 509 oude, niet geopende routekaart-testmappen opgeruimd (380 MiB). De melding over 912 verlopen APPWERKT-bewijzen blijft open.


## Gemeente en Rechtbank — acht werkbladen, 29 december 2026

Gemeente (Melden, Burgerzaken, Vergunningen, Afval & meer) en Rechtbank
(Zittingsrol, Zaken, Beroepen, Signalen) gebruiken de centrale DS-root. Hun
losse stijlblokken en legacybladen zijn verwijderd. De stand is **252
HTML-schermen gemigreerd, 80 van de oorspronkelijke 332 resterend**; acht
werkbladen zijn hier twee HTML-schermen, geen acht extra migraties.

De gedeelde werkruimte heeft dunne selectielijnen, terughoudende knoppen,
wereldkleuren en logische richtingseigenschappen. Werkoverzicht en griffie-hulp
zijn uitklapbaar zodat de taak op mobiel vooraan staat. De bestaande centrale
Rahul-ingang blijft eigenaar van zijn ondersteuning. Edge navigeert naar alle
acht werkbladen en biedt passende voorbereiding voor melding, afspraak,
vergunning, afvalkalender, rolcontrole en zaak. Voorbereiding verplaatst alleen
de focus; de bestaande formulieren en serverrechten blijven eigenaar van
indienen en besluiten. Een uitspraak blijft een menselijke handeling.

Een gemeentemelding wordt pas als ontvangen getoond wanneer het antwoord de
melding met kenmerk bevestigt. Bij een ongeldig antwoord blijft de invoer staan
met een onzekere uitkomst; er is geen automatische herhaling. Een onleesbaar
meldingenoverzicht wordt niet als een lege lijst gepresenteerd of als oude
export aangeboden. Dit is een gerichte verbetering van deze meldingsketen,
geen kwalificatie van alle gemeentelijke mutaties.

De gerichte reeks slaagt met **25 unieke tests**: één nieuwe DS-browserproef,
twee bestaande browserproeven voor modelvrije rolcontrole en 22 HTTP-tests
voor Gemeente, Rechtbank en de bestaande PDA-keten
(`.review/burgerrecht-tests-final.log`). De browserproef controleert alle acht
standen, de uitgeklapte overzichts- en hulpruimte en beide toegangsschermen op
telefoon, tablet en desktop, drie modi, RTL en één centrale Edge. De acht
werkbladen zijn ook op 200% tekstgrootte gecontroleerd. Voorbereiding zonder
mutatie, daadwerkelijke meldingopslag, teruglezen na heropenen, onzekere
ontvangst, onbekende lijststatus en afmelden zijn inbegrepen. De bestaande
rolproeven bewaken onder meer late antwoorden na datumwisseling en afmelden.
Beelden: `.review/burgerrecht-beelden/`.

De drie browserproeven slagen opnieuw na build
(`.review/burgerrecht-browser-final.log`); dit zijn geen extra unieke tests.
Dit is lokale scherm- en domeinvalidatie. Productiekwalificatie van EAP,
Trust Anchor en het gehele platform wordt hiermee niet geclaimd. Geen merge
of livepublicatie.

Build (`.review/burgerrecht-build-final.log`), DS-controle met 252 schermen
(`.review/burgerrecht-ds-final.log`) en alle 78 repositoryregels
(`.review/burgerrecht-check-final.log`) slagen. De eerdere controle wees twee
oude hulpklasse-afhankelijkheden aan; die zijn vervangen door DS-klassen.
De bestaande melding over 912 verlopen APPWERKT-bewijzen blijft open.


## Overheids-PDA en Belastingkantoor — 29 december 2026

De vier PDA-rollen (Receptie, Security, Schoonmaak, Bode) en vijf kantoorbladen
(Signalen, Aanslagen, Btw-beeld, Aansluiting, Naheffingen) gebruiken het centrale
designsysteem en de gedeelde burgerrecht-werkruimte. Twee HTML-schermen zijn
omgezet: **254 gemigreerd, 78 van de oorspronkelijke 332 resterend**. Eigen
stijlblokken, losse stijlbladen en inline wisselknopstijl zijn verwijderd.

De PDA gebruikt ingetogen rolaccenten en leesbare namen in plaats van losse
emoji's of een glyfnaam in de titel. Het Belastingkantoor toont de werkbladen
vóór de ondersteunende overzichten; zijn vijf tabbladen scrollen onafhankelijk
op mobiel. Een via Edge gekozen tab komt zichtbaar in de navigatierij.
Edge opent de bestaande rollen/bladen en bereidt bezoek, incident, extra werk,
zittingsrol, aanslagselectie, aansluiting of naheffing voor. Voorbereiding
registreert geen bezoek, incident, ronde, gereedmelding, naheffing of uitgifte.
De bestaande serverrechten, fiscale classificatie en menselijke besluiten
blijven ongewijzigd.

PDA-antwoorden zijn aan de actuele schermgeneratie gebonden. Een laat
werkantwoord na rolwisseling of afmelden overschrijft de nieuwe vraag niet.
Ook lijstlezingen mogen niet terugschrijven in een verlaten rol. Afmelden wist
de tijdelijke uitvoermodellen. Een onleesbare lijst toont een onbekende actuele
stand en biedt geen oude export als actuele bron aan.

**25 unieke gerichte tests slagen** (`.review/overheidswerk-tests-final.log`):
één DS-browserproef, twee bestaande modelvrije belastingbrowserproeven en
22 bestaande HTTP-tests voor Belastingkantoor, Rechtbank en de PDA-keten.
De drie browserproeven slagen opnieuw na de laatste build en visuele
verfijning (`.review/overheidswerk-browser-final.log`); dit zijn geen extra
unieke tests. De nieuwe proef controleert alle negen werkstanden op
390/820/1440 px, drie modi, RTL, 200% tekstgrootte en precies één Edge. Ook de
vier locaties, de locatiegebonden beschikbaarheid van de bode, beide
inlogschermen, voorbereiding zonder mutatie, echte bezoekersopslag,
teruglezen na heropenen, een onleesbare bezoekerslijst en late antwoorden na
rolwisseling en afmelden zijn inbegrepen. Beelden staan in
`.review/overheidswerk-beelden/`.

Dit is lokale scherm- en domeinvalidatie. Deze wijzigingen kwalificeren niet
alle fiscale handelingen, uitvoeringsroutes, EAP, Edge of Trust Anchor voor
productie. De bestaande releasepoorten blijven gelden; geen merge of
livepublicatie.

Build, DS-controle (254 gemigreerde schermen) en alle 78 repositoryregels slagen. De controle meldt nog 912 verlopen APPWERKT-bewijzen; deze lokale validatie vervangt geen releasekwalificatie.


### MijnOverheid en RTG Service — 29 december 2026

`overheid.html` en `service.html` laden uitsluitend de centrale DS-root. Hun
vier lokale stijlblokken en losse erfenisbladen zijn verwijderd. De eigen
componenten `overheid.css` en `service.css` delen het rustige werkritme van
`burgerrecht.css`: dunne scheidingen, terughoudende knoppen, subtiele
rolaccenten en leesbare formulieren in licht, donker en bordeaux. Lange
zaaknummers blijven in het dossier; de paginatitel is nu Zaakdossier.

De acht rijksloketten (Berichtenbox, Belasting, RDW, Onderneming, Sociaal,
Provincie, Waterschap en Stemmen) hebben contextuele Edge-navigatie en een
voorbereidingsactie. RTG Service voegt zes werkbladen toe (Wachtrij, Patronen,
Foutsignalen, Kwaliteit, Ingangen en Bellen) plus het zaakdossier. Edge zet bij
Antwoord voorbereiden alleen de focus op het bestaande antwoordveld.
Verzenden, besluiten, betalen en stemmen blijven bij hun oorspronkelijke
handlers en serverbevoegdheden. Tabellen scrollen binnen hun eigen gebied;
een zaak openen kan ook via een echte toetsenbordbedienbare knop.

De browserproef vond een ontbrekende idempotentiesleutel bij het aanvragen
van een RTG iD-koppelcode. Deze aanvraag gebruikt nu het bestaande servercontract,
blokkeert gelijktijdige starts en herhaalt geen uitgifte automatisch. Oude
statusantwoorden kunnen een nieuw koppelproces niet overschrijven. Een
onleesbare bevestiging wordt niet als geslaagde inlog getoond. Ontbrekend
stemrecht geeft geen stemknoppen. Lijstlezingen zijn per bron geordend en
onleesbare lijsten worden niet als leeg voorgesteld. Een watermelding zonder
controleerbaar ontvangstbewijs behoudt de invoer en meldt de onzekerheid.

Lokale validatie: 50 unieke tests geslaagd in `overheid-ds.e2e.js`,
`service-ds.e2e.js`, `overheid.test.js`, `rtgid-credential.test.js`,
`service.test.js`, `servicecockpit.e2e.js` en `overheidschermen.e2e.js`.
De twee nieuwe browserproeven bestrijken vijftien werkstanden, beide
inlogingangen en de koppelcode, 390/820/1440 px, drie modi, RTL en 200%
tekstgrootte voor de werkstanden. Ze controleren precies één Edge, de actieve
stijlen, voorbereiding zonder mutatie, echte watermelding en teruglezen,
onzekere ontvangst, onbekende lijsten en ontbrekend stemrecht. De bestaande
serviceproeven bewaken onder meer de zetel op naam, dossierisolatie en
bevestiging vóór toegang. Bewijslog: `.review/loketten-tests.log`; beelden:
`.review/loketten-beelden/`.

Dit kwalificeert de aangesloten presentatielaag en genoemde lokale ketens,
niet alle fiscale handelingen, daadwerkelijke telefoongesprekken, EAP,
Trust Anchor of het volledige platform voor productie. Geen merge of uitrol.

De twee nieuwe browserproeven slagen opnieuw na build. Build, DS-controle (256 gemigreerde schermen) en alle 78 repositoryregels slagen. De bestaande melding over 912 verlopen APPWERKT-bewijzen blijft open. Deze lokale validatie is geen releasekwalificatie.

## Boardroom en Kostprijs — 29 december 2026

`boardroom.html` en `kosten.html` laden uitsluitend fonts en de centrale
DS-root. De drie bestuursbladen (Boardroom, Leden en Besluiten), de persoonlijke
ledenweergave en het kostenbord delen dunne scheidingen, rustige formulieren,
subtiele RTG-accenten en één Edge. De bestaande eigenaarszetel blijft zijn
centrale component gebruiken. Tabbladen zijn met pijltjestoetsen, Home en End
bedienbaar; tabpanelen zijn aan hun labels gekoppeld. Brede kostentabellen en
het ledenregister scrollen in een eigen, benoemd toetsenbordbereikbaar gebied.

Edge biedt de zichtbare bestuursbladen, Leden filteren en Besluit voorbereiden.
Op Kostprijs brengt het de gebruiker naar Tarief, Nota, Factuur of Relatie
voorbereiden. Dit verplaatst uitsluitend de focus naar de bestaande invoer.
Bedragen, economische grenzen, bronvermeldingen, bevoegdheden en passkey-
bevestiging blijven bij de oorspronkelijke domeincontrollers en server.
Gasten en gewone leden krijgen geen bestuurlijke werkbladen of kostenlink.

Bij een maandwissel verdwijnt het oude kostenformulier direct. Een vertraagd
antwoord uit een eerdere laadgeneratie kan de nieuwe maand niet meer
overschrijven, ook niet via de foutafhandeling. Dit voorkomt dat de zichtbare
maand en de gegevens waarop iemand handelt uiteenlopen.

Lokale validatie: 46 unieke tests geslaagd — twee nieuwe browserproeven in
`bestuurswerk-ds.e2e.js`, drie bestaande browserproeven in `kosten.e2e.js` en
`boardroombesluiten.e2e.js`, plus 41 regressietests in `kosten.test.js`,
`kostenperiode.test.js`, `kostenvooruitblik.test.js`, `boardroom.test.js` en
`boardroom-poort.test.js`. De nieuwe proeven toetsen 390/820/1440 px, drie modi,
RTL, 200% tekst voor de werkbladen en ledenweergave, de eigenaarspoort,
voorbereiden zonder mutatie, echte tariefopslag en teruglezen, een daadwerkelijk
vastgelegd besluit en vertraagde maandantwoorden. De bestaande besluitproef
controleert tevens intrekking met reden en de passkeyceremonie voor de
cadeaubon. Bewijs: `.review/bestuur-browser-final.log` en
`.review/bestuur-regressie.log`; schermafbeeldingen:
`.review/bestuur-beelden/boardroom-*.png` en `kosten-*.png`.

Deze migratie kwalificeert de genoemde presentatie en lokale ketens. Zij
bewijst geen nieuwe financiële bevoegdheid, EAP-kwalificatie, Trust Anchor-
productiekwalificatie of volledige toetsing van alle bestuursmutaties.

De nieuwe browserproeven slagen opnieuw na de definitieve build, inclusief
Engelse Edge-labels en vertaalde veldnamen. De bestaande vertaallaag draagt
ook de nieuwe teksten; de taalnorm is niet verruimd. DS-controle meet 258
volledig aangesloten HTML-schermen; 74 van de oorspronkelijke 332 resteren.

Build, DS-controle en alle 78 repositoryregels slagen. De bestaande melding
over 912 verlopen APPWERKT-bewijzen blijft open. Geen merge of uitrol;
productiekwalificatie blijft afzonderlijk vereist.

## Magnaat Partnerstudio en Controleregister — 29 december 2026

`magnaat-partnerstudio.html` en `magnaat-kantoor.html` gebruiken één DS-root en
één Edge. De lokale stijlblokken en Heritage-injectoren zijn verwijderd. De
nieuwe gedeelde component `magnaatwerk.css` gebruikt semantische tokens,
logische richtingen, dunne scheidingen en afzonderlijke kleuraccenten voor de
vier Partnerstudio-standen. Overzicht, Bedrijfsmodel, Partnernetwerk en
Beoordeling blijven dezelfde broncontrollers gebruiken. De actieve stand is
ook via `aria-current` herkenbaar. Mobiel schuift de navigatie horizontaal;
formulieren worden één kolom, het controleregister en de speelrondetabel
houden hun eigen overloop. De zelfgemaakte letterzegels zijn verwijderd.

Edge opent de vier werkstanden en brengt de focus naar het profiel, de
partnerverbinding of de reviewnotitie. In het Controleregister opent Edge de
codecontrole, partnerbeoordelingen, speelronde en productkansen en bereidt het
een zoekopdracht voor. Geen van deze Edge-acties importeert, verstuurt,
publiceert of wijzigt een bevoegdheid. De partnerbron bewaakt versies en
instemming; de kantoorbron bewaakt de onafhankelijke voorcontrole en
publicatie. Een vertraagd oud zoekantwoord kan de actuele resultaten niet
meer overschrijven.

Lokale validatie: 50 unieke tests geslaagd. Twee nieuwe browserproeven in
`magnaatwerk-ds.e2e.js` toetsen de schermstanden op 390/820/1440 px, de drie
kleurmodi, RTL, 200% tekst, uitsluitend DS-stijlen, één Edge, voorbereiding
zonder mutatie, veilige import zonder prijzen, de partner/kantoorgrens, een
concept zonder publicatieknop en vertraagde zoekantwoorden. Twee bestaande
browserproeven in `magnaat-partnerstudio.e2e.js` en `magnaatspeelronde.e2e.js`
blijven groen; die laatste vult het echte serverantwoord aan om ook de
speelrondetabel en tekstescaping te controleren. Daarnaast slagen 46 tests in
`magnaat-partnerstudio.test.js`, `magnaat-partnerstudio-routes.test.js`,
`magnaatwereld.test.js`, `magnaatwereld-routes.test.js` en
`magnaatspeelronde.test.js`.

Bewijs: `.review/magnaat-browser-final.log`, `.review/magnaat-regressie.log`
en de mobiele en desktopbeelden in `.review/magnaat-beelden/`. Deze
presentatiemigratie is geen volledige toets van alle kantoorhandelingen,
geen productiepublicatie van partnertrainingen en geen nieuwe EAP- of
Trust Anchor-kwalificatie. Er blijven 72 van de oorspronkelijke 332
HTML-schermen over; de DS-controle meet 260 aangesloten schermen.

Build, DS-controle en alle 78 repositoryregels slagen. De twee nieuwe
browserproeven slagen ook na de definitieve build. Tijdens een eerdere
herhaling verschenen lokale SQLite-I/O-waarschuwingen bij zeer weinig vrije
schijfruimte. Na het opruimen van afgesloten tijdelijke routekaartproeven
slaagde de hercontrole zonder deze waarschuwingen
(`.review/magnaat-na-opruimen.log`); dit is geen diagnose van alle mogelijke
opslagstoringen. De bestaande melding over 912 verlopen APPWERKT-bewijzen
blijft open. Geen merge of uitrol; productiekwalificatie blijft vereist.

## Foundation Campus, gezinsbeheer en kantoor — 29 december 2026

`foundation/campus.html`, `foundation/beheer.html` en
`foundation/kantoor.html` gebruiken het centrale Design System en één Edge.
De component `foundation-organisatie.css` vervangt hun lokale presentatie,
Heritage-injectoren en losse hulpklassen. De bestaande sectiekeuze blijft
bij de deelmenu-owner. Mobiel worden de secties rustige, horizontale tabs;
de Campusnavigatie wordt een compacte strook. Formulieren, kamerkaarten en
profielvensters gebruiken dezelfde typografie, semantische kleuren en
focusmarkering in licht, donker en bordeaux.

Edge bereidt een kindprofiel, uitnodiging, bericht, zoekopdracht of kamertaak
voor. Opslaan en versturen blijven afzonderlijke bronhandelingen. De
server blijft eigenaar van gezinsrechten, kantoorbevoegdheden en de
leeftijdsgebonden Campuscatalogus. Kantoorruimten zijn nu echte knoppen,
ook via het toetsenbord bereikbaar. Een Campusruimte maakt de achterliggende
Campus inert, benoemt het kader en herstelt de focus bij terugkeer. De
niet-onderbouwde voortgang van twee uit vier stappen is verwijderd.
Profielkleuren zijn subtiele DS-accenten; de opgeslagen kleurwaarden blijven
ongewijzigd. De kleurkeuze heeft een toegankelijke selectiestatus. Lege
avataropties worden niet als lege knoppen getoond.

De nieuwe browserproeven in `foundation-organisatie-ds.e2e.js` controleren
390/820/1440 px, drie kleurmodi, RTL, 200% tekst, uitsluitend DS-stijlen,
één Edge, voorbereiding zonder mutatie, profiel- en taakopslag met teruglezing,
zichtbare profielkleuren en terugkeer vanuit een Campusruimte. Bestaande
Campus-, kosten- en kantoordeurproeven blijven onderdeel van de controle.
De domeinregressies omvatten `rtfkantoor.test.js`,
`rtfleerlingtoegang.test.js`, `gezinsgezag.test.js` en `gezinspin.test.js`.

Deze presentatiebatch kwalificeert niet alle financiële kantoorhandelingen,
alle gezinsmutaties of de inhoud van iedere ingebedde leerapp. Er verandert
niets aan de productiekwalificatie van EAP of Trust Anchor. De resterende
platformmigratie omvat 69 van de oorspronkelijke 332 HTML-schermen; de
DS-controle telt 263 aangesloten schermen. Geen merge of uitrol.

Lokale uitkomst: 27 unieke tests geslaagd (18 domeinproeven en 9
browserproeven). De laatste build is opnieuw met de acht Campus-,
gezinsbeheer- en kantoorschermproeven gecontroleerd. De afzonderlijke
kantoordeurproef slaagt ook. Bewijs staat in
`.review/foundation-organisatie-browser-final.log`,
`.review/foundation-organisatie-regressie.log`,
`.review/foundation-organisatie-deur.log` en de beelden in
`.review/foundation-organisatie-beelden/`. De DS-controle is groen.
Alle 78 repositoryregels slagen na het verwijderen van achtergebleven
legacy-hulpklassen (`.review/foundation-organisatie-check-final.log`). De
bestaande melding over 912 verlopen APPWERKT-bewijzen blijft open.

### Koopje en Foundation Werk — 29 december 2026

`markt.html` en `werk.html` gebruiken het centrale DS, met gedeelde
`foundation-kansen`-presentatie. De batch omvat aanbod, advertentieconcept,
eigen spullen, detail en gesprekken, plus vacaturelijst, bewaarde kansen,
Deck, detail, vergelijking en sollicitatietrajecten. Alle standen houden hun
bestaande domeinowner. De Edge zoekt, navigeert en bereidt voor; plaatsen,
berichten sturen, interesse tonen en solliciteren blijven expliciete bronacties.
De sollicitatieknop benoemt nu dat cv en contactgegevens worden verstuurd.
Secundaire knoppen gebruiken dunne lijnen en subtiele kleuraccenten. Een
advertentie zonder foto krijgt geen leeg fotovlak of verzonnen beeld.

Vergelijking en werkgeversgesprek gebruiken native dialogen met modale
focus, Escape en focusherstel. Deck-sneltoetsen werken alleen op de actieve
kaart en nooit achter een dialoog. De mobiele vacaturedetailstand brengt de
focus naar de inhoud en bij terugkeer naar de geselecteerde vacature.

Een bestaande profielafwijking kwam in de browserproef aan het licht:
Koopje las `beschermd`, terwijl de openbare profielvorm die eigenschap niet
meeleverde. `pubProfiel` levert nu de bestaande centrale `isBeschermd`-
uitkomst mee. Koopje leest het actuele profiel voordat het zijn schermen
activeert; bij een onbereikbaar profiel verschijnt geen handelsformulier.
De server blijft alle handels- en leeftijdsrechten zelfstandig afdwingen.
Een werkgeversgesprek verschijnt pas na een echte uitnodiging door de
werkgever, niet automatisch na het indienen van een sollicitatie.

De zes nieuwe browserproeven controleren echte opslag en teruglezing,
expliciet akkoord, voorbereiding zonder mutaties, kinderprofielen,
onbereikbare profielcontrole, 390/820/1440 px, drie kleurmodi, RTL,
200% tekst, uitsluitend DS-stijlen en één Edge. De drie bestaande
loopbaanproeven blijven groen. Twintig domeinregressies dekken de
Foundation-markt, opslagherstel, werkgevergegevens en gezinseigenaarschap.
Bewijs: `.review/foundation-kansen-browser-final.log`,
`.review/foundation-kansen-domein.log` en
`.review/foundation-kansen-beelden/`.

Deze batch kwalificeert geen echte betaling, externe werving, productieschaal,
EAP of Trust Anchor. De DS-controle telt 265 van 332 HTML-schermen;
67 schermen blijven over. Geen merge of uitrol.

Definitieve lokale controle: 29 unieke tests geslaagd (20 domeinproeven en
9 browserproeven). Alle 78 repositoryregels slagen in
`.review/foundation-kansen-check-final.log`; de bestaande melding over 912
verlopen APPWERKT-bewijzen blijft open. De DS-controle is groen in
`.review/foundation-kansen-ds-final.log`. Dit is lokaal bewijs, geen
onafhankelijke productiekwalificatie.

### Foundation uitvoering en governance — 29 december 2026

`os.html` en `os-bestuur.html` gebruiken één DS-root en de gedeelde
`foundation-uitvoering`-presentatie. De batch omvat vijftien stadsdelen
(impact, projecten, partners, vrijwilligers, geld, hulpvragen, integriteit,
gemeente, ondernemers, subsidies, voorraad, activiteiten, communicatie,
netwerk en bestuur) en zes governance-onderdelen (vergaderingen, beleid,
jaarverslag, risico's, grote giften en meldcode). Bestaande domeincontrollers,
wereldnavigatie en bedieningslagen blijven eigenaar van hun gedrag.

Edge opent onderdelen en bereidt een stadsafdeling, project, vergadering of
beleidsregel voor door het juiste invoerveld te focussen. Hij neemt geen
besluit en schrijft daarbij niets weg. Stadskeuze is een native knop;
terugkeer herstelt de focus. Het actieve onderdeel heeft `aria-current` en
meldingen hebben een statusrol. Een mislukte governance-ophaling verwijdert
het vorige formulier, zodat onder het nieuwe onderdeel geen oude
besluitknoppen achterblijven. Formulieren en secundaire keuzes hebben
transparante vlakken, dunne lijnen en subtiele merkaccenten.

Vijf nieuwe browserproeven controleren alle 21 onderdelen, Edge,
toetsenbordbediening, echte project- en beleidsopslag met heropenen,
ontbrekende sessie en onbereikbare registratie. Ze controleren tevens
390/820/1440 px, drie kleurmodi, RTL, 200% tekst, uitsluitend DS-stijlen en
één Edge. Vijf bestaande browserregressies dekken quorum,
belangenverstrengeling, stadsbevoegdheden, gemeenteprivacy, veldtoewijzing
en gifteigenaarschap. Daarnaast slagen 24 domeincontroles voor governance,
bestuur en routes. Bewijs: `.review/foundation-uitvoering-browser-final.log`,
`.review/foundation-uitvoering-domain.log` en
`.review/foundation-uitvoering-beelden/`.

Dit is lokaal migratiebewijs voor deze werkruimtes, geen productiekwalificatie
van EAP, Trust Anchor of het gehele platform. De DS-migratie komt hiermee op
267 van 332 HTML-schermen; 65 blijven over. Geen merge of uitrol.

Definitieve lokale controle: 34 unieke tests geslaagd (24 domein, 10 browser).
De vijf nieuwe browserproeven slagen ook na de laatste afwerking van de
wereldnavigatie (`.review/foundation-uitvoering-browser-afwerking.log`).
Build, DS-controle en alle 78 repositoryregels slagen; zie
`.review/foundation-uitvoering-ds-final.log` en
`.review/foundation-uitvoering-check-final.log`. De bestaande melding over
912 verlopen APPWERKT-bewijzen blijft open.

### Speeltuin, Speelhal en Arena — 29 december 2026

De drie spelwerelden sluiten aan op de DS-root en `foundation-spelwereld`.
De zes Speeltuin-spellen en zeven Speelhal-spellen delen een rustige
spelkeuze met dunne kleuraccenten. De bestaande tekeningen, kleuren die
onderdeel zijn van de spelopdracht en spelregels blijven bij de spellen.
Het canvas laat ruimte onderaan vrij voor Edge; terugkeer herstelt de focus
op het gekozen spel. De toverkwast houdt een afzonderlijke knop voor een
nieuw vel. De decoratieve, permanent geanimeerde Arena-achtergrond vervalt.

Edge opent lokale spellen, bereidt duels voor en biedt de bestaande
stopbediening. Voorbereiden verstuurt geen uitnodiging. Arena-tegenstanders
zijn native knoppen met selectiestatus; de server bepaalt wie in de kring
hoort. Uitnodigen en aannemen blijven expliciete bronacties. Uitgestelde
Arena-callbacks worden bij een schermwissel ingetrokken, zodat stoppen niet
later alsnog een oud uitslagscherm opent.

Zeven nieuwe browserproeven controleren alle dertien canvas-spelvormen,
een volledige solo-sprint, drie duelvoorbereidingen zonder verzending,
reactietimers na stoppen en de gezinsdeur. Met twee echte testgezinnen in
een bevestigde klas worden flits-, reactie- en geheugenduels voorbereid,
uitgenodigd, aangenomen en beëindigd; de uitslag wordt bij de domeinserver
teruggelezen. Codenamen blijven de zichtbare identiteit. De proeven meten
de spelkeuze en Arena-standen op 390/820/1440 px, drie kleurmodi, RTL en
200% tekst. De canvas-bediening is op 390 px gecontroleerd, inclusief
ruimte voor Edge en het wissen van een tekening; dit is geen bewijs van
volledige toetsenbordtoegang tot ieder canvas-spel.

Drie bestaande browserregressies dekken Memorie, Tellen en Kleuren.
Achttien domeinproeven dekken Arena en de appstore-spelaansluiting.
Bewijs: `.review/foundation-spelwereld-browser-final.log`,
`.review/foundation-spelwereld-domain.log` en
`.review/foundation-spelwereld-beelden/`.

De migratie komt op 270 van 332 HTML-schermen; 62 blijven over. Dit is
lokaal bewijs voor deze spelwerelden, geen platformbrede productie- of
EAP/Trust Anchor-kwalificatie. Geen merge of uitrol.

Definitieve lokale controle: 28 unieke tests geslaagd (18 domein, 10 browser).
De tien browserproeven slagen opnieuw na de afwerking van de navigatie en
geheugenvakken (`.review/foundation-spelwereld-browser-afwerking.log`).
Build, DS-controle en alle 78 repositoryregels slagen op de laatste code;
zie `.review/foundation-spelwereld-ds-final.log` en
`.review/foundation-spelwereld-check-afwerking.log`. De bestaande melding
over 912 verlopen APPWERKT-bewijzen blijft open.

### Contacten en Sociëteit — 29 december 2026

Contacten en Sociëteit gebruiken de centrale DS-root. Contacten behoudt de
bestaande delen Verhalen, Toevoegen en Mijn vrienden, met rustige regels,
leesbare velden en kleuraccenten uit de RTG-tokens. Gesprek, snap, verhaal,
fotostudio en oproepvensters zijn native dialogen. Sluiten blijft bij de
bestaande domeinbediening; Escape hangt een lopend gesprek niet op.
Verhalen en tegenspelers zijn met het toetsenbord bedienbare knoppen.

Edge bereidt een contactzoekopdracht of een quiz-, schat- of rangschikduel
voor. Uitnodigen, aannemen, publiceren, bellen en verzenden blijven expliciete
bronhandelingen. Beschermde kinderprofielen krijgen geen zoekactie of eigen
contactpin. De decoratieve Sociëteit-animatie vervalt. Uitgestelde lokale
callbacks worden bij schermwissels ingetrokken. Een contactwissel wist de
oude gespreksweergave; een laadfout toont een melding, geen gesprek van een
ander contact. Een vertraagd antwoord voor een ander contact wordt genegeerd.

Zes nieuwe browserproeven controleren beschermde toegang, zoeken via Edge
zonder verzending, expliciet verbinden, berichten versturen en na herladen
teruglezen, zoek- en gespreksuitval, dialoogfocus, fotobewerking zonder
publicatie, drie duelvoorbereidingen en drie echte serverduels. Deelnemers
worden via codenamen uitgenodigd, nemen bewust aan en lezen een serveruitslag.
Alle hoofdstanden worden op 390/820/1440 px, drie modi, RTL en 200% tekst
gecontroleerd; gesprekken op drie breedtes en modi, de studio op drie breedtes en in alle drie kleurmodi.
Dit is geen kwalificatie van camera-/microfoonhardware, externe belverbindingen
of volledige toegankelijkheid van tekenen op canvas.

De migratie komt op **272 van 332 HTML-schermen**; 60 blijven over. De bestaande
gezins-, club- en spelregressies blijven onderdeel van de controle. Deze ronde
wijzigt geen EAP- of Trust Anchor-garantie en levert geen productiekwalificatie.

Lokale validatie: **37 unieke controles geslaagd** — 18 browser-/schermproeven,
zes domeinproeven en dertien presentatiecontracten. De volledige groep van
24 functionele/regressiecontroles staat in
`.review/foundation-kring-gecontroleerd.log`; de acht geraakte schermproeven
slagen opnieuw na de studio-afwerking (`.review/foundation-kring-studio.log`).
De dertien presentatiecontracten staan in
`.review/foundation-kring-presentatie.log`. Schermbeelden staan in
`.review/foundation-kring-beelden/`. Build, DS-controle en alle 78
repositoryregels slagen; zie `.review/foundation-kring-build-studio.log`,
`.review/foundation-kring-ds-afgerond.log` en
`.review/foundation-kring-check-gecontroleerd.log`. De bestaande melding over
verouderde APPWERKT-bewijzen blijft een releasepunt; dit lokale bewijs sluit
de platformbrede productiepoort niet. Geen merge of uitrol.

### Foundation School — gezin, leerling, leraar en directie (29 december 2026)

`public/apps/foundation/school.html` gebruikt nu uitsluitend fonts en de centrale
DS-root. De bron behoudt de bestaande gezinssessie, tijdelijke schoolsessies,
serverrechten en gescheiden gezins-/oudergesprekken. De nieuwe component
`foundation-school.css` sluit aan op de bestaande leercomponent `school.css`.
De acht bijbehorende modules (dagplan, extra schooldiensten, ouderportaal,
toetsen, verlof, oefenen, hulplijn en taal) gebruiken dezelfde componentvormen;
vaste template-stijlattributen en oude hulpopmaak zijn daar verwijderd.

De leerling, ouder, leraar, klas, directie en fouttoestand delen licht/donker/
bordeaux, subtiele kleuraccenten en een compacte mobiele kop. Profiel en
schoolnavigatie blijven bereikbaar via inklapbare bediening. Het professionele
introductieblok verdwijnt zodra de bevoegde werkruimte geopend is. Knoppen die
voorheen leeg waren hebben een zichtbare betekenis; formulierinvoer en teruggaan
zijn ook met het toetsenbord bruikbaar.

Edge bereidt klasaansluiting, schooltoegang, een nieuwe klas, huiswerk en een
bericht voor. Deze acties richten de bestaande invoer of openen de bestaande
werkruimte; aansluiten, klas aanmaken, huiswerk opgeven en berichten versturen
blijven expliciete bronhandelingen. Berichten gebruiken een native dialoog met
focusbegrenzing en Escape. Een mislukt leesverzoek toont geen oude gesprekstekst.
Een verloren antwoord na daadwerkelijke berichtopslag geeft een onzekere uitkomst,
behoudt de invoer en herhaalt niets automatisch; na sluiten en opnieuw openen
wordt het opgeslagen bericht één keer teruggelezen. Dit is geen algemene
servergarantie tegen handmatig dubbel versturen.

Validatie: 43 unieke gerichte controles geslaagd, zonder skips: zes nieuwe
schoolbrowserproeven, de bestaande school-/agendaketen, twee RTG School/Lesmaker-
proeven en 34 markup-/schoolcontractcontroles. De eerste gecombineerde reeks had
42 controles; de aanvullende herstelproef brengt het unieke totaal op 43. De zes
schoolproeven zijn daarna gezamenlijk opnieuw geslaagd. Echte tijdelijke server,
database, schoolgoedkeuring, klas, personeel en gezin; geen positieve API-stubs.
Getoetst op 390/820/1440 px, drie thema's, RTL, 200% tekst, één Edge, alleen DS,
huiswerk na herladen, ouderkeuze, private draad, klasaanmaak, huiswerkopdracht,
directieteruglezing en ontbrekende schoolgegevens. Mobiele klas- en gesprekbeelden
zijn visueel beoordeeld. De aanvullende uitvalproef onderbreekt alleen het
browserantwoord nadat de echte server het bericht heeft opgeslagen.

Logs: `.review/foundation-school-final.log` (42),
`.review/foundation-school-herstel.log` (6, waarvan 5 herhaald),
`.review/foundation-school-build-final.log`, `.review/foundation-school-ds.log`
en `.review/foundation-school-check-final.log` (alle 78 repositoryregels geslaagd); beelden onder
`.review/foundation-school-beelden/`. Deze lokale bestanden zijn geen onafhankelijke
kwalificatie. Het bewijsregister is na de aanvullende herstelproef opnieuw gegenereerd.
De DS-ratel is aangescherpt naar **273/332 HTML-schermen**; 59 resteren.
Niet iedere aanvullende schooldienst, externe taal-/AI-koppeling of productierol
is hiermee opnieuw end-to-end gekwalificeerd. EAP, Trust Anchor, de 912 verlopen
APPWERKT-bewijzen en de bestaande releasepoorten blijven afzonderlijk open.

## Redactie en RTG Eye — gedeelde werkruimtes en bewuste camerabediening

Redactiedag, artikellijst, editor, huisstijl, homepagebouwer en cijfers gebruiken
nu de DS-root, net als voertuigschouw, werkvloer en de toegangsschermen van Eye.
De centrale component `werktools.css` vervangt de lokale stijlblokken. Edge biedt
contextuele navigatie en voorbereiding; publiceren, opslaan, nulmeting en schouw
blijven bij de bronbediening. De huisstijl van de uitgever en apparaatvarianten
blijven ontwerpgegevens. De mobiele voorbeeldstand respecteert verborgen blokken.
Nieuws-, blok- en beelddialogen gebruiken native modaliteit, een sluitknop en Escape.
De blokbediening is ook zonder hover beschikbaar.

De camera start uitsluitend via de zichtbare startknop. Stoppen, achtergrond en
vertrek sluiten de stream; een toestemming die daarna terugkomt sluit eveneens.
Beeld uit een gestopte stream kan niet meer worden verwerkt. Edge activeert geen
camera. Fouten bij het lezen van schouwen of het uitgifteregister geven een
herstelmelding in plaats van een schijnbaar leeg register. De lokale beeldanalyse
en bestaande domeinbevoegdheden blijven bij hun oorspronkelijke eigenaar.

Validatie: 16 gerichte controles geslaagd zonder skips. Vijf nieuwe browserproeven,
één bestaande redactie-publicatie-/correctieketen, vier Eye-domeinproeven en zes
media-, toegang- en genrecontroles. Echte tijdelijke servers en databases; geen
positieve zakelijke API-stubs. De camera-lifecycle is met een lokale canvasstream
beproefd, niet met echte hardware. Gemeten op 390/820/1440 px, drie thema's en RTL,
met één Edge en uitsluitend DS. Native modalfocus, voorbereiding zonder mutatie,
duurzame huisstijl/homepage, mobiele blokzichtbaarheid, camerafout, expliciet stoppen
en late toestemming na vertrek zijn getest. Mobiele werkruimte en desktopeditor
zijn visueel beoordeeld.

Logs: `.review/werktools-tests.log` (10), `.review/werktools-regressie.log` (6),
`.review/werktools-build.log`, `.review/werktools-ds.log` en
`.review/werktools-check.log`; beelden in `.review/werktools-beelden/`.
De migratie staat op **275/332 HTML-schermen**; 57 resteren. Lokale controles
kwalificeren geen echte camera, volledige productieomgeving of alle applicaties.
De bestaande EAP-, Trust Anchor-, APPWERKT- en releasepoorten blijven open.
Geen merge of deployment.

### Websitebouwers en App Store-cel — 29 december 2026

Website-maker, Website-studio en de host van derde-apps gebruiken nu het centrale
designsysteem en één Edge. De bouwers behouden eigen inhoud, huisstijl,
apparaatvarianten, versiegeschiedenis en bronbediening voor opslag/publicatie.
Edge opent passende voorbereiding: naam, blokken, ontwerpen, voorbeeld en waar
beschikbaar versiegeschiedenis. Native dialogen houden focus en sluiten met Escape.
De bestaande desktopbeeldknoppen blijven bereikbaar in de DS-werkruimte.

De Atelier-export leest de werkelijk geladen centrale blokstijl en maakt een
zelfstandig HTML-ontwerp. Ontbreekt die stijl, dan volgt een foutmelding zonder
onvolledige download. Lettertypebestanden blijven via absolute RTG-adressen geladen;
volledig offline gebruik van de lettertypen is hiermee niet gekwalificeerd.
De App Store-cel behoudt exact `sandbox="allow-scripts"`, de bestaande brug en
servercontrole. Edge opent alleen de rechteninzage. Delen en toestemming blijven
expliciet; het externe appdocument krijgt geen toegang tot de RTG-ouder.

Validatie: **32 gerichte tests geslaagd, geen skips**: 30 gezamenlijke scherm-,
sandbox-, desktopbeeld- en regressiecontroles, plus twee volledige ketens voor
privétesten en gedeelde appinhoud. Echte tijdelijke servers en databases;
geen positieve zakelijke API-stubs. Gecontroleerd: 390/820/1440 px, drie thema's,
RTL, één Edge, native modalfocus, voorbereiding zonder mutatie, opslag/heropenen,
apparaatgebonden blokzichtbaarheid, export en ontbrekende stijlbron. De bouwers
zijn ook met 200% tekst getest. Mobiele bouwer en App Store-host visueel bekeken.

Logs: `.review/webstudio-compleet.log`, `.review/webstudio-toestemming.log`,
`.review/webstudio-build-final.log`, `.review/webstudio-ds.log` en
`.review/webstudio-check.log`; beelden in `.review/webstudio-beelden/`.
De 27 taalcontroles zijn opnieuw geslaagd; de afgeleide taal- en websitebewijzen
zijn vernieuwd. Dit kwalificeert geen volledige ondersteuning van 114 talen.
Build en alle 78 repositoryregels slagen.
De DS-controle telt **278/332 HTML-schermen**; 54 resteren.
Dit is geen afronding van de volledige migratie of productiekwalificatie.
EAP, Trust Anchor, APPWERKT, onafhankelijke beoordeling en releasepoorten blijven
ongewijzigd open. Geen merge of deployment.


### Mijn concern, Mijn onderneming en RTG Life — 29 december 2026

Concern en Onderneming gebruiken centrale DS-typografie, formulieren, dunne
scheidingslijnen en subtiele kleuraccenten. De bestaande desktopwerkruimte,
organisatiekeuze, registratie, bevoegdheden, plannen en aanvragen blijven intact.
Edge opent relevante invoer of inzage; iedere zakelijke wijziging blijft bij de
bestaande expliciete bronhandeling. Voorbereiding alleen schrijft niets weg.

Life behoudt zijn elf onderdelen: dag, signalen, stemming, eigen metingen,
gewoonten, toestellen, doelen, afspraken, ritme, medicatie en noodkaart. Het
bestaande deelmenu registreert alle bestemmingen als expliciete DS-acties.
Daardoor blijven ook onderdelen voorbij de grens van acht algemene suggesties
via Edge bereikbaar. De bron bepaalt nog steeds welke onderdelen beschikbaar
zijn. Ontbrekende toegang geeft een accountuitweg. Een mislukte eerste lezing
wordt als niet geladen getoond, niet als een lege of succesvolle dag.

Validatie: **33 gerichte tests geslaagd, geen skips**, met echte tijdelijke
servers en databases. Bedrijfsregistratie, UBO, organisatiecontext, bedrijfsplan,
aanvraag, Life-metingen, toestellen en de noodkaart zijn in de bestaande ketens
behouden. Voorbereiding zonder mutatie, opslag/heropenen, gesloten toegang en een
leesstoring zijn gecontroleerd. De browserproef doorloopt alle elf Life-delen.
De drie schermen zijn getest op 390/820/1440 px, drie thema's, RTL, één Edge en
200% tekst. Mobiele Life en Onderneming en desktop-Concern zijn visueel bekeken.
De browserhelper opent de echte lippenknop wanneer scrollherstel Edge tijdens
een klik inklapt; verborgen bediening wordt niet geforceerd.

Logs: `.review/organisatie-life-final2.log`,
`.review/organisatie-build-final.log`, `.review/organisatie-ds-final.log` en
`.review/organisatie-check-final3.log`. Beelden: `.review/organisatie-beelden/`.
De DS-controle telt **281/332 HTML-schermen**; 51 resteren.
Dit is geen afronding van de volledige migratie of productiekwalificatie.
EAP, Trust Anchor, APPWERKT, onafhankelijke beoordeling en releasepoorten blijven
ongewijzigd open. Geen merge of deployment.

De 27 taalcontroles zijn opnieuw geslaagd; de afgeleide taal- en
websitebewijzen zijn vernieuwd. Volledige taalproductiekwalificatie blijft open.
Build, DS-controle en alle 78 repositoryregels slagen voor deze batch.

### Loonkantoor en Genootschap — 29 december 2026

Payroll en Genootschap gebruiken het centrale designsysteem en één Edge.
Het loonkantoor behoudt vijf werktafels: overzicht, loonrun, matching,
Payroll OS en wereldwijde dekking. Edge opent deze bestaande onderdelen;
keuring, contracten, aangiften en definitieve loonbesluiten blijven bij hun
expliciete bronbediening. De exportknop bedekt op mobiel geen inhoud meer en
blijft via Edge bereikbaar. De bestaande kantoordeur blijft bevoegdheden bewaken.

Genootschap behoudt oprichten, ledenbeheer, uitnodigingen, bijeenkomsten,
peilingen en persoonlijke agenda. Edge bereidt naam, bijeenkomst en prikbord
voor door het bijbehorende veld te openen; voorbereiding schrijft niets weg.
Oprichten en opnieuw ophalen zijn via de echte server en opslag gecontroleerd.

Validatie: **55 gerichte tests geslaagd, geen skips**: de bestaande
Genootschap-keten en domeincontroles, loonregelkeuring, contractinvoer,
loonruncontroles en drie nieuwe DS-schermproeven. Na de laatste presentatieaanpassingen zijn de drie schermproeven en
de Genootschap-keten opnieuw geslaagd; de herhaling
wordt niet bij het totaal opgeteld. Geen positieve zakelijke API-stubs.
Gecontroleerd: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS, 200%
tekst, voorbereiding zonder mutatie, opslag/heropenen en gesloten kantoortoegang.
Alle vijf loonwerktafels en de verschillende Genootschap-onderdelen zijn
doorlopen. Mobiele loonwerktafel en Genootschap zijn visueel bekeken.

Logs: `.review/loon-kring-tests-final.log`,
`.review/loon-kring-presentatie-final.log`, `.review/loon-kring-build-final.log`,
`.review/loon-kring-ds.log` en `.review/loon-kring-check-final.log`.
Beelden: `.review/loon-kring-beelden/`.
De DS-controle telt **283/332 HTML-schermen**; 49 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.
Build, DS-controle en alle 78 repositoryregels slagen voor deze batch.

## 29 december 2026 — Theater en Podium

Theater en Podium gebruiken één DS-root, de gedeelde formulierpresentatie en
één contextuele Edge. Vier oude stijlblokken en de legacybladen zijn verwijderd.
De zaal, lege toestanden, kanaalaanmelding, bedrijfsbibliotheek, videodetail en
studio delen dunne lijnen, rustige knoppen, drie thema's en logische richtingen.
Edge bereidt een kanaal, video of kanaalinstelling voor en brengt de gebruiker
terug naar de zaal. Aanmelden, publiceren, uitzenden en betalingen blijven bij
de bestaande expliciete bronhandelingen. De interne huisstijl blijft binnen
het eigen organisatieblok; de RTG-omgeving wordt niet meegekleurd.

De bestaande media-owner houdt zijn watermerk, slot en ontgrendeling via een
centrale DS-component. Ondertitels blijven bij de bestaande ondertitelowner.
Dit is behoud van de zichtbare bescherming, geen nieuwe DRM-kwalificatie.
De opnamepreview gebruikt native `hidden` in plaats van vaste inline opmaak.

Validatie: **47 gerichte controles geslaagd, geen skips**: zes nieuwe browserproeven, de bestaande bedrijfsbibliotheekketen,
Theater- en Podium-domeincontroles, zonerechten, herhaalsleutels, ondertitelband
en presentatierollen. Browsercontrole omvat 390/820/1440 px, drie thema's,
RTL, één Edge, alleen DS, vergrote tekst, voorbereiding zonder aanmelding,
opslag/heropenen, gesloten toegang en een goedgekeurde studio die niet vanzelf
live gaat. De studio gebruikt Chromium-testcamera en -microfoon; geen externe
media. De bedrijfsbibliotheek gebruikt een synthetische uploadfixture om
navigatie te toetsen, niet om afspeelbare video te bewijzen. Mobiele zaal,
bedrijfsbibliotheek en studio zijn visueel bekeken.

Een parallelle run werd ongeldig door lokale schijfruimte-uitputting (ENOSPC).
Daarom is de definitieve reeks sequentieel uitgevoerd. Lokale logs:
`.review/mediazaal-tests-sequentieel.log`, `.review/mediazaal-build.log`,
`.review/mediazaal-ds-controle.log` en `.review/mediazaal-check-final.log`.
Beelden: `.review/mediazaal-beelden/`.
De DS-controle telt **285/332 HTML-schermen**; 47 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.

## 29 december 2026 — Aan tafel en Bestellen

Aan tafel en Bestellen gebruiken het centrale designsysteem en één Edge.
Kaart, rekening, afrekenen, servicevragen, zoekingangen, restaurantdetail,
mandje en bestelstatus delen drie thema's, dunne lijnen en rustige bediening.
De oude stijlblokken, legacybladen en dubbele navigatierail zijn verwijderd.
De eigen tafel-/accountpoort en de bestaande gebaren-owner van Bestellen
blijven behouden. Het mandje staat boven Edge; modale controles liggen erboven.

Edge opent de relevante tab of richt de invoer op een dieetwens, servicevraag
of zoekopdracht. Deze voorbereiding verstuurt geen bestelling, vraag, fooi of
betaling. De bestaande broncontrollers blijven verantwoordelijk voor uitvoeren.
Onvoorwaardelijke veiligheidsbadges zijn verwijderd; de bestelcontrole legt
in gewone taal uit wanneer een bestelling bevestigd is. Checkout en
samenstellen houden toetsenbordfocus binnen hun laag, sluiten met Escape en
geven focus terug aan de oorspronkelijke bediening.

Validatie: **45 gerichte controles geslaagd, geen skips**. De browserketens
openen een echte QR, registreren een account, schuiven aan, openen alle
tafelonderdelen via Edge, zoeken een gerecht en bestellen bij twee loketten.
De server bevestigt beide delen. Ook de afhaalcheckout en een optiegerecht
zijn geopend en gesloten zonder zakelijke uitvoering; het optiegerecht is
via de echte zaakroute in de tijdelijke testdatabase aangemaakt.
Aanvullende domeinproeven dekken onder meer idempotentie, allergieën, alcohol,
uitverkocht, rekeningverdeling, serviceverzoeken en toegang.

Vormcontrole: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS en geen
horizontale overloop. Mobiele tafelvragen, checkout en samenstellen zijn
visueel bekeken. Na de laatste verfijning van keuzevelden is de volledige
bestelbrowserketen opnieuw uitgevoerd. De daadwerkelijke betaaluitvoering
bij bezorgen/afhalen, de gegevensgesprekpoort en de conciergeketen zijn met
deze browserronde niet gekwalificeerd.

Bewijs: `.review/eetgast-tests.log`, `.review/eetgast-bestellen-final.log`,
`.review/eetgast-build.log`, `.review/eetgast-ds-controle.log` en
`.review/eetgast-check.log`; beelden in `.review/eetgast-beelden/`.
De DS-controle telt **287/332 HTML-schermen**; 45 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.


## 29 december 2026 — Camera en Clips

Camera en Clips gebruiken het centrale designsysteem en één contextuele Edge.
De zoeker, fotostudio, clipselectie, opname, knippen en ondertitels delen
lichte, donkere en Bordeaux-weergave. Oude stijlblokken, legacybladen en de
dubbele navigatierail zijn verwijderd. Edge opent de studio of passende
bediening; opnemen, downloaden en delen blijven afzonderlijke bronhandelingen.
Modale studio's houden de rest van het scherm buiten bereik en blijven op
mobiel scrollbaar. Zonder account toont Clips een duidelijke toegangsmelding.

De bestaande media-, ondertitel- en overdrachtscontrollers blijven eigenaar.
De clipdeler controleert expliciet dat een lokale blobbron aan een native
media-element wordt toegewezen. De gegenereerde bundel en bundelindex volgen
de canonieke bron. Dit kwalificeert geen nieuwe beveiligings- of DRM-laag.

Validatie: 23 gerichte controles, zonder skips. De cameraketen controleert
opnemen, beeldbewerking en een echte JPEG-download met Chromium-testbeelden.
De clipketens controleren expliciet starten, lokaal bewaren, delen zonder
dubbele serverkaart, knippen, ondertitels, toegangsfilter en overdracht tussen
twee browsercontexten. Opname gebruikt een synthetische stille canvasfixture;
de overdrachtsfixture bewijst bytesoverdracht, geen codec of afspeelkwaliteit.

Vormcontrole: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS en geen
horizontale overloop. De modale studio's worden afzonderlijk gecontroleerd:
Edge is daar bewust inert. Mobiele camerazoeker, fotostudio, clipopname en
accountmelding zijn visueel bekeken. Ontbrekende camera's krijgen een reden;
er wordt geen geslaagde opname gesuggereerd.

Bewijs: `.review/opname-tests-final.log`, `.review/opname-build.log`,
`.review/opname-ds-controle.log` en `.review/opname-check-final.log`;
beelden in `.review/opname-beelden/`.
De DS-controle telt **289/332 HTML-schermen**; 43 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.


## 29 december 2026 — Vonk en Rendez-vous

Vonk en Rendez-vous delen de centrale component `rencontre`, drie thema's en
één DS Edge. Profielen, zichtbaarheid, voorkeuren, introducties, gesprekken,
veiligheidsvensters, Society en concierge volgen dezelfde typografie, dunne
lijnen en rustige bediening. Legacybladen, sociale decoratielagen en de
dubbele wereldrail zijn verwijderd. Vonk behoudt zijn eigen profielinhoudsopgave;
het automatische deelmenu verborg daar ten onrechte delen van hetzelfde formulier.

Connection Edge blijft de serverprojectie lezen en de bestaande bronactie
uitvoeren. De DS Edge projecteert diezelfde knoppen. De identiteit-, leeftijd-,
pas-, privacy- en toestemmingsgrenzen blijven bij de bestaande eigenaren.
Rendez-vous biedt ook profiel en aanwezigheid als expliciete voorbereidingsactie.
De Node-ingangen van Connection Edge gebruiken de reguliere extensieloze
CommonJS-import; browsers blijven de expliciet geladen modules gebruiken.
Er is geen uitzondering aan de laadgraaf of ontwerpnorm toegevoegd.

Validatie: **112 gerichte controles geslaagd, geen skips**, waaronder vijf
browserproeven. Echte tijdelijke accounts doorlopen pasgoedkeuring en de
identiteitspoort. Profielwijzigingen blijven na herladen behouden. Twee
geverifieerde leden openen wederzijds contact, versturen tekst via de bestaande
server en lezen het gesprek terug. Het veiligheidsvenster kan zonder blokkade
worden gesloten. Concierge openen verstuurt geen verzoek. Gesloten toegang
blijft zonder uitvoerbare Connection-acties.

Vormcontrole: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS en geen
horizontale overloop. Profiel-, gespreks- en veiligheidslagen zijn gemeten;
het mobiele Rendez-vous-profiel, Vonk-gesprek en profielvenster zijn visueel
bekeken. Domeinproeven dekken onder meer stale revisions, herhaalsleutels,
productgrenzen en profielmedia. Live audio/video, locatiehardware, externe
reserveringsuitvoering en productiebetaalrails zijn hiermee niet gekwalificeerd.

Bewijs: `.review/rencontre-tests-final.log`, `.review/rencontre-build.log`,
`.review/rencontre-ds.log`, `.review/rencontre-norm.log` en
`.review/rencontre-check.log`; beelden in `.review/rencontre-beelden/`.
De migratie telt **291/332 HTML-schermen**; 41 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.

## 29 december 2026 — Kassa en de bijbehorende werkvensters

Het kassawerkvlak, de personeelsdeur en de vensters voor gewicht, betalen,
bonbeheer, rapportage, kasopmaak, kassamodus en toestelkeuze gebruiken één
centrale DS-component. Oude stijlblokken en losse legacybladen zijn verwijderd.
Dunne lijnen en thematische hoveraccenten vervangen de vaste kleuren; de
velden hebben toegankelijke namen en resultaten worden als status aangekondigd.

Edge opent de bestaande voorbereiding voor wachtbonnen, parkeren, dagrapport,
kasopmaak, modus en toestelkeuze. Deze acties worden pas beschikbaar nadat de
zaakinstellingen zijn geladen. Edge int zelf geen betaling en vervangt geen
serverautorisatie. De bestaande kassawachtrij en bonregistratie blijven eigenaar.

Validatie: **23 gerichte controles geslaagd, geen skips**, waaronder drie
browserproeven. De nieuwe keten maakt een weegartikel, rekent het gewicht,
parkeert de bon, herlaadt, haalt de bon terug en leest na contante registratie
het duurzame dagrapport. Betaalvensters openen en sluiten boekt niets.
Bestaande controles bewijzen onder meer rolgrenzen, retourgrenzen, bonherhaling,
verbindingverlies en een verloren serverantwoord zonder dubbele omzet.

Vormcontrole: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS en geen
horizontale overloop. De modale vensters houden Edge terecht inert. Het mobiele
werkvlak en dagrapport zijn visueel gecontroleerd. De tests gebruiken een
lokale demozaak; dit kwalificeert geen externe betaalprovider of kassahardware.

Bewijs: `.review/kassa-tests-final.log`, `.review/kassa-build.log`,
`.review/kassa-ds.log`, `.review/kassa-norm.log`, `.review/kassa-check.log`;
beelden in `.review/kassa-beelden/`.
De migratie telt **292/332 HTML-schermen**; 40 resteren.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.

## 29 december 2026 — School Partner: toegang en drie rolwerkruimtes

School Partner gebruikt de bestaande centrale school- en Foundationcomponenten,
met een aanvullende professionele component. Toegang, directie, leraren en
ondersteunend personeel delen drie thema's, dunne lijnen, rustige formulieren
en één Edge. De schoolomgeving blijft mobiel bereikbaar via een inklapbare
navigatie. De huidige school en rol blijven zichtbaar. Oude bladen en
stijlblokken zijn verwijderd; lokale hulpkla­ssen zijn in de bronmodules en
gegenereerde bundels vervangen. Geen normuitzondering is toegevoegd.

Edge opent mededelingvoorbereiding, urenvoorbereiding en de teamweergave van de
gekozen klas via de bestaande bronbediening. Voorbereiden verstuurt geen
mededeling, schrijft geen uren en start geen les. De bestaande deelmenu's en
rol-/klascontroles blijven eigenaar. De tabsessie voor ondersteunend personeel
wordt nu ook na herladen hervat via dezelfde actuele servercontrole; deze tak
ontbrak. Ingetrokken toegang wist de tabsessie en toont opnieuw de poort.

Validatie: **45 gerichte controles geslaagd, geen skips**, waaronder vier
browserproeven. De proeven openen de werkruimtes met tijdelijke accounts en
bewezen schoolactivatie, plaatsen expliciet een mededeling, lezen die terug,
openen het lerarenteam zonder lesmutatie en bewaren eigen uren. De tests
controleren ook uitloggen, ingetrokken toegang en afwezigheid van blijvende
browseropslag voor schoolsleutels. De fixture gebruikt de bestaande test-only
personeelsaanmelding; de afzonderlijke personeelsregistratieproeven bewaken de
uitnodigings- en rollenketen. Er zijn geen echte schoolberichten verstuurd.

Vormcontrole: 390/820/1440 px, drie thema's, RTL, één Edge, alleen DS en geen
horizontale overloop. De voorbereidingshandelingen worden op mobiel bediend.
Het mobiele directieoverzicht, de mededeling en urenregistratie zijn visueel
bekeken. Domeinproeven bewaken onder meer dossierbevoegdheden, inzageredenen,
uitnodigingen, rolintrekking en gecontroleerde schooljaarovergang. Dit bewijst
niet iedere zorg-, onderwijs-, financieel- of omroepketen van het platform.

Bewijs: `.review/schoolpartner-tests-final.log`, `.review/schoolpartner-build.log`,
`.review/schoolpartner-deelindex.log`, `.review/schoolpartner-ds.log`,
`.review/schoolpartner-norm.log`, `.review/schoolpartner-check.log`;
beelden in `.review/schoolpartner-beelden/`.
De migratie telt **293/332 HTML-schermen**; 39 resteren. De vier werkruimtes
vallen onder één HTML-route en zijn niet als vier gemigreerde routes geteld.
De volledige schermmigratie, EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.

## Liedjes en versjes — kiezen en lezen (29 december 2026)

De bestaande Foundation-route gebruikt nu uitsluitend het centrale designsysteem,
met een rustige categorierij, leeslijst en detailweergave. Twee lokale stijlblokken
en legacybladen zijn verwijderd. De Foundation-sessie, serverpoort en bestaande
tekstinhoud blijven behouden. Er is geen audio toegevoegd.

Edge biedt categorieën in het keuzescherm en terugkeer in het leesscherm.
Verborgen categorieknoppen verschijnen daar niet als acties. Terugkeer behoudt
het filter en herstelt de toetsenbordfocus op het gekozen item; de actieve
categorie is ook met `aria-pressed` herkenbaar. Verminderde beweging wordt
bij het scrollen gerespecteerd.

Validatie: **14 controles geslaagd zonder skips**, inclusief twee browserproeven.
Keuze en lezen zijn gecontroleerd op 390/820/1440 px, drie thema's, RTL, één Edge,
alleen DS en zonder horizontale overloop; lezen ook met verdubbelde tekstgrootte.
Mobiele screenshots zijn bekeken. Bij een onbereikbare toegangsbron blijft de
inhoud verborgen en inert. De bestaande gezins- en leerlingtoegangsproeven
controleren sessierotatie, intrekking, profielgrenzen en toegang tot leerroutes.

Build en DS-controle slagen. De migratie telt **294/332 HTML-schermen**, met
38 resterende routes. Kiezen en lezen zijn toestanden van één HTML-route.
Logs: `.review/liedjes-build.log`, `.review/liedjes-tests-final.log`,
`.review/liedjes-ds.log`, `.review/liedjes-norm.log`, `.review/liedjes-check.log`.
Beelden: `.review/liedjes-beelden/`. De volledige EAP-/Trust Anchor-kwalificatie,
onafhankelijke beoordeling en releasepoorten blijven open.

## WorkOS — overzicht, twaalf modules en personeelswerk (29 december 2026)

`/apps/werk.html` gebruikt één DS-root voor toegang, de dagelijkse werktafel,
projecten, kennis, klanten, service, ontwikkeling, apparaten, contracten,
besluiten, uitgaven, financiën, overdracht en ondernemerssturing. Ook de vier
personeelsweergaven, instellingen en Rahul gebruiken deze vormtaal. Dit zijn
verschillende toestanden van één HTML-route, geen afzonderlijke routemigraties.
De navigatie is inklapbaar; kolommen volgen de beschikbare inhoudsbreedte.
Oude losse stijlbladen en het lokale stijlblok zijn verwijderd. Functionele
labels en knoppen zijn verfijnd, zonder bevoegdheden opnieuw te implementeren.

Edge opent het formulier van de actuele module via een voorbereidingsknop.
Die zet uitsluitend focus; de bestaande opslagknop en server blijven eigenaar.
De werkdag- en overzichtsknoppen bovenaan zijn nu ook bedraad. Het bestaande
actieregister is afgesplitst van de formulieruitvoering, zodat beide bronmodules
binnen de maximale bestandsgrootte blijven. De bestaande
Rahul-keten blijft afzonderlijk voorstellen, bevestigen en uitvoeren. Twee
lokale ankers kregen unieke variabelen, zodat de laadgraaf hun bestaande
navigatiefunctie aantoonbaar herkent; er is geen gate-uitzondering toegevoegd.

De browserproeven openen twaalf modules, vier personeelsweergaven, toegang,
overzicht en instellingen op 390/820/1440 px in drie thema's, met RTL, één Edge,
alleen DS en zonder horizontale overloop. Instellingen zijn ook met verdubbelde
tekstgrootte gecontroleerd. Voorbereiden schrijft niets; een expliciet gemaakt
project wordt na herladen teruggelezen. Uitloggen sluit de inhoud. Bij ontbrekende
Concern-identiteit blijft bedrijfsinzage geweigerd; de aparte bedrijfsprofielproef
controleert de positieve koppeling en echte bronactiviteiten.

Gerichte regressies bewaken rollen, sessies en werkruimtegrenzen, ondernemerskosten
en scenario's, voorstel/aannemen/teruggeven van werk en de gedeelde WorkOS-presentatie.
De hoofdreeks heeft negen geslaagde toetsen. De afwerkingsreeks heeft vijf,
waarvan twee herhaalde browserproeven: twaalf verschillende toetsen, geen skips.
Een aanvullende herhaling controleert de laatste responsieve kolomverdeling.
Dit kwalificeert niet alle financiële, juridische of personeelsmutaties van WorkOS.
Het echte websitevoorbeeld van organisatie is opnieuw vastgelegd met herkomsthash;
de twee ongewijzigde andere voorbeelden zijn behouden.

Bewijs: `.review/werktafel-tests-final.log`, `.review/werktafel-afwerking-tests.log`,
`.review/werktafel-responsive-tests.log`, `.review/werktafel-build.log`,
`.review/werktafel-websitebeelden.log`, `.review/werktafel-ds.log`,
`.review/werktafel-norm.log`, `.review/werktafel-check.log`.
Beelden: `.review/werktafel-beelden/`. De migratieteller staat op **295/332**;
37 HTML-routes resteren. De volledige EAP-/Trust Anchor-kwalificatie, APPWERKT,
onafhankelijke beoordeling en releasepoorten blijven open. Geen merge of deployment.

## WorkOS — één actuele schermkeuze (29 december 2026)

De bovenbalk, werkbank en modulekeuze delen nu dezelfde presentatiestatus.
Voorheen bleef de bank na een keuze in de modulelijst op het vorige onderdeel
staan; de bovenbalk kon bovendien `Personeel` zeggen en bij aanklikken projecten
openen. De contextknop keert nu terug naar het benoemde scherm, ook na een bezoek
aan de werkdag. Labels van modules komen uit de bestaande keuzelijst.
De actieve bestemming is ook via `aria-current` en `aria-pressed` beschikbaar.
Een achtergrondverversing van een verborgen module verandert de navigatie niet.

Personeel, instellingen en een rechtstreeks geopend dossier behouden hun eigen
bestaande lezer. Een dossier opnieuw openen controleert de huidige rechten via
de domeinroute; de navigatie verleent geen toegang en schrijft geen zakelijke
gegevens. Bij sessiewisseling wordt de onthouden schermkeuze gewist.
De nieuwe browserproef wisselt door elf vervolgmodules, personeel, instellingen
en een niet-beschikbaar dossier, keert via de werkdag terug en opent daarna het
projectformulier via Edge. De bestaande schermproeven controleren de twaalf
modules, personeelsweergaven, drie thema's en mobiele/tablet/desktopmaten.

Negen verschillende gerichte toetsen slagen zonder skips: acht in de hoofdreeks
plus de instellingenproef na aanpassing aan de huidige DS-bediening. De eerdere
mislukte wacht op de oude Edge is zichtbaar in het oorspronkelijke log; de
herhaalde instellingenproef staat in `.review/werknavigatie-status.log`.
De inhoudelijke rechten-, herstel- en statusasserties zijn behouden.

Bewijs staat in `.review/werknavigatie-tests.log`,
`.review/werknavigatie-build.log`, `.review/werknavigatie-ds.log` en
`.review/werknavigatie-check.log`. Het echte organisatievoorbeeld is opnieuw
vastgelegd met bijbehorende herkomst. Dit verfijnt bestaande schermtoestanden:
**295/332 HTML-routes** blijven gemigreerd, **37** resteren. Productiekwalificatie,
EAP/Trust Anchor, onafhankelijke beoordeling en releasepoorten blijven open.

## RTG One — werkdag, registers en voorbereiding (29 december 2026)

De werkdag, besluitruimte en overdracht van `/apps/rtgone.html` gebruiken nu
één DS-root. Ook de tien onderliggende weergaven — vandaag, werkstromen,
besluiten, beloften, intenties, overdracht, frictie, automatisering, governance
en audit — delen de centrale typografie, thema's en responsieve indeling.
De losse stijlbladen, twee stijlblokken en dynamische stijlinjectie zijn
verwijderd. De hoofdnavigatie staat bij de inhoud; Edge blijft de enige
zwevende bedieningsbalk. Keuzes hebben een dunne actieve lijn. De profielknop
gebruikt een neutraal icoon, geen verzonnen persoonsinitialen.

Edge opent bestaande voorbereidingsformulieren. Deze zijn native dialogen met toetsenbordfocus en Escape; de basisformulieren
hebben zichtbare veldlabels. Het opdrachtenvenster
is eveneens een dialoog en heeft een eigen ingang in Edge. De algemene
zoeksneltoets opent uitsluitend de centrale functiesprong: tijdens de
browserproef werd de dubbele sneltoetsbediening gevonden en verwijderd.
Een overdracht bewaart context; de tekst belooft daarom geen automatische
rechtenoverdracht. Decision Room en Project Room blijven de eigenaren van
beslissen en projecthandelingen. Een expliciete `window.location` maakt de
bestaande besluitnavigatie statisch herleidbaar zonder gate-uitzondering.

De browserproef gebruikt een persoonlijk gekoppelde kantoorsessie en echte
lokale RTMail-/projectgegevens. Ze doorloopt drie overzichtsschermen en tien
registers op 390/820/1440 px, drie thema's en RTL, met één Edge en uitsluitend
DS-stijlbladen. Voorbereiden en annuleren schrijven niets; een expliciet
opgeslagen belofte wordt na herladen teruggelezen. RTG- en RTF-bronnen worden
apart getoond. Zonder kantooridentiteit gaat de bezoeker naar de bestaande
toegang. De overige domeinproeven bewaken onder andere autorisatie,
herhaalsleutels en de bestaande Room-eigenaren. Dit is geen kwalificatie van
alle roltoewijzingen, financiële gevolgen of productieprocessen.

Logs: `.review/one-tests-final.log`, `.review/one-build.log`,
`.review/one-websitebeelden.log`, `.review/one-ds.log`, `.review/one-norm.log`,
`.review/one-check.log`. Beelden: `.review/one-beelden/`.
De migratie telt **296/332 HTML-routes**; **36** resteren. De schermtoestanden
hierboven tellen samen als één route. EAP/Trust Anchor, onafhankelijke
beoordeling, APPWERKT en productiepoorten blijven afzonderlijk open.

Lokale eindcontrole voor deze batch: **18/18 tests geslaagd**, zonder skips.
Ook de controle met verdubbelde tekstgrootte op mobiel en de DS-controle slagen.

## Backoffice — twintig bronpanelen en dossierinzage (29 december 2026)

`/apps/backoffice.html` gebruikt de DS-root voor overzicht, actiecentrum,
briefing, bestellingen, verificaties, vakbewijzen, gesprekken, partner- en
Foundation-aanmeldingen en de overige bestaande bronpanelen: twintig in totaal.
De twee lokale stijlblokken en losse legacybladen zijn verwijderd. De oude
ROS-kleurenmotor is vervangen door de centrale drie weergaven; hij overschreef
anders de achtergrond. Koppen, velden en dunne actielijnen delen semantische
tokens. Alle panelen blijven bereikbaar op mobiel, tablet en desktop.

Het panelenregister opent via Edge of de kop en gebruikt een native dialoog.
Kiezen opent ook een ingeklapt FocusUI-paneel en verplaatst de toetsenbordfocus
naar de juiste kop. Ctrl+K blijft bij de centrale functiesprong. Documentinzage
en gesprekken gebruiken eveneens native dialogen met Escape. Documenten blijven
via de geautoriseerde bronroute komen, zonder sessietoken in hun URL; sluiten
maakt de tijdelijke beeldbron vrij. Een verlaat documentantwoord mag een
gesloten of inmiddels vervangen inzage niet vullen.

De bestaande noodlaag, paginering en live-indicator gebruiken expliciete
`hidden`-toestanden. Daardoor blijft de noodlaag bij een gewone schermstart
werkelijk weg; de gedeelde presentatieregel kon de oude verborgen klasse anders
overstemmen. Dit is geen kwalificatie van de volledige SOS-/WebRTC-keten.

Edge biedt panelenkeuze, dagbriefing en tafelvoorbereiding. Voorbereiden opent
alleen de bestaande invoer. De bronknop stelt de tafel pas samen; er zijn in de
browserproef geen gasten uitgenodigd. Opslag en teruglezing lopen via de echte
lokale server. De persoonlijke kantooridentiteit, dossierautorisatie en
menselijke beslisknoppen blijven bij hun bestaande eigenaren.

De browserproef loopt alle twintig panelen, drie weergaven, 390/820/1440 px,
RTL, dubbele tekstgrootte, één Edge, de echte tafelopslag en teruglezing,
documentinzage en een niet-verzonden antwoordconcept. De lokale gespreksfixture
krijgt eerst langs de bestaande aanvraag-/beslisroute een Lifestyle-pas;
registreren alleen verleent die pas terecht niet. De proef beoordeelt geen
identiteitsdocument en verzendt geen conciergeantwoord. Zonder kantoorsessie
blijft de bestaande personeelsingang de toegang.

De aanvullende regressiereeks bewaakt de Rendez-vous-grenzen en de echte
verificatie-isolatie. Een oudere Clips-markuptoets verwachtte nog een losse
presentatiestylesheet; hij controleert nu de DS-root plus diens import, met
behoud van de inhoudelijke actierijasserties.

Lokale logs: `.review/backoffice-tests-final.log`, `.review/backoffice-browser.log`,
`.review/backoffice-build.log`, `.review/backoffice-websitebeelden.log`,
`.review/backoffice-ds.log`, `.review/backoffice-norm.log`, `.review/backoffice-check.log`.
Beelden: `.review/backoffice-beelden/`. De migratie telt **297/332 routes**;
**35** resteren. Twintig panelen vormen samen één route. EAP/Trust Anchor,
APPWERKT, externe beoordeling en productiepoorten blijven afzonderlijk open.

## Publieke ingangen — aantoonbare DS-root en behouden Edge (29 december 2026)

De publieke voordeur, vijf paspagina’s, vier wereldpagina’s, Explore, techniek
en de 404-ingang zijn gezamenlijk gecontroleerd. Hun vormgeving stond al op
het designsysteem. De oude meter herkende alleen `/ds/rtg-ds.css` en miste de
relatieve, noodzakelijke GitHub Pages-paden. De meter resolveert nu de directe
stylesheet ten opzichte van de echte documentbron. Commentaar, scripttekst,
preload, uitgeschakelde links, externe kopieën en een afwijkende basis tellen
niet als volledige DS-ingang. Bestaande controle op transitieve erfenis en
onbesliste laadpaden blijft gelden; er is geen uitzondering toegevoegd.

Dynamische zoeklinks en oefenbeelden hebben expliciete native elementtypen.
De kleine gedeelde owner `site/dom-targets.js` wijzigt bestaande beelden en
ankers pas na een typecontrole, met behoud van dezelfde node, focus en
luisteraars. Alle publieke hosts laden hem als zichtbare documentafhankelijkheid
vóór hun controllers. De laadgraaf accepteert uitsluitend de directe setter
na die native typeguard; onbekende elementtypen, tussenliggende calls,
overschaduwde constructors en prototypewijzigingen blijven onbeslist.

Het browserbewijs blijft bij de echte eigenaren: dezelfde Edge, oorspronkelijke
inhoud en footer, toetsenbordterugkeer, zoeken, mobiele prijsregels en
wereldkeuzes. Oefenplannen blijven oefenplannen; de bestaande productie- en
loginroutes blijven afzonderlijk. De camera-/gespreksingangen wijzigen geen
rechten en versturen niet automatisch. Beelden zijn lokaal bekeken onder
`.review/publiek-ds-beelden/`.

Ook oudere bronproeven volgen nu de centrale root waar Clips, de school,
Backoffice, Geld en het gedeelde spelscherm eerder al waren gemigreerd.
De minimale componentingang blijft vereist op de resterende legacyhosts.
De contractverwijzingen voor pas- en wereldpagina’s verwijzen naar de
bestaande browserproef die hun expliciete routes werkelijk opent.

**Telling gecorrigeerd:** de actuele fysieke inventaris bevat 333 HTML-bronnen:
330 productroutes en drie afzonderlijke DS-voorbeeldbronnen. Daarvan zijn
**309 productroutes aangesloten; 21 resteren**. De eerdere noemer van 332
was niet in overeenstemming met deze inventaris. Deze batch verwijdert geen
productroutes en sluit er geen uit. De stijging van 297 naar 309 betreft
herkenning en bewijs van twaalf bestaande publieke DS-routes, niet twaalf
nieuwe visuele ontwerpen. De 404-ingang werd al herkend.

Lokale bewijslogs: `.review/publiek-ds-bron-final.log`,
`.review/publiek-ds-browser-final.log`, `.review/publiek-ds-build.log`,
`.review/publiek-ds-check.log`; inventaris: `.review/publiek-ds-final.json`.
Productiekwalificatie, EAP/Trust Anchor, verlopen APPWERKT-bewijzen en externe
beoordeling blijven afzonderlijke open punten. Deze wijziging publiceert niets.

Eindresultaat van deze batch: **141/141 brontests**, **33/33 browserproeven**
zonder skips, build en **78/78 repositoryregels** geslaagd. De browserreeks
omvat de dertien publieke bronnen op mobiel en desktop met en zonder JavaScript,
plus de afzonderlijke Edge-, wereldproef- en schermrandketens. De 912 verlopen
APPWERKT-bewijzen blijven gemeld; dit is geen platformbrede productieacceptatie.

## RTG Pay: alle betaalwerkdelen op dezelfde DS-root — 29 december 2026

`public/apps/pay.html` gebruikt nu uitsluitend de centrale DS-root en fonts.
De twee lokale stijlblokken, losse erfenisbladen, dubbele wereldnavigatie en
inline vormgeving in betaalregels zijn verwijderd. Saldo, tikken, ontvangen
verzoeken, Klompjes, geld sturen, tegoeden, kassacodes en geschiedenis delen
rustige knoppen, dunne lijnen en semantische kleuraccenten. Bedragen en lange
codes blijven leesbaar op mobiel, bij tekstvergroting en rechts-naar-links.

De bestaande deelbediening blijft eigenaar van de werkdelen. Edge heeft vijf
expliciete voorbereidingsacties: betaling invullen, betaalverzoek invullen,
ontvanger kiezen, tegoed invullen en betaalmaximum kiezen. Deze acties richten
de focus op het invoerveld; ze versturen geen betaalopdracht. Financiële API’s,
providerkeuze en toestemming blijven bij de bestaande bronketen. De browser
controleert dat de voorbereidingsroute uitsluitend leesverzoeken doet.

Lokale validatie: **57/57 brontests**, **3/3 browserproeven**, zonder skips,
en build geslaagd. De browser controleert vijf Edge-acties, drie kleurmodi op
390/820/1440 pixels, RTL, dubbele tekstgrootte, één Edge, de actieve stylesheets,
herladen en een verlopen sessie. De bestaande tegoedproeven bewijzen klaarzetten,
codevernieuwing, verzilveren, weigering van hergebruik en ontvangst op naam.
Betaalvoorzieningen in deze tests zijn lokale testvoorzieningen; dit bewijst
geen echte externe betaalrail. Mobiel en desktop zijn visueel bekeken in
`.review/pay-beelden/`.

Inventaris: **310/330 productroutes aangesloten; 20 resteren**, naast de drie
DS-voorbeelden. `ONTWERPNORM.json` is aangescherpt. Logs staan onder
`.review/pay-bron.log`, `.review/pay-browser-final.log`, `.review/pay-build.log`
en `.review/pay-check.log`; inventaris: `.review/pay-ds-final.json`.
EAP/Trust Anchor, onafhankelijke kwalificatie en verlopen APPWERKT-bewijzen
blijven afzonderlijke open punten. Er is niets gedeployd.

De afsluitende repositorycontrole slaagt: **78/78 regels**. De 912 verlopen
APPWERKT-bewijzen blijven gemeld; deze batch kwalificeert geen productie.

## RTG Thuis: zoeken, woningdetail, reizen en hostbeheer — 29 december 2026

`public/apps/thuis.html` gebruikt de centrale DS-root. Twee lokale stijlblokken,
losse erfenisbladen, de dubbele wereldnavigatie en inline vormgeving zijn
verwijderd. Het woningaanbod heeft rustige lijnen met subtiele merkaccenten;
lege kleurvlakken doen niet langer dienst als woningfoto. Zoeken, woningdetail,
eigen reizen, wenslijst, hostdashboard en het woningformulier delen dezelfde
componenten. Zichtbare veldlabels zijn aan hun invoerveld gekoppeld.

Edge opent aanbod, eigen reizen en hostbeheer en bereidt de bestemming of een
nieuwe woning voor. Voorbereiden schrijft niets naar de woningbron. Wenslijst
bijwerken en publiceren blijven afzonderlijke expliciete handelingen van de
bestaande controller. Een native dialoog houdt het woningdetail toegankelijk:
focus gaat naar Terug, Escape sluit en de focus keert terug naar de gekozen
woning. Meldingen over ontbrekende datums verschijnen binnen die dialoog.

Bij een mislukte zoekopdracht verdwijnen oude resultaten. Geweigerde reis- en
hostregisters verliezen ook hun exportmodel; de gebruiker krijgt de fout van
de bron in plaats van oude gegevens als actuele uitkomst. Bestaande prijs-,
aanvraag-, boekings- en hostbevoegdheden blijven bij de domeinserver.

Lokaal geslaagd: **30/30 domeintests**, **30/30 DS-brontests** en **1/1
browserketen**, zonder skips, plus build. De browser gebruikt een geïsoleerde
woningbron en een expliciet betaald testaccount. Hij bewijst zoeken, een
bronfout en herstel, detailfocus en Escape, ontbreken van een boekingsmutatie
bij ontbrekende datums, wenslijst, hostvoorbereiding zonder schrijven, expliciet
opslaan, teruglezen na herladen en een geweigerde hostbron. De zoek- en
hostweergaven zijn getest in drie thema’s op 390/820/1440 pixels, RTL en grote
tekst. De mobiele en desktopbeelden zijn bekeken in `.review/thuis-beelden/`.

Stand: **311/330 productroutes aangesloten; 19 resteren**. Logs:
`.review/thuis-bron.log`, `.review/thuis-ds-bron.log`,
`.review/thuis-browser-final.log`, `.review/thuis-build.log`,
`.review/thuis-check-final.log`. Inventaris: `.review/thuis-ds-final.json`.
Dit is geen externe boekings-, betaal- of productiekwalificatie. EAP/Trust Anchor
en de overige open afsluitcriteria blijven afzonderlijk staan.

De afsluitende repositorycontrole slaagt met **78/78 regels**. De 912 verlopen
APPWERKT-bewijzen blijven gemeld; deze wijziging is niet gedeployd.

## Gedeelde Edge — focus bij automatisch ontvouwen (29 december 2026)

Wanneer een actieblad opende terwijl de navigatie was ingeklapt, verplaatste
het automatische ontvouwen de focus opnieuw naar de balk. De invoer in het
blad verloor daardoor zijn toetsenbordfocus. Automatisch ontvouwen behoudt
nu de focus die het blad zelf heeft gezet; een bewuste tik op de lippen geeft
nog steeds focus aan de zichtbare balk. Escape keert terug naar zichtbare
bediening wanneer de oorspronkelijke lippenknop inmiddels verborgen is.

De echte browserproef controleert inklappen, programmatisch openen van een
voorbereidingsveld, direct typen en sluiten met Escape. Samen met de bestaande
Edge-proeven slagen lokaal **33/33 tests**, zonder skips. Build geslaagd.
Er zijn in deze reparatie geen extra schermen gemigreerd: de laatst gemeten
stand blijft **311/330 productroutes**, met **19 resterend**. De reparatie zit
in de gedeelde Edge-presentatie, zonder wijziging aan uitvoeringsbevoegdheden.
Logs: `.review/edge-focus-tests.log`, `.review/edge-focus-build.log` en
`.review/edge-focus-check.log`. Productiekwalificatie blijft afzonderlijk.

Afsluitende controle: **78/78 repositoryregels geslaagd**; DS-controle zonder
schendingen. De bestaande 912 verlopen APPWERKT-bewijzen blijven een melding.

## LivingOS en WorkOS — gedeelde schermtaal en Edge (30 december 2026)

`/apps/rtg.html` en `/apps/kantoor.html` laden nu de volledige DS-root, zonder
lokale stijlblokken of eigen legacy-stijlbladen. LivingOS houdt Vandaag,
Alle diensten, Mensen, de paslagen en het private reisdossier. WorkOS houdt
de werkdag, de drie organisatie-ingangen, de specialistpoorten en de volledige
appcatalogus. De bestaande desktopwerkruimte blijft beschikbaar.

De nieuwe componenten gebruiken de centrale kleuren en lettertypen. De
beeldhoogte is begrensd, knoppen en links hebben dunne accentlijnen, en de
mobiele datumregel loopt horizontaal zodat woorden niet in een smalle kolom
breken. De volledige WorkOS-appcatalogus staat achter een uitklapbare ingang,
waardoor hij het eerste scherm niet meer verdringt.

Edge opent in LivingOS de drie onderdelen, agenda en dagplanning; bij een
gevuld reisdossier zijn meenemen en Rahul ook contextueel bereikbaar. In
WorkOS opent Edge de werkruimte, organisatiekeuze en appcatalogus. Binnen de
organisatiekeuze verschijnen de ingangen voor team, onderneming en aanmelden.
De bestaande pagina-elementen blijven eigenaar van deze acties; er is geen
extra uitvoerings- of bevoegdhedenlaag toegevoegd.

Een gevonden bronfout is hersteld: een geweigerde of onbereikbare LivingOS-
agendabron wordt niet meer als een lege agenda getoond. HTTP-fouten en
ongeldige agenda-antwoorden leiden tot de expliciete bronmelding en verbergen
het volgende moment. De browserproef bewijst ook het opnieuw ophalen daarna.

Lokaal slagen **66/66 gerichte tests**, zonder skips: DS-contracten, pas- en
doelgroepsgrenzen, het echte reisdossier, de koppeling met de echte agenda,
Edge-aansluiting en de twee nieuwe schermketens. Na de laatste mobiele
vormcorrectie zijn beide nieuwe browserketens opnieuw groen (**2/2**).
Beide schermen zijn gecontroleerd in licht, donker en bordeaux op
390/820/1440 pixels, RTL en 200% tekst. De mobiele overzichten en de geopende
WorkOS-inhoud zijn visueel bekeken. Build en websitebeeldgeneratie slagen.

Stand: **313/330 productroutes aangesloten; 17 resteren**. Logs:
`.review/world-homes-tests.log`, `.review/world-homes-browser-final.log`,
`.review/world-homes-build.log`, `.review/world-homes-check.log`.
Inventaris: `.review/world-homes-ds-final.json`. Beelden:
`.review/world-homes-beelden/`.

Dit is lokale scherm- en regressievalidatie. EAP/Trust Anchor, onafhankelijke
productiekwalificatie en de resterende schermmigraties zijn hiermee niet
voltooid. Er is niet gedeployd.

Afsluitende repositorycontrole: **78/78 geslaagd**. DS-controle: geen
schendingen, 313 gemigreerde schermen. De bestaande 912 verlopen APPWERKT-
bewijzen blijven gemeld en zijn niet door deze schermproeven gekwalificeerd.

## Instellingen en de zes voorkeurvensters — 30 december 2026

`/apps/ik.html` gebruikt de volledige DS-root met centrale kleuren, letters,
subtiele wereldaccenten en één Edge. De lokale donkere stijl, dikke
scheidingen en overlappende legacy-presentatie zijn verwijderd. Profiel,
Rahul-voorkeuren, weergave, bediening, vrijwillige context en makerswerk
blijven bij hun bestaande gegevenshouders. Edge opent de bestaande
instellingsvensters en de privacydeur; openen bewaart niets.

De vensters gebruiken een native modale dialoog met focusbegrenzing,
Escape en focusherstel. Meldingen staan binnen de dialoog en blijven daardoor
zichtbaar boven de afgeschermde pagina. Een onbereikbaar profiel blokkeert
Bewaren, zodat lege, nog niet geladen velden geen bestaande voorkeuren
overschrijven. Opslagfouten tonen geen succes; de serverstand blijft leidend.

Gerichte lokale validatie: **115/115 tests geslaagd, zonder skips**, inclusief
bestaande makerswerk- en toegankelijkheidsketens, DS-contract en laadgraaf.
De nieuwe browserketen bewaart en leest echte profielgegevens terug, controleert
zoeken, Edge zonder mutatie, focus, opslagfout en bronherstel. Overzicht en
alle zes vensters zijn gecontroleerd op 390/820/1440 pixels in licht, donker
en bordeaux; daarnaast RTL op het overzicht en 200% tekst in het profiel.
Mobiele schermafbeeldingen zijn visueel bekeken. Logs en beelden staan onder
`.review/settings-*`.

Stand: **314/330 productroutes aangesloten; 16 resteren**. De inventaris
bevat daarnaast drie DS-voorbeeldbronnen. Dit sluit de resterende migraties,
EAP/Trust Anchor-kwalificatie of onafhankelijke productietoetsing niet af.

Na de laatste vormcorrectie zijn alle drie betrokken browserketens opnieuw
geslaagd (**3/3**). Build en websitebeeldgeneratie slagen. De afsluitende
repositorycontrole slaagt **78/78**; de DS-controle meldt geen schendingen.
De bestaande 912 verlopen APPWERKT-bewijzen blijven gemeld. Het afsluitlog
staat in `.review/settings-check-final.log`; er is niet gedeployd.

## Privékantoor: elf werkdelen met dezelfde Edge — 30 december 2026

`/apps/lifestyle.html` gebruikt nu de volledige DS-root voor Nu, Vooruit,
Zaken, Kantoor, Woning, Kring, Bezit, Reis, Veilig, Mandaat en Overzicht.
Lokale stijlblokken en legacybladen zijn verwijderd. De app-ingangen blijven
bereikbaar via een uitklapbare dienstenlijst. De werkdelen delen dunne
selectielijnen, thema's, leesbare veldlabels en één contextuele Edge.

Edge opent de bestaande werkdelen, het modelvrije statusoverzicht en de
invoer van een verzoek. Voorbereiden schrijft niets; de bestaande knoppen
en domeinserver blijven eigenaar van aanvragen, beslissingen en mandaten.
De route weigert een gast of een lid zonder passende toegang nog steeds.

Een verouderd antwoord na wisselen van werkdeel kan het actuele scherm niet
meer overschrijven. Dezelfde generatiecontrole beschermt foutmeldingen en
exportgegevens. Tijdens laden of na een bronfout wordt het oude exportmodel
gewist. Veldlabels zijn waar mogelijk met de bestaande veld-ID's verbonden.

Lokaal zijn **74/74 gerichte controles** geslaagd, zonder skips: DS-contract,
bureaudomein, modelvrij statusoverzicht, de bestaande conciergeketen en de
nieuwe schermketen. Na de laatste vormcorrectie is de uitgebreide browserketen
opnieuw geslaagd (**1/1**). Deze doorloopt alle elf werkdelen op
390/820/1440 pixels in licht, donker en bordeaux, RTL, 200% tekst bij het
verzoek, voorbereiding zonder mutatie, expliciete aanvraag en teruglezen,
bronfout, uitgestelde reactie en geweigerde toegang. Mobiele beelden van
Nu, Zaken en Mandaat zijn visueel bekeken. De conciergeproef gebruikt lokale
fixtures; dit bewijst geen uitvoering door een externe dienstverlener.

Stand: **315/330 productroutes aangesloten; 15 resteren**. Logs:
`.review/private-office-tests.log`, `.review/private-office-browser-final.log`,
`.review/private-office-ds.log`. Beelden: `.review/private-office-beelden/`.
EAP/Trust Anchor, onafhankelijke productiekwalificatie en de resterende
schermmigraties blijven open. Geen deployment.

Afsluiting: build en websitebeeldgeneratie geslaagd, DS-controle zonder
schendingen en **78/78 repositorycontroles geslaagd**. De bestaande 912
verlopen APPWERKT-bewijzen blijven gemeld. Afsluitlog:
`.review/private-office-check.log`; inventaris:
`.review/private-office-inventory.json`. Geen merge of deployment.

## Foundation-ingang: gezin, ontwikkeling en kring — 30 december 2026

`/apps/foundation/index.html` gebruikt nu de volledige DS-root en de gedeelde
Edge. Welkom, gezinslogin, de bestaande overeenkomst, Vandaag, Ontwikkeling,
Mijn kring en de rolgebonden appzoeker delen dezelfde typografie, fijne lijnen
en semantische kleuren. De eigen onderste navigatie is vervangen door gewone
sectietabs; de bestaande gezins- en berichtenbediening staat in een bereikbaar
uitklapvak en is ook vanuit Edge te openen. Er staat geen tekst onder het RTG-merk.

Edge opent de bestaande bronbediening. Navigeren en voorbereiden maken geen
gezin aan en tekenen geen overeenkomst. Invoer heeft toegankelijke namen,
fouten worden aangekondigd en de pincode bij gezinsaanmaak is afgeschermd.
De bestaande versiegebonden ondertekening en serverrechten zijn behouden.
Een storing bij leergegevens of persoonlijke banden levert een foutmelding
met een herhaalroute op, geen verzonnen lege lijst of nul leerdoelen.

Het bestaande profielgebonden hoofdbeeldslot `foundation/hoofd` is expliciet
behouden voor de nieuwe compositie. Hoofdfoto en sfeerbeeld hebben afzonderlijke
Edge-acties. Upload, bewaren, galerij, annuleren en wisselen van profiel zijn
getoetst via de bestaande server. Een ander profiel kan het bestand niet lezen
of gebruiken; het beeld wordt niet naar de ledenopslag verplaatst.

Lokale verificatie:

- 47 gerichte DS-, onboarding- en toestemmingscontroles geslaagd.
- De nieuwe browserketen slaagt voor ouder en kind: licht/donker/bordeaux,
  390/820/1440 pixels, RTL, 200% tekst, één Edge, alleen DS-presentatie,
  ongeldige login, echte gezins- en contractgegevens, appzoeken, rolgrenzen,
  leesfouten en herstel. Geen gezinsmutatie door de navigatieproef.
- De vijf leeftijdsingangen via Rahul, browsergeschiedenis, serverherstart
  en geforceerde servercrash slagen. De proef observeert nu het rechtstreeks
  zichtbare welkom, niet het vervallen desktop-uitklapvak `#reisoverzicht`.
- De bestaande browserproef voor gezinsfoto's slaagt inclusief profielisolatie.

Logs: `.review/foundation-home-tests.log` (47 controles groen; de oude
keuzeselector faalde daar nog), `.review/foundation-home-keuze.log` (herstelde
keuzeketen groen), `.review/foundation-home-browser-final.log` en
`.review/foundation-home-photos.log`. Mobiele beelden zijn visueel bekeken.

Stand: **316/330 productroutes aangesloten; 14 resteren**. Dit is geen
volledige platformkwalificatie. EAP/Trust Anchor, onafhankelijke beoordeling
en productievoorzieningen zijn niet opnieuw gekwalificeerd in deze schermbatch.

Afsluiting: build en websitebeeldgeneratie slagen; de DS-controle meldt geen
schendingen. De taalbewijsreeks slaagt met 27 controles, zonder claim dat alle
114 talen productiegekwalificeerd zijn. De definitieve repositorycontrole
slaagt **78/78** (`.review/foundation-home-check-final.log`). De bestaande
912 verlopen APPWERKT-bewijzen blijven zichtbaar. Geen merge of deployment.

## RTDocs en Office: dossier, besluit en zes editors — 30 december 2026

`office.html` gebruikt nu één DS-root voor het werkmoment, de documentlijst,
het levende dossier, besluitklaarheid, tekst, rekenblad, presentatie,
formulier, schets en bord. De drie centrale Office-componenten vervangen
beide lokale stijlblokken en de oude Office-, enterprise-, collaboratie- en
RTDocs-stijlbladen. Licht, donker en bordeaux komen uit de semantische tokens.
De desktopwerkruimte en bestaande documentcontrollers blijven behouden.

De vaste RTDocs-navigatie is een gewone sectienavigatie geworden; onderaan
blijft één Edge. Edge opent de bestaande documentstatus, samenwerking,
opmaak, versiehistorie, deel- en exportvoorbereiding. Sjablonen staan achter
één uitklapkeuze. In de editors zijn alleen de werkbalken van het actuele
documenttype zichtbaar. De oorspronkelijke hulpklassen zijn vervangen door
eigen Office-presentatieklassen. De bordkaarten en hun bewerkpaneel gebruiken
nu eveneens DS-klassen, semantische labelkleuren, leesbare velden en benoemde
bediening in plaats van samengestelde inline stijlattributen.

De zeven bestaande dialoogvensters gebruiken native modale focus en een
inactieve achtergrond. Sluiten en Escape volgen de bestaande sluitknoppen;
een onopgelost versieconflict wordt niet via Escape weggepoetst. Edge
voorbereiding deelt, exporteert of keurt geen document automatisch goed.
De bestaande serverrechten, classificatie, versiecontrole en autosave blijven
ongewijzigd eigenaar van uitvoering.

Een mislukte documentopvraag wordt niet meer als een lege werkruimte getoond.
De voorzijde toont een expliciete fout met opnieuw proberen en verwijdert
oude documentacties. Een dossier vereist ook een geslaagde versieopvraag;
ontbrekende historie verschijnt niet als nul eerdere versies. Bij een nieuwe
of mislukte dossieropvraag vervalt de oude besluitcontext. Een generatiecontrole
voorkomt dat een ouder dossierantwoord een nieuwere selectie overschrijft.

De laadgraaf herkent nu uitsluitend expliciet bewaakte, niet overschreven
CommonJS-imports als Node-afhankelijkheden; vrije of overschreven require-
bindingen blijven onbeslist. De rekenmotor gebruikt dezelfde CommonJS-grens
als zijn functies. Media- en downloadtoekenningen houden aantoonbare native
node-identiteiten. Er is geen laadgraafuitzondering toegevoegd.

Lokale verificatie:

- 156 gerichte controles voor rekenmotor, laadgraaf, DS-contract, documentmotor,
  workflowversies, atomair bewaren en borden zijn geslaagd. De zes bestaande
  RTDocs-structuurcontroles zijn na de laatste klassenwijziging opnieuw groen.
- De zeven interactieproeven slagen: de nieuwe DS-keten en zes bestaande
  bedieningstests, met bewaren, vertraagde autosave, oude lijstantwoorden,
  herladen, favorieten, gebaren, expliciet verwijderen en eigenaarsgrenzen.
- De DS-keten controleert 390/820/1440 pixels in drie thema's, RTL, 200% tekst,
  één Edge, de actieve stijl- en scriptbronnen, de zichtbaarheid van de juiste
  werkbalk, toetsenbordfocus, fout en herstel. Mobiele en desktopbeelden zijn
  visueel bekeken.

De eerste controle vond nog een oude hulpklasse; de oorspronkelijke
bedieningstests verwachtten daarnaast de vervangen adaptive-bar, ook als Edge
was ingeklapt. Deze afhankelijkheden zijn verwijderd. De aanrakingstest blijft
controleren dat de laatste actie boven de werkelijk zichtbare Edge bereikbaar is.

Stand: **317/330 productroutes aangesloten; 13 resteren**. Logs en beelden:
`.review/office-focused.log`, `.review/office-domain.log`,
`.review/office-board-unit.log`, `.review/office-structure-final.log`,
`.review/office-interaction-final.log` en `.review/office-beelden/`.
Dit is geen volledige platform- of EAP/Trust Anchor-kwalificatie.

Ook de zes aanvullende editorproeven slagen: rekenbladfuncties en grafiek,
XLSX-export/import met classificatie, formulier delen/invullen en uitslag,
schets bewaren/herladen, tekstbewerking, presentatie en versieherstel,
plus formulebouw op mobiel en desktop. Samen met de zeven interactieproeven
zijn dit **13 verschillende geslaagde browserproeven**, zonder skips.
De laatste DS-proef is opnieuw geslaagd na het expliciet behouden van wit
tekenpapier en zwart-op-witte afdrukken in het bordeauxthema.
Bewijs: `.review/office-editors-final.log` en
`.review/office-ds-browser-final.log`. Geen merge of deployment.

Afsluiting: de laatste DS-browserproef bewijst ook met een vastgehouden echt
antwoord dat een oud dossier de nieuwere selectie niet terugzet. Build en
websitebeeldgeneratie slagen; de DS-controle meldt geen schendingen.
De definitieve repositorycontrole slaagt **78/78**
(`.review/office-check-complete.log`). De bestaande 912 verlopen
APPWERKT-bewijzen blijven zichtbaar; onafhankelijke productie-, EAP- en
Trust Anchor-kwalificatie zijn hiermee niet afgerond.

## Wereld: actuele context en bevestigde privacy — 30 december 2026

Voor de resterende migratie van `/apps/wereld.html` zijn de bestaande
gebruikersketens aangescherpt. Een vertraagd zoekantwoord kan gewijzigde invoer
niet meer overschrijven. Een profielantwoord dat na een andere schermkeuze
binnenkomt, opent het profiel niet alsnog. Nieuwe wereld-/lenscontext wist de
oude feed tijdens laden; een onvolledig antwoord wordt een herstelbare fout,
geen lege of oude wereld.

Een privacykeuze is tijdens opslag geblokkeerd. Bij een verloren of mislukt
antwoord leest het scherm de werkelijke zichtbaarheid terug zonder de mutatie
opnieuw te versturen. Als ook die controle niet lukt, blijft het veld geblokkeerd
zonder een onbevestigde waarde als geldende keuze te tonen. Opnieuw openen leest
de servertoestand. De centrale foutmelding is toegankelijk als `role="alert"`.

Bewijs: `test/wereld-context.e2e.js` gebruikt een echte lokale ledenidentiteit,
Edge-bediening, serveropslag en teruglezing. De proef houdt echte antwoorden
vast, verliest een antwoord na daadwerkelijke opslag, simuleert bronuitval en
controleert herstel na herladen. Samen met de twee bestaande proeven in
`test/wereldlaag.e2e.js` slagen **3/3 browserproeven**, zonder skips.
De profiel-, wereldlaag- en vermogenstests slagen **39/39**.
Logs: `.review/wereld-context-browsers-final.log` en
`.review/wereld-context-domain.log`. Build en websitebeeldcontrole slagen.

Dit is een gedragsmatige afrondingsstap, geen nieuwe DS-migratie: de stand blijft
**317/330 productroutes; 13 resterend**. De bestaande stijlen van Wereld moeten
nog naar de centrale DS-componenten. EAP/Trust Anchor-productiekwalificatie en
publicatie zijn niet met deze controles afgerond.

Afsluiting: de eerste repositorycontrole vond één nieuwe melding buiten de
vertaalsleutels. De melding en nieuwe herstelteksten gebruiken nu de bestaande
taalvoorziening. De context-browserproef slaagt opnieuw; de definitieve
repositorycontrole slaagt **78/78** (`.review/wereld-context-check-final.log`).
De 912 verlopen APPWERKT-bewijzen blijven open. Geen merge of deployment.

## Wereld en Saloon op het centrale DS — 30 december 2026

`/apps/wereld.html` gebruikt nu uitsluitend de DS-root en eigen component
`wereld-feed`. Het lokale stijlblok en de uniforme, UI-, wereldhome-,
feed-, Saloon- en Heritage-stijllagen zijn uit deze route verwijderd.
De bestaande desktopruntime blijft behouden. Feed, zoeken, privacyprofiel,
bronkeuzes, publicatiedialoog, reacties en artikellezer delen dezelfde
semantische kleuren, typografie, haarlijnen en responsieve indeling.
Fotografie blijft broninhoud; een voorbeeldbericht blijft als voorbeeld gemarkeerd.

De verborgen oude navigatie blijft alleen bronbediening. Eén echte DS-Edge
opent momenten, netwerk, profiel, Saloon-voorkeuren, delen, agenda en de
actuele artikelhandelingen. Publicatie gebeurt pas met de bronknop in het
native dialoog. Bronrechten, postpubliek, bewaarstatus, servervoorkeuren,
redactionele publicaties en de herstelcontroles uit de vorige batch blijven
bij hun bestaande eigenaren. Het openen van de voorbereiding plaatst niets.

De nieuwe browserproef `test/wereld-ds.e2e.js` gebruikt een echte lokale
ledenidentiteit en publiceert een privébericht via de bronbediening.
Het bericht blijft na herladen in de gekozen zoekselectie vindbaar.
Feed, netwerk en profiel worden gemeten in drie thema's op 390/820/1440 pixels,
met RTL, vergrote tekst, modale focus en precies één DS-Edge.
Mobiele profielweergave en desktopinhoud zijn visueel gecontroleerd.
De bestaande bedieningstoetsen volgen nu de DS-Edge in plaats van de
verwijderde legacybalk; bronhandelingen, toegangscontroles en herstelproeven
blijven behouden.

Validatie: zeven browserproeven zonder skips, 49 gerichte domeintests en
10 wereldidentiteitscontroles geslaagd. De DS-keten is na de laatste
vertaalsleutels opnieuw geslaagd; de proef wacht op de afgeronde feedverversing
voordat hij een zoekopdracht invoert. De wereldidentiteitstoets controleert
nu de expliciete wereld op alle zes bureaus, inclusief eventuele tegenspraak
met een overgebleven legacyattribuut.
Build, websitebeelden, DS-controle en alle 78 repositorycontroles slagen.
Bewijs: `.review/wereld-ds-all-browsers.log`, `.review/wereld-ds-domain.log`,
`.review/wereld-ds-identity-final.log` en `.review/wereld-ds-check-final.log`.
Er zijn nu 318 van 330 HTML-productroutes aangesloten; 12 resteren.
De 912 verlopen APPWERKT-bewijzen blijven open. Geen volledige platform-,
EAP- of Trust Anchor-kwalificatie, merge of deployment in deze batch.

## Studio Pro op het centrale DS — 30 december 2026

`/apps/klankwerk.html` gebruikt de DS-root en component `studio` voor de
stukkenlijst, arrangementen, notenrol, vorm, mastering, samenwerking, uitgave
en export. Twee lokale stijlblokken en de legacy Studio Pro-, uniforme-, UI-,
iOS- en Heritage-bladen zijn uit de route verwijderd. De werkruimteruntime,
editor, bronrechten en bestaande instrumenten blijven behouden. De vormproef
maakt een leeg eigen stuk; hij vraagt geen muziekvoorstel en speelt niets af.
De bestaande instrumentproef blijft daarnaast de werkelijke editor en export
controleren.

De bestaande deelmenu-owner levert alle onderdelen aan één DS-Edge.
Beginacties zijn beschikbaar op de lijst; transport, bewaren en undo/redo
volgen het geopende stuk en de echte disabled-status. De kop bevat geen tweede
bedieningsbalk. Voorbereiden, navigeren en het openen van exportopties voeren
geen opslag, uitnodiging of publicatie uit.

Ook de opslagmelding is gecorrigeerd: de sneltoets toont alleen `Bewaard`
wanneer de bron een compleet resultaat voor hetzelfde stuk teruggeeft.
Bij een verloren of onvolledig antwoord blijven de lokale wijzigingen
beschikbaar en verschijnt `Opslaan is nog niet bevestigd`. De fout staat
buiten de wisselende deelpanelen en blijft dus zichtbaar. Er volgt geen
automatische herhaling. De browserproef laat de server echt opslaan, breekt
alleen het antwoord af en leest na herladen de opgeslagen mastering terug.

Twee browserketens en 26 gerichte domeintests slagen, zonder skips. De DS-proef
meet de lijst en vier werkpanelen in drie thema's op 390/820/1440 pixels,
RTL en vergrote tekst. Gasttoegang, één Edge, bewaren, herladen en de verloren
bevestiging zijn meegenomen. Mobiele bediening en desktopmastering zijn
visueel gecontroleerd. Build en websitebeeldcontrole slagen.
Bewijs: `.review/studio-ds-browser-final.log`, `.review/studio-ds-domain.log`,
`.review/studio-ds-build.log`. Het contract telt 319/330 productroutes;
11 blijven over. EAP/Trust Anchor en platformkwalificatie zijn hiermee niet
afgerond. De 912 verlopen APPWERKT-bewijzen blijven open.

Een geweigerde opslag is eveneens getoetst: na een nieuwe expliciete
bewaaractie en een geldig bronantwoord verdwijnt de oude foutmelding.
De publicatieketen gaat evenmin verder na een onbevestigde voorafgaande opslag:
de bron geeft geen `uitgeven`-verzoek af als die opslag wordt geweigerd.

De definitieve repositorycontrole slaagt: 78/78. Zie
`.review/studio-ds-check-final.log`; de controle is uitgevoerd na de laatste
wijziging aan de publicatievoorwaarde. Dit is lokale validatie, geen releasekwalificatie.

## Sound en Media op het centrale DS — 30 december 2026

`/apps/muziek.html` en `/apps/media.html` laden uitsluitend de centrale DS-root
naast de lettertypen. Drie lokale stijlblokken en de legacybladen zijn uit deze
twee routes verwijderd. De werkruimteruntime, catalogus, bestandsspeler,
luistertickets, editor en exportmotor behouden hun eigenaarschap. **321/330
productroutes** zijn aangesloten; **9** resteren. De drie DS-voorbeeldbronnen
vallen buiten deze producttelling. De ratel telt nog negen routes met lokale
stijlblokken.

Sound deelt, luistert en pauzeert via echte bronhandelingen in Edge. De nieuwe
vormgeving omvat stations, zoeken, de makersfeed, het publicatieformulier,
samen luisteren, wachtrij en speler. Een onvolledig publicatieantwoord wist
het concept niet en geeft geen succesmelding. Een werkelijk opgeslagen upload
waarvan het antwoord verloren gaat verschijnt na herladen eenmaal in de feed;
het scherm verstuurt daarbij geen nieuwe upload. Serverweigering van een
luisterticket start geen audio. Dit is geen volledige EAP-kwalificatie van de
muziekpublicatie of bewijs van universele idempotentie.

Media gebruikt dezelfde vormtaal voor collectie, lijsten, bibliotheek,
makersbord en alle vijf lokale productiegereedschappen. Edge bedient nieuwe
productie, sluiten, undo/redo en de bestaande export-/bewaaracties. De
werkbank reageert op de beschikbare containerbreedte, ook binnen de bestaande
desktop. Actieve tabbladen hebben een fijne accentlijn. Details en
releasecontrole zijn native modale dialogen met focusbehoud. De ongekoppelde
knop ‘Controle starten’ is vervangen door een expliciete melding: deze ruimte
geeft geen publicatietoestemming. Er is geen nieuwe release-engine gebouwd.

Lokale verificatie:

- Zes browserketens slagen zonder skips: beide nieuwe DS-proeven, bestaand
  publiceren/luisteren/waarderen, Media-lijsten, een laat luisterticket na Stop,
  en echte foto- en video-export. Foto's en stille audiobestanden zijn lokale
  fixtures; er is geen externe muziekbibliotheek opgehaald.
- De DS-proeven meten Licht/Donker/Bordeaux op 390/820/1440 pixels, RTL,
  200% tekst, één Edge en uitsluitend DS-bladen. De laatste container- en
  tabverfijning heeft daarnaast opnieuw de Media-browserproef doorstaan.
- 26 Sound-domeintests en 72 Media-domein-/contracttests slagen zonder skips.
  De oude broncontrole die het legacyblad verplichtte is vervangen door de
  centrale DS-aansluiting; de overige domeineisen blijven behouden.
- Mobiele collectie, eigen werk, productie en desktopindeling zijn visueel
  bekeken. Een echte desktopcontainer blijft in de bestaande werkruimteschil.

Bewijs: `.review/sound-media-ds-browser-final.log`,
`.review/media-ds-layout-final.log`, `.review/sound-ds-domain.log`,
`.review/media-ds-domain-final.log` en `.review/sound-media-ds-scan-final.log`.
De volledige repositorytestsuite, onafhankelijke EAP/Trust Anchor-beoordeling,
staging en productieacceptatie zijn hiermee niet afgerond. Geen merge of
deployment.

De definitieve build, websitebeeldcontrole, DS-controle en alle 78
repositorycontroles slagen. Logs: `.review/sound-media-ds-build-final.log`,
`.review/sound-media-ds-images-final.log` en
`.review/sound-media-ds-check-final.log`. De 912 verlopen APPWERKT-bewijzen
blijven open; deze lokale batch maakt ze niet opnieuw geldig.

## Sociaal en De Salon op het centrale DS — 30 december 2026

`/apps/sociaal.html` en `/apps/salon.html` laden uitsluitend de centrale
DS-root. De productinventaris staat op **323/330 routes; 7 resteren**. Drie
DS-voorbeelden blijven buiten de producttelling. Drie lokale stijlblokken
zijn verwijderd; de vormgeving leeft in twee afgebakende DS-componenten.

Sociaal omvat het overzicht, filters, kring, tijdlijn, bronobjecten en de vier
contextpanelen Overzicht, Voorkeuren, Rahul en Geschiedenis. Het contextpaneel
is een native modaal venster met focusbegrenzing en Escape. De bestaande
contextdeclaratie blijft eigenaar: een Edge-tik loopt eenmaal door het
actieregister; een verhinderde handeling krijgt geen tweede bronknop die de
blokkade omzeilt. Herladen maakt de declaratie opnieuw beschikbaar. De
technische grafiek en statusstrook worden niet als tweede systeemrand getoond.

De Salon behoudt Feed, Ontdekken, Plaatsen, Bewaard, Inzicht en Mijn profiel,
plus archief en reacties. De tabbladen en actuele formulierhandelingen zijn
via Edge bereikbaar. De broncontrollers blijven eigenaar van publicatie,
zichtbaarheid, media-upload, ondertitels, archivering en herstel. De eventuele
Rahul-invoer staat in de documentstroom. Het eerste bezoek houdt zijn eigen
inhoud zonder een dubbele introductiekop. Dit is een schermmigratie, geen
nieuwe EAP-aansluiting of kwalificatie van sociale publicaties.

Lokale gebruikersproeven:

- Zes browserketens slagen samen, zonder skips: Sociaal DS, contextregister en
  blokkade, bronobjectpaneel, Salon DS, bestaande foto-/videopublicatie en
  reacties, en echt archiveren/bewaren/terugdraaien via gebaren.
- Beide DS-proeven meten Licht/Donker/Bordeaux op 390/820/1440 pixels, RTL,
  vergrote tekst, één Edge en uitsluitend DS-bladen. De extra Salon-proef
  controleert ook het gastscherm: aanmelden blijft nodig om te plaatsen.
- De sociale domein-/contractreeks slaagt met 79 controles; de Salon-reeks met
  40 controles. Deze reeksen overlappen en worden niet opgeteld.
- De objectproef gebruikt een echte kring en bijeenkomst. De Salon-proef
  publiceert expliciet via de bronroute; voorbereiden en herladen plaatsen
  niets opnieuw. Bestaande foto-/videoproeven gebruiken lokale fixtures.

Bewijs: `.review/sociale-schermen-browser-final.log`,
`.review/salon-ds-guest-final.log`, `.review/sociaal-ds-domain.log` en
`.review/salon-ds-domain.log`. Mobiele feeds, contextvoorkeuren en eerste bezoek
zijn visueel beoordeeld. De oorspronkelijke EAP/Trust Anchor-afsluitcriteria,
volledige platformkwalificatie, CI/staging en onafhankelijke beoordeling
blijven open. Geen merge of deployment.

De definitieve build, websitebeeldcontrole en DS-controle slagen; de
repositorycontrole meldt alle 78 controles in orde. De taalbewijsreeks slaagt
met 27 controles en houdt volledige productiepariteit expliciet onwaar.
De contextdialoog is aanvullend getest op één toegankelijke dialoognaam en
focusbegrenzing; beide sociale browserproeven slagen opnieuw. Logs:
`.review/sociale-schermen-build-final.log`,
`.review/sociale-schermen-beelden-final.log`,
`.review/sociale-schermen-check-final.log`, `.review/sociale-schermen-taal.log`
en `.review/sociaal-ds-dialog-final.log`. De 912 verlopen APPWERKT-bewijzen
blijven zichtbaar en zijn niet door deze schermcontrole gekwalificeerd.


## Definitieve Edge-werkruimte — 30 december 2026

Uitvoering op `design/rtg-edge-definitief`, vanaf PR #821
(`d518a77d2d3080697a1adf1a98e3b6d44ae2f26d`). Deze werkboom bevat niet alle
latere wijzigingen van main. De eerdere TravelOS-proef in de andere werkboom
is behouden. Er is niet gemerged of gedeployed.

De [goedgekeurde beelden](ontwerp/edge-definitief/ONTWERPBESLUIT.md) liggen nu
naast de bron; ONTWERPSYSTEEM.md §9 legt hun plaats in de centrale vormtaal vast.
De Edge opent vanuit geschilderde lippen, die in de werkruimte verdwijnen.
Desktop toont widgets en gesprekken naast elkaar. Op mobiel staan de widgets
boven het gesprek en maken ze tijdens tekstinvoer ruimte. Meldingen blijven
onderaan bij Edge. Menu ontsluit de bestaande navigatie en bronacties.

De widgetkeuze gebruikt de bestaande catalogus en widgetowners; de Action
Broker blijft de uitvoeringsweg. Een echte taak afvinken wordt via de bestaande
notitieroute bewaard. Een bewerkingsactie opent het bestaande appformulier;
inklappen bewaart dit levende formulier met zijn invoer. Foundation-contacten
houden hun eigen omgeving. Het bestaande Rahul-gesprek, zijn context en
akkoordbediening worden in de werkruimte geplaatst; er is geen tweede
beslismotor. Een mislukte vraag bewaart de invoer. Accountwissels verwijderen
de zichtbare concepten, werkstukken en widgetcallbacks van de vorige sessie.
Contactgesprekken worden niet door deze aansluiting naar Rahul gekopieerd.

Gemeten op de lokale bouw:

- 51 gerichte controles slagen, zonder skips: Edge-browsers op 390/1440,
  guesttoegang, echte taakmutatie, behoud van concept en werkstuk,
  Rahul-overdracht/foutafhandeling, accountwisseling, widget-sessiegrenzen,
  Notities-regressie, shelllaadvolgorde, appmenu en Edge-continuïteit.
- De mobiele invoer blijft binnen een venster van 320 × 568 in RTL. Dit is
  een Chromium-vensterproef, geen meting van een echt iPhone-toetsenbord.
- De build slaagt. Drie publieke appbeelden zijn opnieuw uit de echte app
  vastgelegd. De taalbewijsrun slaagt, met haar eigen expliciete beperkingen.
- Beelden van de werkende Edge zijn visueel bekeken. Logs en screenshots
  staan in de werkmap `../design-review/` (onder andere `edge-final.log`,
  `edge-build.log`, `edge-websitebeelden.log` en `gebouwd/`).

De producttelling blijft **323/330 routes; zeven resteren**: app, kantoren,
leverancier, magnaat, personeel, spelen en werkruimte. Deze Edge-batch is geen
migratie of kwalificatie van die zeven schermen. De genoemde 114 applicaties
uit het strategievoorstel zijn geen geverifieerde telling uit deze meting.

Nog niet opgeleverd: duurzame widgetvoorkeuren, synchronisatie tussen
toestellen, automatische contextuele widgetselectie, Rahul-bijlagen, volledige
bel-/videoketens binnen Edge en brede apparaat-/contrastacceptatie. De lokaal
behouden invoer is geen cross-devicecontinuïteit. De bestaande AI-vrije modus
meldt eerlijk dat vrije uitvoering niet beschikbaar is. De 912 verlopen
APPWERKT-bewijzen, volledige platformkwalificatie, remote CI en staging blijven
open. Deze batch levert geen releaseclaim.

De afsluitende repositorycontrole slaagt: alle 78 controles in orde. De
DS-controle meldt geen schendingen en 323 gemigreerde schermen. Logs:
`../design-review/edge-check-final.log` en `../design-review/edge-ds-final.log`.
Deze statische controles veranderen de hierboven genoemde open scope niet.

## Laatste zeven hosts — 30 december 2026

De volledige broninventaris omvat nu **330 van 330 productieschermen** op de
centrale DS-root. Spelen, Werkruimte, Magnaat, Personeel, de ledenapp, Kantoren
en Leverancier zijn toegevoegd aan `public/ds/contract.json`, elk met een
uitvoerbare browserproef. Hun oude stylesheetketens en inline stijlblokken zijn
vervangen door componenten in `public/ds`. De ontwerpnorm is voor deze zeven
hosts aangescherpt; er zijn geen uitzonderingen toegevoegd.

De bestaande eigenaren blijven verantwoordelijk voor sessies, rechten,
opslag, opdrachten en betalingen. De ledenapp opent met de vier fotografische
werelden. De persoonlijke werkruimte opent vanuit Edge; de lippen blijven de
gesloten standaardingang. Werkruimte bewaart bestaande iframe-identiteiten bij
indelen en verslepen. De personeelswerkplek behoudt persoonlijke aanmelding,
teamuitnodiging en werkgevercontext. De leveranciersorder en reisprogramma's
lopen door dezelfde bestaande serverroutes.

Deze omzetting controleert bron- en laaddekking voor alle 330 schermen. De
nieuwe visuele proeven dekken de zeven hosts op desktop en telefoon; dat is
geen nieuwe visuele beoordeling van alle 330 schermen. De proeven omvatten
licht, donker, bordeaux, rechts-naar-linksweergave en dubbele tekstgrootte waar
van toepassing. Aanmelden is opnieuw beproefd met alle 114 taalkeuzes,
behoud van invoer en akkoord, en afwijzing van een verouderde overeenkomst.
De taalrapporten blijven expliciet: geen volledige productiekwalificatie voor
114 vertalingen.

Lokale schermafbeeldingen staan in `../design-review/schermen/`. De gerichte
ketens dekken daarnaast leveranciersorders, reisprogramma opslaan/publiceren/
intrekken, werkruimte-overdracht en framebehoud, Magnaat-scenario's, de
personeelsingang, Rahul-concepten en veilig weergeven van chatberichten.
Remote CI, de volledige platformmeting, performancekwalificatie en staging
blijven afzonderlijke releasevoorwaarden. PR #852 blijft een concept; deze
omzetting is geen merge, deployment of productieacceptatie.

# Van het Edge-atelier naar alle RTG-schermen

Besluit van 30 december 2026: de [verfijnde referentie](atelier-verfijnd-referentie.png) is leidend voor Edge. De overige schermen krijgen dezelfde materialen, hiërarchie en bediening, met een compositie die bij hun taak past. Dit plan voert die overige schermmigratie nog niet uit.

## Bereik en nulmeting

De bronmeting via `scripts/ontwerpsysteem.js` omvat 330 technisch gemigreerde documenten: **317 appschermen en 13 publieke documenten**. Technisch gemigreerd betekent dat zij het centrale DS laden en de migratievoorwaarden halen; het betekent niet dat hun compositie volwassen is of hun functies volledig zijn gekwalificeerd.

[SCHERMMIGRATIE.csv](SCHERMMIGRATIE.csv) bevat elk van die 330 bronpaden, de expliciet gedeclareerde wereld en het schermtype, een voorgestelde uitvoeringsgolf en velden voor voor/na-beelden, gedragstoets en reviewcommit. De status staat bewust op ‘niet visueel beoordeeld’. Edge is een gedeelde systeemlaag, geen extra afgerond appscherm in deze lijst.

De bron bevat bij 78 documenten geen expliciet `data-ds-schermtype`; dat kan ook via bestaande shelllogica worden bepaald. Golf 0 controleert daarom de daadwerkelijke uitvoering en legt de bedoelde familie vast. Een ontbrekend attribuut wordt niet automatisch een nieuw schermtype. Van de 330 brondeclaraties zijn 143 taak, 61 collectie, 23 status, 14 canvas, 6 detail, 3 gesprek en 2 cover. Werelden en beschikbaarheid worden gecontroleerd tegen de catalogus, `SCHERMEIGENAAR.json` en de autorisatie van de betreffende app; de bestandsnaam alleen bewijst geen eigenaar.

De 13 publieke documenten blijven zichtbaar in de inventaris, maar krijgen een afzonderlijke laatste golf: hun redactionele en commerciële taak vraagt een andere compositie dan het persoonlijke werkblad. Schermen achter een toegangspoort worden met bevoegde testaccounts beoordeeld; geen rechten verruimen om een screenshot te kunnen maken.

## Ontwerpcontract

1. **Eén hiërarchie.** Eén paginatitel, één zichtbare hoofdhandeling per taakcontext. De rest krijgt een lagere visuele nadruk. Geen dubbele bewaaracties voor dezelfde gegevens.
2. **Drie volwaardige thema’s.** Licht, donker en bordeaux delen dezelfde semantische rollen. Ivoor is het primaire werkvlak; secundaire panelen kunnen de omgevingskleur volgen. Functionele status blijft onafhankelijk van het thema en krijgt altijd tekst of een symbool naast kleur.
3. **Vaste materialen.** Bodoni Moda voor redactionele koppen; Inter voor inhoud en bediening. Rechte of vrijwel rechte inhoudspanelen via `--ds-radius-beeld`; afgeronde systeemlagen via `--ds-radius-systeem`. Fijne lijnen en spaarzaam metaalaccent. Geen eigen routepaletten, fonts of losse stijlbladen.
4. **Dichtheid is een gebruikerskeuze.** Ruim, Gebalanceerd en Compact wijzigen ruimte en compositie, niet rechten, betekenis of opgeslagen gegevens. Geen kleiner wordende leesletters of klikdoelen. In Edge blijft compact bij twee comfortabele kolommen op de geteste desktopbreedte. Tabellen en canvassen krijgen eigen passende dichtheidsregels.
5. **Minder werk voor de gebruiker.** Bestaande waarden voorinvullen, geldige keuzes beperken tot de actuele context, invoer behouden, fouten bij het juiste veld tonen en herstel direct aanbieden. Automatisch bewaren alleen waar de eigenaar dat ondersteunt én een echte opslagbevestiging levert.
6. **Bediening heeft herkenbare toestanden.** Normaal, hover, focus, geselecteerd, uitgeschakeld, bezig, gelukt en mislukt. Zichtbare veldlabels; geen placeholder als enige label. Primaire acties blijven zichtbaar; zeldzame widgetindelingsacties mogen in een toetsenbordbedienbaar optiemenu.
7. **Kunst heeft een duidelijke plek.** Kunst is geïntegreerd in het materiaal of in een bewuste redactionele uitsnede. Geen los miniatuur naast elke titel; bediening en tekst blijven leesbaar. Fotografie ondersteunt een echte bestemming of documentinhoud en mag geen beschikbaarheid suggereren. Geen illustraties als opvulling van lege registers.
8. **Rahul en Edge delen de context expliciet.** Een scherm blijft eigenaar van zijn gegevens, wijzigingen en rechten. De huidige Edge deelt gekozen appnamen en toelichting, geen complete dossiers. Een rijkere objectoverdracht krijgt een zichtbaar bronobject, scope, handeling en bevestiging; dat is afzonderlijk productwerk.
9. **Echte inhoud bepaalt de vorm.** Ontwerp en test met lege, geladen, gedeeltelijke en lange inhoud; geen successtatus uit een mockup kopiëren. Een reisvoorstel is geen bevestigde boeking. Een mislukte opslag is geen groene melding.

Deze afspraken worden geïmplementeerd in de bestaande tokens, componenten en zeven schermfamilies onder `public/ds/`. Geen tweede design systeem en geen globale CSS-laag die ongelezen schermen overschrijft.

## Samenwerking tussen een normaal scherm en Edge

De vier aanvullende gebruikersreferenties verduidelijken de gewenste toestanden:

| Referentie | Patroon | Werkende grens |
|---|---|---|
| [Zelfstandig reisscherm](travel-zelfstandig-referentie.jpg) | Ivoren detailpagina, redactionele kop en beeld, programma links en aanvullende gegevens rechts. Edge als kleine ingang. | De pagina bezit haar reis, tabs, boekingen en documenten. Geen verplicht dashboard voor een eenvoudige taak. |
| [Reisscherm met Edge ernaast](travel-edge-zijpaneel-referentie.jpg) | Hetzelfde detail met een compact ondersteunend zijpaneel. | Beschikbare breedte herschikt de pagina; geen bedekte hoofdactie of tweede bronkopie. Gekozen context heeft een zichtbare scope. |
| [TravelOS-werkruimte met balk](travel-werkruimte-balk-referentie.jpg) | Werkbladen en detailinspecteur voor complexer werk; een rustige Edge-balk onderaan. | Een reisinspecteur is domeininhoud, geen vervangen Rahul-gesprek. Context en rollen blijven gescheiden. |
| [Mobiel widgetblad](edge-mobiel-widgetblad-referentie.jpg) | Eén kolom, lichte hoofdwidgets, donkere ondersteunende widgets, werelden bereikbaar en gesprekbediening onderaan. | Klikdoelen, toetsenbordruimte, scrollpositie en onafgemaakte invoer blijven behouden. |

Deze beelden zijn ontwerpcontracten voor golf 1, geen bewijs dat hun reisfuncties,
meldingen of reserveringen al bestaan. Vooral het restaurantvoorstel in het
zijpaneel mag alleen verschijnen als gegevens, toestemming en een werkelijke
boekingsmogelijkheid dat dragen; geen automatische reserveringsbelofte.

De vier bestaande Edge-standen blijven één gedeelde gesprekseigenaar gebruiken.
De routeovergang wordt per pilot getest: normaal scherm → Edge-zijpaneel → balk →
volledige werkruimte → terug, zonder verlies van invoer, geselecteerde reis of
scrollpositie. Een link vanuit een widget opent het bestaande bronobject bij zijn
eigenaar. Een dossiertekst wordt niet stilzwijgend context voor Rahul.

De beelden tonen zowel bordeauxwerkruimten als lichte normale schermen. Dat is een
bewuste combinatie van rollen, geen opdracht alle pagina’s bordeaux te maken.
Licht/donker/bordeaux moeten met dezelfde gegevens en componenten werken. De
specifieke TravelOS-detailcompositie en compacte mobiele gesprekstrip worden in
golf 1 uitgewerkt; deze Edge-commit verklaart ze niet al voltooid.

## Zeven families

| Familie | Compositie | Eerste proef | Belangrijkste bewijs |
|---|---|---|---|
| Cover | Eén redactioneel beeld, korte introductie, volgende stap | Reizen | Doorgang naar echte collectie; beeld drukt bediening niet weg |
| Collectie | Compacte kop, zoeken/filteren, leesbare rijen of kaarten, detail naast inhoud waar passend | Bestanden, Notities | Filter- en scrollpositie blijven behouden; lege resultaten en lange namen |
| Taak | Duidelijke aanleiding, gegroepeerde velden, samenvatting, één afrondactie | Agenda, daarna personeels-/leverancierswerk | Valideren, opslaan, herladen, fout en herstel met dezelfde eigenaar |
| Detail | Titel/status, hoofdgegevens, contextuele acties, bijlagen/geschiedenis op verzoek | Reisboek | Werkelijke status, bron en bevoegdheden; terugkeer naar collectie |
| Gesprek | Gesprekspartner bovenaan, context zichtbaar, geschiedenis, vaste composer | Berichten/RTmail voor zover bronclassificatie past | Conceptbehoud, wisselen, verzenden en mislukken zonder berichtverlies |
| Canvas | Werkvlak voorop; compacte instrumenten en optionele inspecteur | Werkruimte en kaarten | Pan/zoom/indeling, toetsenbordalternatief en behoud van objectidentiteit |
| Status | Heldere uitkomst, oorzaak, vervolgstap en eventueel bewijs | Een bestaande bevestigings-/herstelflow uit de inventaris | Gelukt, gedeeltelijk, fout en toegang geweigerd blijven onderscheiden |

Proefnamen zijn startpunten. Golf 0 controleert hun daadwerkelijke schermfamilie en benoemt dynamische tabs, overlays en toestanden: één HTML-document kan meerdere taken bevatten.

## Uitvoering in vier golven

### Golf 0 — inventaris en meetlat

- Geef ieder appscherm een eigenaar, gevalideerde familie en hoofdtaak. Los de 78 onduidelijke bronclassificaties op; bewaar de eerdere telling als nulmeting.
- Maak voor iedere hoofdtaak een korte routekaart: ingang → besluiten/invoer → afronding → herstel. Noteer aantal vereiste handelingen en overbodige herhaling.
- Maak voor/na-beelden met dezelfde testgegevens. Leg desktop, mobiel, thema, rol en gekozen dichtheid vast.
- Zet de goedgekeurde Edge-regels om in herbruikbare componentcontracten: pagina-/sectiekop, werkpaneel, actierij, formuliergroep, registerrij, lege/fouttoestand, selectie en optiemenu.
- Uitgang: elke route staat in de matrix; geen onbewezen ‘klaar’-status. Er is per familie één gekozen proef.

### Golf 1 — acht samenhangende proeven

Begin met Agenda, Notities, Bestanden, Reisboek, Reizen, Berichten, RTmail en Werkruimte. Deze routes verbinden het dagelijkse werk met Edge en Rahul. Controleer in de inventaris of elke genoemde ingang bestaat; een afwijkende naam wordt gekoppeld aan de bestaande eigenaar, geen nieuwe app aangemaakt.

Werk per kleine PR of afzonderlijke commit: component → één scherm → werkende keten → beelden → review. Verwijder daarna alleen de vervangen componentregels. Hanteer eerst dezelfde taakinhoud en API’s. Een vereenvoudiging van een juridische, financiële of toegangsbeslissing vereist inhoudelijke beoordeling en is geen stylingwijziging.

Uitgang: de acht proeven zijn visueel en functioneel beoordeeld; de componenten bewijzen dat zij ook lange en lege inhoud aankunnen. Geen uitrol naar honderden schermen op basis van alleen de Edge-screenshot.

### Golf 2 — alle overige appschermen per familie

Volgorde: taak- en collectieschermen in de lanceerbare kern (TravelOS, WorkOS, RTG Pass), daarna detail/gesprek/status, vervolgens gespecialiseerde canvassen en de overige LivingOS-/FoundationOS-apps. Gebruik de CSV om per familie en wereld afgebakende batches van circa 5–10 routes te vormen. Kleine complexe batches mogen minder routes bevatten.

Elke batch heeft dezelfde checklist, een broncommit en een terugdraaibare wijziging. De schermen behouden hun domeinlogica, rolgrenzen en opslag. Neem mobiele, lege en fouttoestanden meteen mee; niet als latere poetsronde. Een gedeelde componentwijziging wordt ook getest op ten minste één al gemigreerde route uit een andere familie.

Uitgang: alle 317 appdocumenten hebben een ingevulde reviewstatus, eigenaar, beelden en gekoppelde gedragstoets. Dynamische deeltoestanden zijn aantoonbaar meegenomen. Open uitzonderingen blijven expliciet in de matrix.

### Golf 3 — publieke routes en platformkwalificatie

Breng de 13 publieke documenten naar dezelfde typografie, materialen en actietaal, met hun eigen redactionele compositie. Daarna volgen routebereik, toegankelijkheid, prestaties, remote CI en staging voor één exacte kandidaat. De lokale designcontrole of een reeks screenshots vervangt deze releasepoorten niet.

## Mobiel is een eigen compositie

De laatste verfijningsronde is leidend: een enkele headerregel, weergavekeuzes en
indeling bewaren achter de drie puntjes, compacte agenda met dominant tijdstip en
uitgelijnde afspraakgegevens, subtiele champagneaccenten en blijvende ondernavigatie
met lijniconen en tekst. De mobiele Edge-widgets krijgen een centraal 8px-hoektoken.
De gewone schermfamilies houden hun eigen bestaande geometrie totdat hun pilot is
beoordeeld; dit is geen globale afronding van alle panelen.

De vaste onderste navigatie mag niet verdwijnen door meer inhoud, een geopende
widget of het wisselen van wereld. Compact wordt gemeten aan werkelijk gewonnen
ruimte, met dezelfde inhoud, lettergrootte en bereikbare acties. Desktopkolommen
worden niet naar een smalle telefoon geperst.

## Klaar per scherm betekent

- Voor/na gecontroleerd op 390px mobiel en een desktopbreedte; ook 320px en 200% zoom voor reflow van normale taakschermen. Tabellen/canvassen mogen een expliciet bedienbaar eigen scrollvlak gebruiken.
- Alle drie thema’s en dichtheden leesbaar; gewone tekst minimaal 4,5:1 en grote tekst en noodzakelijke bedieningsgrenzen minimaal 3:1. Focus zichtbaar; betekenis nooit alleen in kleur.
- Toetsenbordpad en focus na openen/sluiten werken; belangrijke klikdoelen minimaal 44px. Reduced motion en RTL gecontroleerd.
- De echte hoofdhandeling werkt, inclusief opslag en herladen waar relevant; laden, lege inhoud, geen toegang, fout/herstel en lange tekst zijn beoordeeld.
- Aantal vereiste handelingen voor de hoofdtaak stijgt niet zonder vastgelegde reden. Dubbele invoer en dubbele acties zijn verwijderd waar de eigenaar dit ondersteunt.
- Bestaande sessie-, rollen-, consent- en domeingrenzen blijven intact. Geen fictieve data, stilte bij een mislukte opslag of automatisch doorgestuurde persoonlijke context.
- `ontwerpsysteem:controle`, build, gerichte gedragstests en repositorycontroles slagen. Reviewbeelden en exact commit staan in de matrix; een andere reviewer of de eigenaar heeft de visuele uitkomst beoordeeld.

## Status van deze wijziging

Edge krijgt de goedgekeurde compositie met echte widgets, twee desktopkolommen, lichte agenda/notities, rustige optiemenu’s, één werkruimtebewaaractie in het instellingenmenu en een werkende contextingang bij Rahul. De drie thema’s en dichtheidskeuze blijven bestaan. De referentie is bewaard naast dit plan.

De getekende voorbeeldreis, bestanden en het voorbereidingsvoorstel zijn geen geïmplementeerde productdata of nieuwe assistentbevoegdheid. De huidige contextingang biedt uitsluitend bestaande appselectie en toelichting. De overige 317 appschermen zijn met dit plan geïnventariseerd, niet visueel afgerond.

## Uitvoering 31 december: bestaande DS als enige bron

De eigenaar heeft opdracht gegeven alle schermen te verbeteren via het bestaande Design System. De 78 ontbrekende brondeclaraties zijn aangevuld vanuit de bestaande compositie en de hoofdtaak in `SCHERMEIGENAAR.json`; een familie is geen bewijs dat alle toestanden zijn beoordeeld. De oorspronkelijke telling hierboven blijft de nulmeting.

De gedeelde compositietokens regelen ruimte, rijhoogte en collectiebreedte voor compact, gebalanceerd en ruim. De aanraakdoelen en lettergroottes worden niet verkleind. `ds-focusvlak` geeft primaire lees- en schrijfvlakken één semantisch papiermateriaal, met eigen inkt, veldgrenzen en focus. De hoofdhandeling en opslag blijven bij de bestaande controller. `ds-eerstebezoek` draagt bestaande lege toestanden zonder een tweede paginatitel.

De centrale header centreert ook het woordbeeld. De desktopcontext is een contextlabel; de domeintitel blijft de enige hoofdheading. De gesloten mobiele Edge reserveert onderruimte en toont alleen het beeldmerk, zonder scheidingslijn.

Een browsermeting van alle routes toetst de aangetroffen toestand. Een toegangspoort bewijst uitsluitend de poort, nooit de achterliggende taak. De matrix houdt daarom taakreview en technische meting uit elkaar.

### Review van de brede DS-ronde

Zie [echte voor/na-beelden en meetgrenzen](../schermkwaliteit-2026-12-31/README.md) en [1.320 beginstatusmetingen](../schermkwaliteit-2026-12-31/METING.json). De CSV onderscheidt de technische meting, een automatisch toegangssignaal en de taakreview. Geen route wordt op grond van alleen een screenshot als voltooid verklaard. De expliciete redactionele collectievariant en het papiermateriaal leggen de correctie op monotonie vast in het bestaande systeem.

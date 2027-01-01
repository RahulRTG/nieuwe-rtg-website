# De bundeldelen

**Dit bestand wordt voortgebracht door `node scripts/deelindex.js`.** Wijzig het
niet met de hand; wijzig de onderwerpregel bovenin het deel zelf.

Vijftig bundels in `public/` worden aan de browser geserveerd als één bestand en
bewerkt als losse delen. `test/bundeldelen.test.js` bewaakt dat die twee niet
uiteenlopen; deze index zegt waar je moet zijn. Een deel zonder onderwerp staat
er als een liggend streepje; de meter `delenZonderOnderwerp` in `NORM.json` telt ze en mag alleen
omlaag.

**86 bundels, 592 delen, 0 zonder onderwerp.**

## `apps/agenda/app.js`

`public/apps/agenda/app/` -- 3 delen, 244 regels in de delen

| deel | onderwerp |
|---|---|
| `01-overzicht.js` | RTG Agenda, de bediening: welk venster u ziet (maand, week of lijst), het laden van afspraken plus de RTG-laag, Rahul... |
| `02-hervatten.js` | De lijst vindt de huidige basisdatum; bereik levert het actuele pro-record |
| `03-bediening.js` | Meenemen: de agenda kent zijn eigen model, dus geeft hij dat door in plaats van de gedeelde laag naar het scherm te l... |

## `apps/app-main.js`

`public/apps/app-main/` -- 113 delen, 10969 regels in de delen

| deel | onderwerp |
|---|---|
| `app-main-01.js` | de bouwstempel-controle en de start van de app-bundel: html en script van dezelfde bouw |
| `app-main-01b.js` | De synthetische inhoud woont uitsluitend in magnaat-data.js |
| `app-main-02.js` | de API-laag van de app: elke aanroep met token, taal en foutafhandeling |
| `app-main-02_state.js` | Eén eigenaar voor de app-API en volledige accountprojecties |
| `app-main-02a.js` | de trainingsmelding: een proef is een toestand, geen terugval na een storing |
| `app-main-02b.js` | pas-thema (kleuren van de website) |
| `app-main-03.js` | de stem van de pas: welke koppen en teksten bij RTG, Lifestyle of Business horen |
| `app-main-04.js` | inloggen en de staat binnenhalen: token, pas en het eerste scherm |
| `app-main-04a.js` | Aanmeldformulier en de progressieve accountstappen |
| `app-main-04a0.js` | Each question is a full sentence; labels and keyboard hints stay explicit |
| `app-main-04aa.js` | PersonalOS-onboarding gebruikt dezelfde ene formulierlaag, maar de twee compositiestappen zijn keuzes en geen vrije p... |
| `app-main-04ab.js` | Refresh only presentation during a language change; identity stays in memory |
| `app-main-04b.js` | WebAuthn uses the existing challenge, signature check and session path |
| `app-main-05.js` | Account access: validate the current step and submit through the existing auth routes |
| `app-main-06.js` | SALON-CONNECTIES |
| `app-main-07.js` | het contactenblok op het beginscherm, met de lege staat |
| `app-main-070.js` | de herkomstvraag op het welkomstscherm (besluit C6) |
| `app-main-07a.js` | Language changes only presentation; agreement, identity and focus are preserved |
| `app-main-08.js` | de onboarding: het paspoort scannen of een bestand kiezen |
| `app-main-08a.js` | Vervolg van app-main-08: het meebouwen aan het eind van de onboarding |
| `app-main-08b.js` | Vervolg van app-main-08: de snaps- en verhalenstrip boven de contactenkaart |
| `app-main-09.js` | de storyrij bovenaan De Salon |
| `app-main-09a.js` | de contactpin: je eigen code, als tekst en als QR |
| `app-main-09a1.js` | jouw RTG PIN: stand, veiligheidsjournaal en vaste QR |
| `app-main-09a2.js` | de levende code en de aan/uit-schakelaar |
| `app-main-09b.js` | de directe berichten openen |
| `app-main-10.js` | DIRECTE BERICHTEN, DELEN EN HET BEGIN VAN DE LIVE-VERBINDING |
| `app-main-10a.js` | OPNEMEN, OPRUIMEN EN DE BELSIGNALEN; -11 gaat verder in opBelsignaal |
| `app-main-11.js` | DE LIVE-VERBINDING EN DE DOORGIFTE NAAR DE DYNAMISCHE EDGE |
| `app-main-11a.js` | het salongesprek: jouw Rahul kletst met die van je vriend |
| `app-main-12.js` | DE MELDINGENLIJST, DE BEL EN HET ONGELEZEN-MERK |
| `app-main-12a-voor.js` | De opbouw van het beginscherm: het vangnet, de melding als er iets leeg blijft, en de volgorde eerst-beeld-dan-gegevens |
| `app-main-12a.js` | Rendert de hoofdapp en vangt ontbrekende onderdelen gecontroleerd op |
| `app-main-12b.js` | tickets: activiteiten, tours en musea |
| `app-main-13.js` | het ticketkanaal: partners, activiteiten en hun tijden |
| `app-main-14.js` | het zorgaanbod: klinieken, behandelingen en het medische onderscheid |
| `app-main-14a.js` | verzorging: de kapper, de barbier en de nagelstudio |
| `app-main-14b.js` | de zorgpakketten: wat er loopt en wat er te kiezen valt |
| `app-main-15.js` | de knoppen onder een zorgpakket: betalen en openen |
| `app-main-16.js` | het voertuigkanaal: partners en hun auto's |
| `app-main-17.js` | het chauffeurskanaal: vaste prijzen per partner |
| `app-main-18.js` | een bezichtiging aanvragen bij een vastgoedpartner |
| `app-main-19.js` | een auto kopen of inruilen, met een bod |
| `app-main-20.js` | de bazaar van een partner: producten en bestellen |
| `app-main-21.js` | mijn bestellingen: betalen en volgen |
| `app-main-22.js` | het boekingsblad: de diensten van een partner kiezen |
| `app-main-23.js` | de lopende rekening bij een partner opvragen |
| `app-main-230.js` | ledenprijsgarantie: melden dat de zaak het zelf goedkoper aanbiedt |
| `app-main-23a.js` | RTG OS-schil |
| `app-main-23b.js` | Afgesplitst van app-main-23.js, dat met dit blok over de 10 KB ging (keuringsregel 13) |
| `app-main-24.js` | Veiligheid en verbinding |
| `app-main-24a1.js` | Afgesplitst van app-main-24.js, dat over de 10 KB ging toen er een tegel bijkwam |
| `app-main-24a2.js` | Afgesplitst van app-main-24.js, dat over de 10 KB ging |
| `app-main-24a2b.js` | Afgesplitst van app-main-24a2.js, dat over de 10 KB ging (keuringsregel 13) |
| `app-main-24a3.js` | Afgesplitst van app-main-24a2.js toen dat over de 10 KB ging |
| `app-main-24b.js` | Afgesplitst van app-main-24.js, dat over de 10 KB ging toen "Mijn loon" erbij kwam |
| `app-main-25.js` | de algemene pin: zetten of vragen |
| `app-main-25b.js` | Mappen, gebruik en het bouwen van de tegels |
| `app-main-26.js` | de taakbalk: welke knop welk tabblad opent |
| `app-main-26b.js` | Rahuls signatuurmond in de balk onderaan het beginscherm |
| `app-main-26c.js` | Afgesplitst van app-main-26b.js toen dat over de 10 KB ging (regel 13) |
| `app-main-27.js` | een map hernoemen op het springboard |
| `app-main-27b.js` | Afgesplitst van app-main-27.js, dat over de 10 KB ging |
| `app-main-27c.js` | Mijn RTG gebruikt het bestaande instellingenpaneel en dezelfde PersonalOS- bron als de onboarding |
| `app-main-28.js` | het springboard verslepen, met vinger en met muis |
| `app-main-29.js` | de realtime-verbinding starten en herstellen |
| `app-main-29b.js` | het gesprek met Rahul op het beginscherm |
| `app-main-29c.js` | de werelden aanreiken aan de bank van RTG Command |
| `app-main-29d.js` | Heel RTG leest de functiegids (eigenaarsbesluit 19 oktober 2026) |
| `app-main-29e.js` | Edge presenteert dezelfde accountgebonden gids |
| `app-main-30.js` | de app-regie van de boardroom: uitgezette apps verdwijnen van het springboard |
| `app-main-31.js` | Achtergrond (wallpaper) in het bedieningspaneel |
| `app-main-31c.js` | Onderweg: de live reis |
| `app-main-32.js` | het live-paneel: van modus wisselen |
| `app-main-32a.js` | RTG Shared Assets: een koop is een aanvraag (kern/assets/aanvraag.js) |
| `app-main-33.js` | een asset herroepen binnen de bedenktijd |
| `app-main-33a.js` | Wisontvangst alleen in dit tabgeheugen |
| `app-main-34.js` | mijn zorgprofiel |
| `app-main-34b.js` | het Onderweg-paneel: kaart, partners, handelingen en de bevestigde aankomst |
| `app-main-35.js` | betalen met Face ID vanuit een rekeningregel |
| `app-main-36.js` | een verblijf tonen: foto's en kamers |
| `app-main-37.js` | de deur van kamer of entree openen, en een kamer boeken |
| `app-main-38.js` | de artikelen van een partner, met drops die nog niet los zijn |
| `app-main-39.js` | de cv-kaart: klaar of nog niet |
| `app-main-40.js` | een chatbericht opmaken, met vertaling voor de ander |
| `app-main-41.js` | sparren met Rahul, en de geparkeerde gedachten |
| `app-main-42.js` | de verzoeken van partners om een niveau: u beslist |
| `app-main-43.js` | de betaalgeschiedenis van de gratis gebruiker |
| `app-main-44.js` | het gezinsblok: chatten en bellen met het gezin |
| `app-main-45.js` | pushmeldingen aanzetten en de sleutel omzetten |
| `app-main-46.js` | de details van een verzending |
| `app-main-47.js` | de zakelijke specificatie op een factuur |
| `app-main-48.js` | alles in een keer betalen |
| `app-main-49.js` | het boekland van een zakelijk lid |
| `app-main-49b.js` | De AI-kant van de app: de opener van Rahul en zijn regelantwoorden zonder backend |
| `app-main-50.js` | de chatbellen van het Rahul-gesprek: een bericht als element, met wie het zei |
| `app-main-51.js` | een betaalpartner kiezen |
| `app-main-52.js` | het zakelijke blad: feed en lijsten |
| `app-main-52b.js` | de reactieteller onder een bericht |
| `app-main-53.js` | de ballon op de boardroom-knop |
| `app-main-53a.js` | de stand van een factuur, achter elke regel van Mijn facturen |
| `app-main-53b.js` | De Vooruit-kaart: uw termijnen, voor elke pas |
| `app-main-53c.js` | De post-voorstellen: datums die zichzelf aandienen |
| `app-main-54.js` | de Toestelkluis: eigen kopieen op het eigen toestel |
| `app-main-55.js` | het thema van de vaste pas |
| `app-main-56.js` | het zegel: aftellen en sluiten |
| `app-main-56b.js` | RTG Scan: de scanknop van de leden-app |
| `app-main-56c.js` | De Salon: de etalage van een partner en de tijdlijn |
| `app-main-56d.js` | Een Salon-code is een sleutel, geen profielveld |
| `app-main-57.js` | de zakelijke lade voor Business en Lifestyle |
| `app-main-58.js` | de knoppen onder een Salon-bericht |
| `app-main-59.js` | de afspraken en hun status |
| `app-main-60.js` | van taal wisselen: alles opnieuw ophalen |

## `apps/backoffice.js`

`public/apps/backoffice/` -- 15 delen, 1411 regels in de delen

| deel | onderwerp |
|---|---|
| `backoffice-01.js` | de backoffice: de basis (helpers, taal, elementen) |
| `backoffice-01a.js` | backoffice, deel 01a: DE SCAN VAN EEN IDENTITEITSBEWIJS |
| `backoffice-01b.js` | backoffice, vervolg van deel 01 |
| `backoffice-01c.js` | backoffice, vervolg van deel 01b: DE OFFICIELE BRONWACHT |
| `backoffice-01d.js` | backoffice, DE VAKBEWIJZEN |
| `backoffice-01e.js` | backoffice, deel 01e: LOPENDE LIDMAATSCHAPPEN |
| `backoffice-02.js` | paspoort-incidenten: RTG beoordeelt of een opgeeiste identiteit vrijkomt |
| `backoffice-03.js` | Live meekijken bij een SOS: het lid stuurt een WebRTC-aanbod via de office- stream ('ontmoeting-signaal'); wij openen... |
| `backoffice-03c.js` | DE REISBALIE EN DE INSTELLINGEN -- twee kantoorschermen voor twee deuren die er wel waren maar nergens op uitkwamen |
| `backoffice-03d.js` | LEDENPRIJSGARANTIE: hier ligt een melding als de zaak haar betwist, als de zaak niet antwoordt, en als zij erkend is... |
| `backoffice-03e.js` | SHARED ASSETS: een lid vraagt een ticket aan of wil zijn geld terug, en daar beslist een mens over |
| `backoffice-03f.js` | TWEE STAPELS WAAR EEN MENS OP HET KANTOOR WACHT: de voogdij van een jongere (alleen op naam) en de trainingskampen di... |
| `backoffice-03g.js` | DE MALL OP HET KANTOOR: bestellingen van het eigen merk, en vragen van leden waar geen enkele zaak op reageerde |
| `backoffice-04.js` | De tijdlijn is schaalvast: de server bladert en zoekt door de volledige historie; het scherm toont altijd 25 regels p... |
| `backoffice-05.js` | de backoffice: RENDEZ-VOUS -- THE TABLE |

## `apps/bestanden/app.js`

`public/apps/bestanden/app/` -- 3 delen, 227 regels in de delen

| deel | onderwerp |
|---|---|
| `00-transport.js` | Documents presentation and transport; lifecycle meaning belongs to the server |
| `01-overzicht.js` | Bestanden laden en het overzicht met paden, groottes en meldingen tekenen |
| `02-upload-bediening.js` | uploaden: kiezen of slepen; groot gaat in stukken |

## `apps/bestanden/paneel.js`

`public/apps/bestanden/paneel/` -- 3 delen, 252 regels in de delen

| deel | onderwerp |
|---|---|
| `01-voorvertoning.js` | RTG Bestanden, het paneel: een bestand openen met voorvertoning (beeld en tekst meteen zichtbaar), hernoemen en verpl... |
| `02-bediening.js` | Bestandsmetadata versiegebonden bewaren, verwijderen en delen vanuit het paneel |
| `03-uitvoer.js` | Meenemen: de kluis geeft zijn EIGEN model mee (naam, map, grootte, soort, datum, versies) in plaats van de gedeelde l... |

## `apps/boardroom.js`

`public/apps/boardroom/` -- 2 delen, 290 regels in de delen

| deel | onderwerp |
|---|---|
| `boardroom-01.js` | De boardroom van het lid: haalt het schakelbord op (/api/member/boardroom) en laat elke functie aan/uitzetten |
| `boardroom-02.js` | Onderaan: wanneer dit bord voor het laatst veranderde |

## `apps/command.js`

`public/apps/command/` -- 21 delen, 2955 regels in de delen

| deel | onderwerp |
|---|---|
| `command-01.js` | RTG Command, deel 1: de schil |
| `command-02.js` | RTG Command, deel 2: het Command Center en de werkplek |
| `command-03.js` | RTG Command, deel 3: de zoekbalk over alles, en het objectdossier |
| `command-04.js` | RTG Command, deel 4: de operator en de uitzonderingenrij |
| `command-05.js` | RTG Command, deel 5: het herstel -- de runbooks, de rondes en de terugzetknop |
| `command-06.js` | RTG Command, deel 6: het beleid en de simulatie |
| `command-07.js` | RTG Command, deel 7: het toezicht -- agents en tijdelijke rechten |
| `command-08.js` | RTG Command, deel 8: de werkbesparing en het journaal -- de twee spiegels |
| `command-09.js` | RTG Command, deel 9: de gegevenskwaliteit en de kennisgraaf |
| `command-10.js` | RTG Command, deel 10: de servicedoelen met hun foutbudget, en de sonde |
| `command-11.js` | RTG Command, deel 11: de herkomst -- waar komt een gegeven vandaan en wie hangt ervan af |
| `command-12.js` | RTG Command, deel 12: de uitrol (canary) en de zandbak |
| `command-13.js` | RTG Command, deel 13: master data |
| `command-14.js` | RTG Command, deel 14: de overname |
| `command-15.js` | RTG Command, deel 15: koppelingen en landen |
| `command-16.js` | RTG Command, deel 16: de steden en het alarm |
| `command-17.js` | RTG Command, deel 17: de gezondheidskaart -- doen de vermogens het, en hoe hard weten we dat |
| `command-18.js` | RTG Command, deel 18: de incidenten -- wat er stuk was, wat eraan is gedaan, en wat we nog steeds niet weten |
| `command-19.js` | RTG Command, deel 19: bijstand |
| `command-20.js` | RTG Command, deel 20: de vloot |
| `command-21.js` | RTG Command, deel 21: het bezitsbewijs -- hoeveel zware verzoeken zouden er vandaag worden geweigerd als we het aanze... |

## `apps/defensie.js`

`public/apps/defensie/` -- 3 delen, 177 regels in de delen

| deel | onderwerp |
|---|---|
| `defensie-01.js` | RTG Defensie: het commando- en logistiekscherm |
| `defensie-01a.js` | De stafvraag: vrije invoer naar de bestaande assistent, los van bordmutaties |
| `defensie-02.js` | Het stafbord: geregistreerde standen tonen en menselijke invoer verwerken |

## `apps/foundation/gezin-rt.js`

`public/apps/foundation/gezin-rt/` -- 3 delen, 242 regels in de delen

| deel | onderwerp |
|---|---|
| `gezin-rt-01.js` | GezinRT: chatten en (beeld)bellen tussen gezinsleden, in de app |
| `gezin-rt-02.js` | WebRTC bellen |
| `gezin-rt-03.js` | Gezin-RT, deel 3: HET GESPREKSSCHERM zelf -- de stijl en de opbouw van de overlay, plus de tekstbaan erin (shared/mee... |

## `apps/foundation/mediawijs.js`

`public/apps/foundation/mediawijs/` -- 2 delen, 156 regels in de delen

| deel | onderwerp |
|---|---|
| `mediawijs-00.js` | Initialiseert de Mediawijs-ervaring voor het actieve profiel |
| `mediawijs-01.js` | Beheert de voortgang en score van de Mediawijs-ervaring |

## `apps/foundation/samen.js`

`public/apps/foundation/samen/` -- 4 delen, 253 regels in de delen

| deel | onderwerp |
|---|---|
| `samen-01.js` | Rustig samenkijken voor gezin en bevestigde vrienden |
| `samen-01a.js` | De bestaande gezinskamer; dezelfde IIFE als samen-01.js |
| `samen-01b.js` | De Samen-meldingen en de rustige poller voor pagina- en chatupdates |
| `samen-02.js` | Rahul voor het gezin: de kindveilige vraagbaak op elke RTF-pagina |

## `apps/foundation/sessie.js`

`public/apps/foundation/sessie/` -- 7 delen, 546 regels in de delen

| deel | onderwerp |
|---|---|
| `sessie-00.js` | Sessie: het gezin-account en het gekozen profiel, net als bij een streamingdienst |
| `sessie-00b.js` | Presentatie van dezelfde serverdeur |
| `sessie-00c.js` | Dezelfde coach-owner, in dezelfde sessiebundel |
| `sessie-00d.js` | Afgebakende opdracht naast het vrije coachgesprek, in dezelfde owner/bundel |
| `sessie-01.js` | WELKE LETTER PAST OP DEZE CIRKEL |
| `sessie-02.js` | de ongelezen-teller |
| `sessie-03.js` | De wereldschil van de RTFoundation: welke bestemmingen er zijn, en welk scherm onder welke valt |

## `apps/leverancier.js`

`public/apps/leverancier/` -- 130 delen, 10946 regels in de delen

| deel | onderwerp |
|---|---|
| `leverancier-01.js` | de leverancier-app: de basis (helpers, taal, elementen) |
| `leverancier-01b.js` | de partnercatalogus: welke zaken er in de demo bestaan |
| `leverancier-02.js` | de sector van een zaak bepalen |
| `leverancier-03.js` | de sectorwissel en de tabbladen per sector |
| `leverancier-03b.js` | de sectoriconen |
| `leverancier-04.js` | het chatvenster met een partner |
| `leverancier-05.js` | aanmelden als medewerker bij een zaak |
| `leverancier-06.js` | de personeelskiezer: wie ben jij |
| `leverancier-06a.js` | inloggen met het eigen RTG-account, met de tweede stap, en de app openen |
| `leverancier-07.js` | een account voor alles: partner kiezen en de staat toepassen |
| `leverancier-08.js` | de bonnenstatistiek van de kassa |
| `leverancier-09.js` | de looplijst per station, op tijd gesorteerd |
| `leverancier-10.js` | de bedieningspas: wat kan er nu gelopen worden, en waarheen |
| `leverancier-10b.js` | de rittenkaart van een chauffeur |
| `leverancier-10c.js` | de straks-taken en de mise-en-place van vandaag |
| `leverancier-11.js` | de keukenhulp: live advies van het model of de regelcoach |
| `leverancier-12.js` | de tafelstatus en het inchecken van gasten |
| `leverancier-12a.js` | de btw-aangifte van de zaak (server: kern/fiscaal/btwaangifte.js) |
| `leverancier-12a1.js` | de btw-aangifte, deel 2: HET DETAIL van een aangifte |
| `leverancier-12a2.js` | "Waarom?" -- de bewijsketen op het scherm (server: kern/fiscaal/herkomst.js) |
| `leverancier-12a3.js` | de afsluiting van de periode en de pre-flight |
| `leverancier-12a4.js` | de verkoopafspraak en de commissie (server: kern/commercie/verkoopafspraak.js) |
| `leverancier-12b.js` | het vakwerk-dashboard (dienstverlenende genres): vandaag-bord, aanvragen, KPI's en AI |
| `leverancier-13.js` | de secties van een taxi- of jetzaak |
| `leverancier-14.js` | de eigen backoffice van de zaak |
| `leverancier-14b.js` | de aandelen in een deal, en wie akkoord is |
| `leverancier-15.js` | de boekhouding van de zaak: btw, personeelskosten en cadeaukaarten |
| `leverancier-15c.js` | het thuiskantoor: de zaak als host op RTG Thuis |
| `leverancier-15d.js` | Een gezette handtekening terugtekenen: de paden staan in verhoudingen (0 tot 1), dus hij past op elk formaat |
| `leverancier-16.js` | het AI-weekrooster: een voorstel op de verwachte drukte |
| `leverancier-16z.js` | hr-plus: inwerken, groeigesprekken, certificaten en dienstjaren |
| `leverancier-17.js` | de menukaart per station (keuken of bar) |
| `leverancier-18.js` | de events van de zaak |
| `leverancier-19.js` | de minibar-catalogus |
| `leverancier-19b.js` | TREASURY: geld dat binnenkomt is niet hetzelfde als geld dat van u is |
| `leverancier-20.js` | het tarief van de zaak |
| `leverancier-20c.js` | Vakwerk Pro, tweede laag: vaste afspraken, wachtlijst, beoordelingen en de team-capaciteit -- ook dit elders betaalde... |
| `leverancier-21.js` | een prijs doorgeven aan RTG |
| `leverancier-21b.js` | De handelingen van het treasury-bord (leverancier-19b.js): apart zetten, vrijgeven en de automatische regels |
| `leverancier-22.js` | de instellingen van de zaak opslaan |
| `leverancier-22a.js` | schakelaars van de zaak: elke functie aan of uit, direct doorgevoerd |
| `leverancier-22b.js` | binds van het THUIS-KANTOOR (sectie 'thuis' in het Kantoor) |
| `leverancier-22c.js` | binds van de WERKVLOER (sectie 'werkvloer' in het Kantoor) |
| `leverancier-23.js` | een medewerker uitnodigen |
| `leverancier-24.js` | een reactie toevoegen aan een kaartrij |
| `leverancier-24b.js` | Vakwerk Pro: offertes beantwoorden, werkbonnen schrijven, klantnotities bewaren en onderhoudsherinneringen sturen (al... |
| `leverancier-25.js` | vakwerk: werkdagen aan/uit tikken (lokaal, tot Opslaan) |
| `leverancier-26.js` | de weekbeschikbaarheid per dag |
| `leverancier-27.js` | de weekbeschikbaarheid opslaan |
| `leverancier-28.js` | de panden van een vastgoedzaak |
| `leverancier-29.js` | het aanmeldformulier aanpassen in gewone taal |
| `leverancier-30.js` | de boerderijkaart: dier of gewas, met zijn cijfers |
| `leverancier-31.js` | Verkoop: producten (oogst vult de voorraad) en verkopen via de Salon |
| `leverancier-32.js` | de boerderij-AI: een vraag over het bedrijf |
| `leverancier-32a.js` | portfolio en trajecten van een creator |
| `leverancier-32b.js` | de boerderij: bestellingen uit de Mall aannemen, klaarzetten, afronden of weigeren |
| `leverancier-33.js` | Makersproeven bedienen en het eigen proefdossier downloaden |
| `leverancier-34.js` | creator: leveranciers vinden en open oproepen |
| `leverancier-34a.js` | facturen aan bedrijven: een kamer of bestelling op rekening van een ander bedrijf (kern/aankoop) |
| `leverancier-34b.js` | facturen: automatisch bij elke verkoop, plus de AI-factuurtool |
| `leverancier-35.js` | de AI-factuurtool |
| `leverancier-36.js` | iets op de marktplaats plaatsen |
| `leverancier-37.js` | de collecties van een retailzaak |
| `leverancier-38.js` | clienteling: het klantdossier van een retailzaak |
| `leverancier-39.js` | een artikel bewaren in de retailcatalogus |
| `leverancier-40.js` | incident melden |
| `leverancier-41.js` | de functies van een groothandel aan- en uitzetten |
| `leverancier-42.js` | de inkoop-AI: wat is er nodig bij deze groothandel |
| `leverancier-42b.js` | de veilige bezorgdienst van een modezaak |
| `leverancier-43.js` | een verkoopaanvraag aanvaarden of een tegenbod doen |
| `leverancier-43z.js` | De vrachtkaart met etappetijdlijn, documenten en klantcode-acties |
| `leverancier-44.js` | de statusknoppen van een vrachtzending |
| `leverancier-45.js` | een melding in het vrachtlogboek |
| `leverancier-46.js` | het gebouwbeheer: de knoppen en hun acties |
| `leverancier-47.js` | de golfbaan: status en de winkel |
| `leverancier-48.js` | de kengetallen van een beautysalon |
| `leverancier-49.js` | petcare: de acties op een verblijf |
| `leverancier-50.js` | de kengetallen van een jachthaven |
| `leverancier-51.js` | de kengetallen van een weddingplanner |
| `leverancier-52.js` | de polis van een verzekeringszaak |
| `leverancier-53.js` | de skischool: groepslessen en de rest |
| `leverancier-54.js` | de pas-controle: alleen actief, pakket en codenaam |
| `leverancier-55.js` | de HR-cijfers op het zaakbord |
| `leverancier-55b.js` | Werkbeleid: wat staat er dicht op de passen van uw mensen? |
| `leverancier-55c.js` | "Vooruit": wat er op de zaak afkomt |
| `leverancier-55d.js` | De post-voorstellen van de zaak: datums die zichzelf aandienen |
| `leverancier-55d1.js` | DE REISVERZEKERAAR TIJDENS EEN VERSTORING (kern/reispolis.js) |
| `leverancier-55e.js` | TIJD VAN HET TEAM (VRIJHEID.md): de kaart in het Kantoor waarin een leidinggevende beoordeelt wat op een MENS wacht e... |
| `leverancier-55z.js` | Inrichting: wat de zaak zelf invult |
| `leverancier-56.js` | een cel op het zaakbord, en de samenvatting van schakelaars |
| `leverancier-56a.js` | Vervolg van leverancier-56 (op de 10 kB-leesgrens geknipt toen het Meer-scherm er een knop bij kreeg -- RTG Commerce) |
| `leverancier-57.js` | Vervolg van leverancier-56a |
| `leverancier-58.js` | alles opnieuw tekenen, en het actieve tabblad zichtbaar maken |
| `leverancier-59.js` | een bestelkaart opbouwen |
| `leverancier-60.js` | een tafel afrekenen |
| `leverancier-61.js` | Een gerecht met ingrediënten, dieetlabels en keuzes aan de menukaart toevoegen |
| `leverancier-61a.js` | HOE EEN BETAALCODE VAN EEN GAST BINNENKOMT, en daarna de kassa-opbouw |
| `leverancier-62.js` | de shift-samenvatting: het avondbriefingmoment |
| `leverancier-63.js` | afrekenen, of op de kamer laten schrijven |
| `leverancier-64.js` | de bon van de kassa naar een bestelling |
| `leverancier-65.js` | een activiteit toevoegen of verwijderen |
| `leverancier-66.js` | de vloot van een voertuigzaak |
| `leverancier-67.js` | lopende en geboekte charters |
| `leverancier-68.js` | een boot toevoegen of verwijderen |
| `leverancier-69.js` | de receptie van vandaag |
| `leverancier-70.js` | de kamerkalender |
| `leverancier-71.js` | een bericht van de zaak verder plaatsen |
| `leverancier-72.js` | de minibar tellen, per kamer |
| `leverancier-73.js` | een uitgiftebundel openen |
| `leverancier-74.js` | een gastlocatie stoppen |
| `leverancier-74b.js` | Afgesplitst van leverancier-74.js, dat over de 10 KB ging toen de drie berichtenlijsten er een werden |
| `leverancier-75.js` | De Salon is verplicht: de profielkaart met compleetheidsmeter |
| `leverancier-76.js` | een foto uploaden bij de zaak |
| `leverancier-77.js` | de paskamerverzoeken van een retailzaak |
| `leverancier-78.js` | Verbindt leveranciersoverlays met de bestaande presentatiebasis |
| `leverancier-79.js` | de aanwezigheidsteller op nul zetten |
| `leverancier-80.js` | de AI-draad van de zaak |
| `leverancier-80a.js` | Talent Exchange: alleen anonieme, expliciete interesse |
| `leverancier-81.js` | het cv van een sollicitant die via RTG kwam |
| `leverancier-82.js` | het alarmvenster |
| `leverancier-83.js` | de recepten en hun marges |
| `leverancier-84.js` | de meldingenlijst van de zaak |
| `leverancier-84a.js` | HET ETEN-WERKBLAD AAN ZIJN KNOPPEN, en de rest van het werkblad zelf |
| `leverancier-84a0.js` | RTG ETEN: DE WEG TERUG op de orderkaart |
| `leverancier-84a0b.js` | NIEMAND THUIS, en een rit teruggeven: de knoppen op het bezorgblad van de zaak (./leverancier-68.js tekent de leverin... |
| `leverancier-84a0c.js` | TUSSEN JA EN NEE BIJ EEN TAFEL: een andere tijd voorstellen, doorzetten naar een manager, en een bevestigde tafel toc... |
| `leverancier-84a1.js` | ledenprijsgarantie: een lid zag uw prijs elders lager |
| `leverancier-84a2.js` | HET LEDENVOORDEEL van deze zaak (server/kern/ledenvoordeel.js) |
| `leverancier-84ab.js` | Alleen een voorstel: dezelfde werkvormenbron, geen lokale bedrijfsopslag |
| `leverancier-84b.js` | Een algemene reserveringsschakelaar geeft RTG geen toestemming voor een Connection-programma |

## `apps/library/app.js`

`public/apps/library/app/` -- 4 delen, 53 regels in de delen

| deel | onderwerp |
|---|---|
| `app-01.js` | LibraryOS, het scherm: Studio (werken, knooppunten, publiceren, vrijgeven en feedback) |
| `app-01b.js` | Dezelfde Library-owner: expliciete rechten, publicatie en inhoudelijke feedback |
| `app-01c.js` | LibraryOS: een editie vrijgeven om te lezen in de lessen van een school |
| `app-02.js` | LibraryOS, de private Reader: een editie openen en lezen, feedback sturen, en de mobiele weergave |

## `apps/lifestyle-lus.js`

`public/apps/lifestyle-lus/` -- 2 delen, 195 regels in de delen

| deel | onderwerp |
|---|---|
| `00-weergave.js` | Het Privékantoor, de kant van het LID in de concierge-lus (CONCIERGE.md) |
| `01-bediening.js` | Bediening en herlezing van dezelfde Conciergezaak, met behoud van vervolgtekst |

## `apps/magnaat-leven.js`

`public/apps/magnaat-leven/` -- 2 delen, 179 regels in de delen

| deel | onderwerp |
|---|---|
| `01-toegang-en-handelingen.js` | Magnaat FROM ZERO (V1) in de Magnaat-app: Vandaag, met de agenda en de Edge |
| `02-presentatie-en-bediening.js` | Wie een eigen hoofdactie heeft (#vnHoofd, data-hoofdactie), zegt ook zelf waar je bent (EDGE.md par |

## `apps/meldkamer.js`

`public/apps/meldkamer/` -- 5 delen, 501 regels in de delen

| deel | onderwerp |
|---|---|
| `meldkamer-01.js` | RTG Meldkamer: het werkscherm van de zes hulpdienst-korpsen |
| `meldkamer-02.js` | doorverwijzen naar een andere dienst |
| `meldkamer-02a.js` | Werkhulp: vrije vragen en de afzonderlijke vaste bordtelling |
| `meldkamer-03.js` | het ketengesprek |
| `meldkamer-04.js` | het gezamenlijke rampbeeld |

## `apps/notities/app.js`

`public/apps/notities/app/` -- 2 delen, 306 regels in de delen

| deel | onderwerp |
|---|---|
| `app-01.js` | RTG Notities & Taken, het scherm: het bord (vastgepind eerst), de editor voor notities en lijsten, vinkjes die meteen... |
| `app-02.js` | de editor |

## `apps/office/app.js`

`public/apps/office/app/` -- 10 delen, 1175 regels in de delen

| deel | onderwerp |
|---|---|
| `app-01.js` | RTG Office, de app zelf: de drive en de schil om de drie editors heen |
| `app-01b.js` | de drive |
| `app-01c.js` | One owner action for desktop buttons and mobile document gestures |
| `app-02.js` | openen |
| `app-02a.js` | tekstdocument |
| `app-02a2.js` | menselijke documentwerkstroom |
| `app-02b.js` | delen |
| `app-02c.js` | live samenwerking en documentbeleid |
| `app-02d.js` | Modelvrije briefhulp en regelgewijs voorlezen met de bestaande rechten en opslag |
| `app-03.js` | Rahul leest mee |

## `apps/office/blad.js`

`public/apps/office/blad/` -- 2 delen, 262 regels in de delen

| deel | onderwerp |
|---|---|
| `blad-01.js` | RTG Office, het rekenblad: het raster en wat je ziet |
| `blad-02.js` | de actieve cel: invoer, selectie en het blad |

## `apps/ovroutes.js`

`public/apps/ovroutes/` -- 2 delen, 201 regels in de delen

| deel | onderwerp |
|---|---|
| `01-projectie-en-tekenen.js` | De routetekenaar op het RTG Design System (TRAVELOS-MIGRATIE.md par |
| `02-editor-en-herstel.js` | de editor openen, bewaren, verwijderen |

## `apps/personeel.js`

`public/apps/personeel/` -- 36 delen, 3514 regels in de delen

| deel | onderwerp |
|---|---|
| `personeel-01.js` | de personeelsapp: de basis (helpers, taal, elementen) |
| `personeel-02.js` | de gebeurtenissen van vandaag: valet, jetset en bevestigingen |
| `personeel-03.js` | de pas-controle |
| `personeel-03a.js` | De vaste-PDA-ingang kent niet alleen de geseede demonstratiezaken |
| `personeel-03b.js` | Team access uses the same canvas and Edge as the member portal |
| `personeel-03c.js` | MIJN TIJD (VRIJHEID.md): de tab waarin een medewerker zijn eigen tijd ziet en vraagt |
| `personeel-03d.js` | BERICHTEN AAN MIJZELF: rooster gewijzigd, verlof beslist, uren nagekeken |
| `personeel-04.js` | De apparaatpoort: bedrijf, medewerker en pincode; daarna de kantoorpoort |
| `personeel-04a.js` | de kantoorinlog: de code (buiten productie), de ene accountdeur en de uitnodiging |
| `personeel-05.js` | de kantoordeur op naam (pin, passkey, het antwoord) en het begin van het kantoorscherm |
| `personeel-05a.js` | de dienstkeuze en de sectorstap |
| `personeel-06.js` | de borden van dit personeelslid |
| `personeel-06a.js` | de voorspeller op de PDA: het team ziet de piek van morgen aankomen |
| `personeel-07.js` | in- en uitklokken |
| `personeel-08.js` | gevonden voorwerpen melden |
| `personeel-09.js` | de gereedschappen op een bord tekenen |
| `personeel-10.js` | de dorpschat, en de leeftijdscheck die ja of nee zegt en nooit gegevens |
| `personeel-11.js` | de minibar boeken vanaf de kamer |
| `personeel-12.js` | een teamtip plaatsen |
| `personeel-13.js` | Fluister: de persoonlijke assistent, nooit gedeeld met de werkgever |
| `personeel-14.js` | de flitszoeker |
| `personeel-15.js` | de afstand tot een opdracht, uit GPS |
| `personeel-15b.js` | -- de handlers van de bezorg-tab: inpakken, pakken, vertrekken, nemen -- |
| `personeel-15c.js` | DE WERKVLOER op de PDA: de telefoonkant van de koppellaag |
| `personeel-16.js` | de bezorg-AI: advies bij een rit |
| `personeel-17.js` | de pas: wat er klaarstaat en wat er nog loopt |
| `personeel-18.js` | van kant wisselen op het keukenbord |
| `personeel-19.js` | apart gelegd: de klant erbij pakken |
| `personeel-20.js` | de percelen en het oogsten |
| `personeel-21.js` | een verkoopslot kiezen |
| `personeel-22.js` | de deals: koop of huur |
| `personeel-23.js` | het team van vandaag |
| `personeel-24.js` | het alarm: trillen en tonen |
| `personeel-24a.js` | annuleren en terugbetalen op de zorgbalie |
| `personeel-24b.js` | de meldkamer: korps, medische receptie en eerste hulp |
| `personeel-25.js` | de ketenchat tussen zaken |

## `apps/reizen-veilig.js`

`public/apps/reizen-veilig/` -- 2 delen, 77 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Initialiseert de gedeelde bediening van Reizen Veilig |
| `01.js` | Beheert gedeelde reismomenten en hun actuele veiligheidsstatus |

## `apps/residentie.js`

`public/apps/residentie/` -- 16 delen, 2075 regels in de delen

| deel | onderwerp |
|---|---|
| `residentie-01.js` | De Residence, deel 1: de staat, de isometrie en de zaal zelf (vloer, muren, sfeer) |
| `residentie-02.js` | deel 2: de meubels van RTG Maison en de gasten |
| `residentie-02b.js` | deel 2b: RTG Maison deluxe en de activiteiten |
| `residentie-02c.js` | deel 2c: het bal, de biljartkamer en de sterrenwacht |
| `residentie-03.js` | deel 3: de tekenlus, het netwerk en het gesprek |
| `residentie-03b.js` | deel 3b: samen spelen |
| `residentie-03c.js` | deel 3c: de vragen van het huis en de huistelefoon |
| `residentie-03d.js` | deel 3d: samen wandelen (het paar) |
| `residentie-03e.js` | deel 3e: de wereld speelt mee |
| `residentie-03f.js` | deel 3f: de speelschermen |
| `residentie-03g.js` | deel 3g: de baanscenes |
| `residentie-03h.js` | deel 3h: de zaalscenes |
| `residentie-03i.js` | deel 3i: de vloerscenes |
| `residentie-03j.js` | deel 3j: de renbaan-scene |
| `residentie-03k.js` | deel 3k: de spellenkast |
| `residentie-04.js` | deel 4: de gids, het suite-atelier en de start |

## `apps/rtg-protect.js`

`public/apps/rtg-protect/` -- 2 delen, 260 regels in de delen

| deel | onderwerp |
|---|---|
| `rtg-protect-01.js` | RTG contentbescherming: de DRM-route (Encrypted Media Extensions) plus de visuele guard uit rtg-protect.css |
| `rtg-protect-02.js` | het beveiligd-merk op het scherm |

## `apps/rtgschool/leer.js`

`public/apps/rtgschool/leer/` -- 4 delen, 419 regels in de delen

| deel | onderwerp |
|---|---|
| `leer-01.js` | RTG School (leden), deel 1: het leerpaspoort op de officiële ladder, de leerlijn per groep of fase, de les in gewone... |
| `leer-02.js` | de leerlijn: vakken en doelen, met wat je al behaald hebt |
| `leer-03.js` | oefenen: vijf opgaven, een tegelijk |
| `leer-04.js` | het leerpaspoort van de leerling: ophalen en tonen wat hij al kan |

## `apps/schoolpartner/app.js`

`public/apps/schoolpartner/app/` -- 3 delen, 321 regels in de delen

| deel | onderwerp |
|---|---|
| `app-01.js` | RTG School Partner, het scherm: een werkbank voor directie en lerarenteam op de bestaande school-API's |
| `app-02.js` | leraar |
| `app-03.js` | de doelgroepkiezer: welke groep of klas een bericht of taak krijgt |

## `apps/schoolpartner/dossier.js`

`public/apps/schoolpartner/dossier/` -- 2 delen, 236 regels in de delen

| deel | onderwerp |
|---|---|
| `dossier-01.js` | RTG School Partner: het leerlingdossier |
| `dossier-02.js` | het leerlingdossier openen: wie er wordt gekozen en wat er dan wordt geladen |

## `apps/schoolpartner/enterprise-beheer.js`

`public/apps/schoolpartner/enterprise-beheer/` -- 2 delen, 180 regels in de delen

| deel | onderwerp |
|---|---|
| `enterprise-beheer-01.js` | RTG School Partner (los deel): rollen, koppelingen en het inzagejournaal |
| `enterprise-beheer-02.js` | de export van de school: alles plat en leesbaar, met het zorgdeel als aparte keuze |

## `apps/schoolpartner/geld.js`

`public/apps/schoolpartner/geld/` -- 2 delen, 203 regels in de delen

| deel | onderwerp |
|---|---|
| `geld-01.js` | RTG School Partner: geld |
| `geld-02.js` | de kantinekaart: het saldo per leerling en wat de school erover mag zetten |

## `apps/schoolpartner/hr.js`

`public/apps/schoolpartner/hr/` -- 2 delen, 200 regels in de delen

| deel | onderwerp |
|---|---|
| `hr-01.js` | RTG School Partner: personeelszaken |
| `hr-02.js` | het personeelsdossier: openen met een reden, en wat de school daarvan ziet |

## `apps/schoolpartner/veiligheid.js`

`public/apps/schoolpartner/veiligheid/` -- 2 delen, 181 regels in de delen

| deel | onderwerp |
|---|---|
| `veiligheid-01.js` | RTG School Partner: gebouw en veiligheid -- toegangspassen, bezoekers en incidenten |
| `veiligheid-02.js` | de incidentenkaart: wat er is gemeld, met de laatste vijfentwintig bovenaan |

## `apps/techniek.js`

`public/apps/techniek/` -- 10 delen, 970 regels in de delen

| deel | onderwerp |
|---|---|
| `techniek-01.js` | de techniekpagina: de basis |
| `techniek-01a.js` | eigenaarschap overdragen, en de modernisering door de AI |
| `techniek-02.js` | de virusscanner beproeven met een EICAR-bestand |
| `techniek-02a-betalingen.js` | BETAALREGIE. IT begeleidt en beproeft; alleen de eigenaar kiest en zet |
| `techniek-02b.js` | DE CONTROLEKAMER -- afgesplitst uit techniek-02.js |
| `techniek-03.js` | een functie globaal aan- of uitzetten |
| `techniek-03a.js` | het doelgroepfilter met chips, en het zoeken erin |
| `techniek-03c.js` | de automatische noodrem aan- of uitzetten |
| `techniek-03d-sso.js` | SSO-CLIENTGEHEIMEN (B16, B22): alleen de STAND, nooit het geheim; roteren vraagt een verse passkey (RTGZwaar) |
| `techniek-04.js` | De laatste stand van het statusbord, zodat "meenemen" uit het EIGEN model leest en niet uit de kaartjes op het scherm |

## `apps/voertuig.js`

`public/apps/voertuig/` -- 2 delen, 219 regels in de delen

| deel | onderwerp |
|---|---|
| `01-weergave.js` | RTG Voertuig -- EEN voertuig uit de vloot, met een adres |
| `02-ophalen.js` | Laadt het gekozen voertuig en behandelt ontbrekende voertuiggegevens |

## `apps/werkplek-bureaus.js`

`public/apps/werkplek-bureaus/` -- 2 delen, 225 regels in de delen

| deel | onderwerp |
|---|---|
| `werkplek-bureaus-01.js` | De ontwerptak van een huis: het atelier, de ontwerpstudio, het hardwarelab, het architectenbureau, de redactie en de... |
| `werkplek-bureaus-02.js` | De plank van dit huis: wat er nu echt in de verkoop staat |

## `apps/zakelijk-voorzijde.js`

`public/apps/zakelijk-voorzijde/` -- 2 delen, 200 regels in de delen

| deel | onderwerp |
|---|---|
| `zakelijk-voorzijde-01.js` | Presenteert zakelijk vervoer binnen het centrale designsysteem |
| `zakelijk-voorzijde-02.js` | het reisbeleid |

## `shared/appmenu.js`

`public/shared/appmenu/` -- 6 delen, 629 regels in de delen

| deel | onderwerp |
|---|---|
| `appmenu-01.js` | HET APP-MENU: één hamburger, in de apps |
| `appmenu-02.js` | de stijl van het bedieningspaneel |
| `appmenu-03.js` | de eigen functies |
| `appmenu-04.js` | de vaste functies |
| `appmenu-05.js` | het blad dat van onderen opkomt |
| `appmenu-06.js` | de knop: de hamburger staat links, en verder niets |

## `shared/basis.js`

`public/shared/basis/` -- 15 delen, 1130 regels in de delen

| deel | onderwerp |
|---|---|
| `basis-01.js` | De gedeelde basis-laag: het vangnet dat elke app-pagina op 9+-niveau houdt |
| `basis-01a-00-thema.js` | 0. het thema, VOOR al het andere |
| `basis-01a-motion.js` | Heritage Motion vult alleen declaratieve status en toegankelijkheid aan |
| `basis-01aa-continue.js` | De Continue Key verrijkt uitsluitend de al gemarkeerde Edge-hoofdactie |
| `basis-01ab-heritage-order.js` | Routes mogen functionele CSS bijladen, maar Heritage blijft het laatste materiaalblad |
| `basis-01ac-edge.js` | Iedere echte wereldkamer gebruikt dezelfde Edge |
| `basis-01ad-intelligence.js` | De centrale controllers laden één keer, ook als een route een adapter vóór basis nodig heeft |
| `basis-01ae-sessie.js` | De sessie van dit scherm, voor de app-gids (eigenaarsbesluit 19 oktober 2026: gebruiken vraagt een account; server/ke... |
| `basis-01b.js` | Vervolg van basis-01 (op de 10 kB-grens geknipt na de thema-toevoeging van de consolidatieronde; de bundelvolgorde is... |
| `basis-01ba.js` | In een split-paneel is de grote titel dubbelop: je hebt de app zelf net // Beheert de toegankelijke titel en acties v... |
| `basis-01c.js` | de toegankelijkheidshelpers van de gedeelde laag |
| `basis-02.js` | 5. het lopende werk: de gangreserve-laag van het huis |
| `basis-02b.js` | Vervolg van basis-02: de algemene hulp van de app-gids |
| `basis-02ba.js` | Een besluit over iets van het lid zelf, en een keer bezwaar (server/kern/moderatie-bezwaar.js) |
| `basis-02c.js` | Het gekozen Servicegesprek blijft in de bestaande gids en bij de ledenbron |

## `shared/bediening.js`

`public/shared/bediening/` -- 2 delen, 202 regels in de delen

| deel | onderwerp |
|---|---|
| `bediening-01.js` | HET BEDIENINGSPANEEL -- één plek voor de instellingen van dit scherm |
| `bediening-02.js` | Deel 2 van het bedieningspaneel: de rijen, het blad en de ingang |

## `shared/borden.js`

`public/shared/borden/` -- 2 delen, 145 regels in de delen

| deel | onderwerp |
|---|---|
| `borden-01.js` | Het werkbord (Trello-stijl), als gedeelde module voor alle RTG-apps: de leverancier-app, de PDA en de Business Pass g... |
| `borden-02.js` | de knoppen op een bord binden |

## `shared/bureaupda.js`

`public/shared/bureaupda/` -- 2 delen, 248 regels in de delen

| deel | onderwerp |
|---|---|
| `bureaupda-01.js` | DE BUREAU-PDA -- één scherm voor de drie ontwerpbureaus van de kantoren |
| `bureaupda-02.js` | De bureau-PDA, deel 2: de werking |

## `shared/clipdeler.js`

`public/shared/clipdeler/` -- 2 delen, 230 regels in de delen

| deel | onderwerp |
|---|---|
| `clipdeler-01.js` | DE CLIPDELER -- korte video's die het toestel van de maker nooit verlaten |
| `clipdeler-02.js` | de ontvangende kant van een gedeelde clip |

## `shared/cookie.js`

`public/shared/cookie/` -- 2 delen, 137 regels in de delen

| deel | onderwerp |
|---|---|
| `cookie-01.js` | Functionele-opslagmelding |
| `cookie-02.js` | Positioneert de toestemmingsbediening veilig boven vaste schermlagen |

## `shared/deelmenu.js`

`public/shared/deelmenu/` -- 3 delen, 395 regels in de delen

| deel | onderwerp |
|---|---|
| `deelmenu-01.js` | Het deelmenu: een app-pagina met veel delen wordt een menu met EEN deel tegelijk, zoals een echt werksysteem -- in pl... |
| `deelmenu-02.js` | Het menu van DEZE ronde: de balk op het scherm plus de API die window.RTGDeel uitdeelt |
| `deelmenu-03.js` | DEEL 3: het menu in leven houden |

## `shared/drie.js`

`public/shared/drie/` -- 2 delen, 256 regels in de delen

| deel | onderwerp |
|---|---|
| `drie-01.js` | Drie: de kleine, huiseigen 3D-laag van RTG |
| `drie-02.js` | de buffers van een mesh naar de GPU |

## `shared/edge/blikveld.js`

`public/shared/edge/blikveld/` -- 2 delen, 186 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | HET EDGE BLIKVELD -- wat de Edge op dit moment van de werkelijkheid ziet |
| `01.js` | Brongebonden blikvelditems, hoofdacties en voortzettingen voor Edge en Rahul lezen |

## `shared/edge/rahulzicht.js`

`public/shared/edge/rahulzicht/` -- 2 delen, 197 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Positieve, vluchtige Rahul-projectie van Edge en Workspace |
| `01.js` | Begrensde contextvelden met hun herkomst projecteren naar het Rahul-zicht |

## `shared/gebaar.js`

`public/shared/gebaar/` -- 8 delen, 1129 regels in de delen

| deel | onderwerp |
|---|---|
| `gebaar-01.js` | RTG Gebaren -- deel 1: de kern, de tekens en het licht |
| `gebaar-02.js` | Vervolg van gebaar-01: WAT ER ONDER EEN REGEL LIGT -- de lade zelf, het openen en sluiten, het uitvoeren en de weg terug |
| `gebaar-02b.js` | Vervolg van gebaar-02: HET SLEPEN ZELF |
| `gebaar-03.js` | Vervolg van gebaar-02: DE TIK, DE GREEP EN DE TOETSEN -- alle wegen naar dezelfde acties die geen veeg zijn |
| `gebaar-03b.js` | Vervolg van gebaar-03: VASTHOUDEN, in zijn twee betekenissen |
| `gebaar-04.js` | Slot van de gebarenlaag: DE ACTIELADE en de deur naar buiten |
| `gebaar-04b.js` | Slot van de gebarenlaag, deel twee: WAT EEN SCHERM ERVAN ZIET |
| `gebaar-04c.js` | Slot van de gebarenlaag, deel drie: DE VEEG DIE DE SERVER RAAKT |

## `shared/geluid.js`

`public/shared/geluid/` -- 2 delen, 212 regels in de delen

| deel | onderwerp |
|---|---|
| `geluid-01.js` | RTG Geluid: de altijd-aanwezige geluidsmotor van het huis |
| `geluid-02.js` | audio-focus: wijken voor een ander geluid |

## `shared/glyf.js`

`public/shared/glyf/` -- 3 delen, 242 regels in de delen

| deel | onderwerp |
|---|---|
| `glyf-01.js` | RTG Glyfen: één gedeelde, ingetogen lijn-iconenset in huisstijl - de plek van de vroegere emoji op de app-tegels |
| `glyf-02.js` | elk glyf op een 24x24-raster; alleen paden/vormen, de <svg>-jas komt hieronder |
| `glyf-03.js` | De <svg>-jas als string (voor code die HTML samenstelt i.p.v |

## `shared/handenvrij-balk.js`

`public/shared/handenvrij-balk/` -- 3 delen, 250 regels in de delen

| deel | onderwerp |
|---|---|
| `handenvrij-balk-01.js` | Muisvrij bedienen, deel 2: de balk |
| `handenvrij-balk-01b.js` | Gecontroleerde legacy-fallback totdat de host zelf is gemigreerd |
| `handenvrij-balk-02.js` | Alles wat geen navigatie is, gaat hiernaartoe: onveranderd naar Rahul, met de eigen inlog |

## `shared/handenvrij-bureau.js`

`public/shared/handenvrij-bureau/` -- 2 delen, 220 regels in de delen

| deel | onderwerp |
|---|---|
| `handenvrij-bureau-01.js` | Muisvrij bedienen, deel 7: het bureaublad |
| `handenvrij-bureau-02.js` | de maat-greep rechtsonder in het gesprek |

## `shared/handenvrij-scherm.js`

`public/shared/handenvrij-scherm/` -- 2 delen, 192 regels in de delen

| deel | onderwerp |
|---|---|
| `handenvrij-scherm-01.js` | Muisvrij bedienen, deel 5: het scherm van Rahul zelf |
| `handenvrij-scherm-02.js` | iets anders staat op vol scherm |

## `shared/i18n.js`

`public/shared/i18n/` -- 9 delen, 1869 regels in de delen

| deel | onderwerp |
|---|---|
| `i18n-00.js` | De vertaalkast van de browser: vertaalde interface die een NAVIGATIE overleeft |
| `i18n-00a.js` | DE MEEGELEVERDE TAALSCHIL -- vertaling zonder netwerk |
| `i18n-00aa.js` | Generated from server/talen.js |
| `i18n-00ab.js` | Code-controlled shared UI copy |
| `i18n-00b.js` | De LEZER van de automatische UI-vertaling voor de volledige RTG-schermfamilie |
| `i18n-00c.js` | De SCHRIJVER van de automatische vertaallaag: tonen, herstellen, groeperen, opvragen en de taalwissel |
| `i18n-01.js` | RTG i18n, taalkeuze + automatische detectie voor de website en alle apps |
| `i18n-02.js` | spreken: de eigen stem invullen en meteen laten herkennen |
| `i18n-03.js` | De keuze mag nooit de pagina gijzelen: klik ernaast = huidige taal houden |

## `shared/interface/modules/travel.js`

`public/shared/interface/modules/travel/` -- 2 delen, 143 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | TravelOS Living Module boven de bestaande Reisbureau-API |
| `01.js` | Reisaanvragen uitvoeren, de uitkomst tonen en de widgetvoortzetting bijwerken |

## `shared/interface/workspace-composer.js`

`public/shared/interface/workspace-composer/` -- 2 delen, 162 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Persoonlijke compositie van Adaptive Workspace |
| `01.js` | Werkplekken samenstellen: aanmaken, verplaatsen, sluiten en sjablonen toepassen |

## `shared/interface/workspace-continuity.js`

`public/shared/interface/workspace-continuity/` -- 2 delen, 198 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | RTG WORKSPACE CONTINUITY |
| `01.js` | Werkplekcheckpoints bewaren en herstellen met revisie- en generatiebewaking |

## `shared/interface/workspace-runtime.js`

`public/shared/interface/workspace-runtime/` -- 3 delen, 234 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Widgetruntime initialiseren en definities koppelen aan hun vaste identiteit |
| `00a-instances.js` | Alleen identiteit en appsoort reizen in de bestaande compositie mee |
| `01.js` | Widgetinstanties openen, toestand toepassen, acties doorgeven en opruimen |

## `shared/interface/world-desktop-frame.js`

`public/shared/interface/world-desktop-frame/` -- 2 delen, 244 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Same-origin legacy app surface |
| `01.js` | Opent en herstelt wereldpanelen binnen het gedeelde bureaublad |

## `shared/interface/world-widget-surfaces.js`

`public/shared/interface/world-widget-surfaces/` -- 2 delen, 159 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Gedeelde widgetbediening en de compacte agenda-, hervat- en notitieoppervlakken |
| `01.js` | Reis-, personen-, geld- en documentoppervlakken van de wereldwidgets tekenen |

## `shared/ios.js`

`public/shared/ios/` -- 5 delen, 744 regels in de delen

| deel | onderwerp |
|---|---|
| `ios-01.js` | De iOS-laag, het gedrag |
| `ios-01b.js` | De iOS-laag, deel 1b: DE BALK |
| `ios-02.js` | Zoekvelden en filterrijen horen niet op de balk zelf maar eronder -- dat is waar Mail en Berichten ze zetten |
| `ios-02b.js` | Afgesplitst van ios-02.js, dat over de 10 KB ging toen de bijregels van de kop meeverhuisden |
| `ios-03.js` | de randveeg: vanaf de schermrand naar binnen vegen |

## `shared/klok.js`

`public/shared/klok/` -- 5 delen, 577 regels in de delen

| deel | onderwerp |
|---|---|
| `klok-01.js` | De RTG-klok: EEN klok voor het hele besturingssysteem |
| `klok-01b.js` | Vervolg van klok-01: het glas en de rest van de ringstijl |
| `klok-02.js` | de wijzerplaat tekenen |
| `klok-02b.js` | de wijzers: slank, gepolijst goud met een lume-kanaal |
| `klok-03.js` | de wijzers laten draaien |

## `shared/klok3d.js`

`public/shared/klok3d/` -- 2 delen, 263 regels in de delen

| deel | onderwerp |
|---|---|
| `klok3d-01.js` | De RTG-klok als 3D-skelethorloge: een progressieve verrijking boven de bestaande wijzerplaat (shared/klok.js) |
| `klok3d-02.js` | kleur die meeademt met de dagkleur, maar goud blijft |

## `shared/levendekleur.js`

`public/shared/levendekleur/` -- 2 delen, 263 regels in de delen

| deel | onderwerp |
|---|---|
| `levendekleur-01.js` | De levende grond van de hele ROS |
| `levendekleur-02.js` | toepassen |

## `shared/media.js`

`public/shared/media/` -- 2 delen, 194 regels in de delen

| deel | onderwerp |
|---|---|
| `media-01.js` | DE MEDIAPOORT -- de enige deur naar camera en microfoon |
| `media-02.js` | DE MELDING, op het moment van gebruik -- geen banner die je een half uur eerder wegklikte |

## `shared/metgezel.js`

`public/shared/metgezel/` -- 5 delen, 270 regels in de delen

| deel | onderwerp |
|---|---|
| `metgezel-00.js` | De metgezel: Rahul + Samen, op elke app-pagina |
| `metgezel-01.js` | Samen-presentatie komt op iedere host uit de centrale DS-component |
| `metgezel-01b.js` | Bestaande DOM- en sleepbouwstenen; presentatie komt uit het DS |
| `metgezel-03.js` | Samen: meekijken en samen doen (alleen leden) |
| `metgezel-03b.js` | Live Samen-meldingen en de waarschuwing bij een onbeveiligd app-adres |

## `shared/mond.js`

`public/shared/mond/` -- 3 delen, 396 regels in de delen

| deel | onderwerp |
|---|---|
| `mond-01.js` | De RTG-signatuurmond: EEN mond voor het hele systeem, nu in 3D |
| `mond-01b.js` | vanaf hier: alleen in de browser |
| `mond-02.js` | 2D-terugval: hetzelfde gezicht, dezelfde spraak, zonder WebGL |

## `shared/qr.js`

`public/shared/qr/` -- 2 delen, 353 regels in de delen

| deel | onderwerp |
|---|---|
| `qr-01.js` | RTG QR: een eigen QR-code-codec (encode + decode), i.p.v |
| `qr-02.js` | de zigzag: de bits in de QR-matrix leggen |

## `shared/rahul-tab.js`

`public/shared/rahul-tab-entry/` -- 2 delen, 144 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Initialiseert de gedeelde Rahul-tab voor contextuele ondersteuning |
| `01.js` | Opent Rahul met de actuele appcontext en herstelt de vorige focus |

## `shared/rahul-tab/brengen.js`

`public/shared/rahul-tab/brengen/` -- 3 delen, 309 regels in de delen

| deel | onderwerp |
|---|---|
| `01-zoek.js` | RAHUL BRENGT U NAAR DE ACTIE, en daar houdt hij op |
| `02-aankomst.js` | AANKOMEN: de knop vinden, een dicht deel openen, de focus zetten en zeggen waar u staat |
| `03-reis.js` | Ernaartoe. Staat u er al, dan alleen in beeld; anders reist het doel mee in |

## `shared/rahul-tab/style-base.js`

`public/shared/rahul-tab/style-base/` -- 2 delen, 45 regels in de delen

| deel | onderwerp |
|---|---|
| `01-tab-kop.js` | Rahul-presentatie: DS gebruikt canonieke componenten, legacy behoudt zijn bestaande visuele contract totdat de host m... |
| `02-werkruimte.js` | Beschrijft de visuele werkruimte van de gedeelde Rahul-tab |

## `shared/rahulpoort.js`

`public/shared/rahulpoort/` -- 2 delen, 239 regels in de delen

| deel | onderwerp |
|---|---|
| `rahulpoort-01.js` | DE RAHUL-POORT -- inloggen als een gesprek, ook op de werkschermen |
| `rahulpoort-02.js` | het gesprek in stappen |

## `shared/randen.js`

`public/shared/randen/` -- 2 delen, 223 regels in de delen

| deel | onderwerp |
|---|---|
| `01-laden.js` | De bovenrand opent bestaande instellingen met haal of toetsenbord |
| `02-bediening.js` | wat er te openen valt |

## `shared/rtg-edge-2-loader.js`

`public/shared/rtg-edge-2-loader/` -- 2 delen, 228 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | Edge in de applicatieschil |
| `01.js` | Edge bij vensters en werkruimtes |

## `shared/rtg-edge-smart-menu.js`

`public/shared/rtg-edge-smart-menu/` -- 3 delen, 315 regels in de delen

| deel | onderwerp |
|---|---|
| `rtg-edge-smart-menu-00.js` | Twee gezichten, één hamburger: lokale context en heel RTG blijven in het bestaande Edge-menu |
| `rtg-edge-smart-menu-01.js` | Dezelfde appcatalogus als de widgets: mobiel mag geen apps verliezen |
| `rtg-edge-smart-menu-02.js` | Vult het intelligente Edge-menu met contextuele bestemmingen |

## `shared/rtg-editorial-v4.js`

`public/shared/rtg-editorial-v4/` -- 2 delen, 297 regels in de delen

| deel | onderwerp |
|---|---|
| `rtg-editorial-v4-01.js` | Editorial V4 presentatiehelpers: titel, beeld, sectiekop en gedeelde kopacties |
| `rtg-editorial-v4-02.js` | Editorial V4 annotatie en levenscyclus: eigenaarschap, viewport en herstel |

## `shared/rtg-schil.js`

`public/shared/rtg-schil/` -- 8 delen, 816 regels in de delen

| deel | onderwerp |
|---|---|
| `01-kern.js` | RTG Spatial Shell: de laag die van de desktop een werkruimte maakt |
| `02-indeling.js` | de indeling -- De console is het ANKER en schuift naar waar hij het minst stoort (WERKRUIMTE.md par |
| `03-surfaces.js` | surfaces: een venster openen, sluiten en naar voren halen |
| `04-slepen.js` | verplaatsen: een surface aan zijn gouden greep verslepen |
| `05-context.js` | context linking -- De shell stuurt alleen een VERWIJZING rond: soort, id, label |
| `06-werkruimtes.js` | werkruimtes -- Stap 5 uit WERKRUIMTE.md |
| `06b-objecten.js` | objecten tussen apps -- Stap 7 uit WERKRUIMTE.md |
| `07-start.js` | opstarten -- Dit deel sluit de omhulsel-functie af en hangt RTGSchil op |

## `shared/rtghorloge.js`

`public/shared/rtghorloge/` -- 4 delen, 474 regels in de delen

| deel | onderwerp |
|---|---|
| `rtghorloge-01.js` | Het RTG-signatuurhorloge: een compleet, opengewerkt (skeleton) horloge dat naast de Rahul-lippen het tweede gezicht v... |
| `rtghorloge-02.js` | toegepaste baton-indexen (AP), dubbel op 12 |
| `rtghorloge-03.js` | een heel lichte saffier-sheen bovenop alles |
| `rtghorloge-04.js` | het gaande werk: de middelpunten liggen op EXACT meshende afstand -- voor elk grijpend paar geldt afstand = steekstra... |

## `shared/sprong.js`

`public/shared/sprong/` -- 3 delen, 309 regels in de delen

| deel | onderwerp |
|---|---|
| `sprong-01.js` | DE SPRONG -- een tik naar elke functie, vanaf elk scherm |
| `sprong-02.js` | deel 2: de vorm (stijl) |
| `sprong-03.js` | deel 3: de lijst en wat een tik doet |

## `shared/sterren.js`

`public/shared/sterren/` -- 3 delen, 341 regels in de delen

| deel | onderwerp |
|---|---|
| `sterren-01.js` | RTG Sterrenhemel: een diepe, levende sterrenkoepel in huisstijl - de rust van een Rolls-Royce Starlight-hemel, maar d... |
| `sterren-02.js` | de waarnemer: eerst een schatting uit de tijdzone, daarna (na toestemming) de echte locatie |
| `sterren-03.js` | Afgesplitst van sterren-02.js, dat over de 10 KB ging toen het stofveld van een gebakken plaatje een bewegend veld werd |

## `shared/teamcall.js`

`public/shared/teamcall/` -- 3 delen, 269 regels in de delen

| deel | onderwerp |
|---|---|
| `teamcall-01.js` | De teamcall: echt (video)bellen op de werkvloer via WebRTC |
| `teamcall-01b.js` | TeamCall-presentatie staat in het bestaande Design System |
| `teamcall-02.js` | de publieke knoppen |

## `shared/uitvoer.js`

`public/shared/uitvoer/` -- 3 delen, 312 regels in de delen

| deel | onderwerp |
|---|---|
| `uitvoer-01.js` | Uitvoer: uw gegevens meenemen uit elke app |
| `uitvoer-01b.js` | Uitvoer: bediening, dialoog en feedback |
| `uitvoer-02.js` | Herstelt de gedeelde inhoudslaag voor zelfstandige applicaties |

## `shared/verbinding.js`

`public/shared/verbinding/` -- 2 delen, 359 regels in de delen

| deel | onderwerp |
|---|---|
| `verbinding-01.js` | Gedeelde verbindingslaag voor alle apps |
| `verbinding-02.js` | Gedeelde presentatie binnen dezelfde verbindingsowner |

## `shared/wereldschil.js`

`public/shared/wereldschil/` -- 2 delen, 259 regels in de delen

| deel | onderwerp |
|---|---|
| `00.js` | DE WERELDSCHIL: het gedrag |
| `01.js` | Bouwt de gedeelde wereldnavigatie met toegankelijke bediening |

## `shared/werkos.js`

`public/shared/werkos/` -- 7 delen, 455 regels in de delen

| deel | onderwerp |
|---|---|
| `werkos-01.js` | RTG Werk-OS |
| `werkos-01b.js` | WerkOS-commandobalk, Command Center en tabletindeling wonen in /ds/componenten/werkos.css; dit bundeldeel blijft als... |
| `werkos-01bb.js` | WerkOS mobiel woont in /ds/componenten/werkos.css; dit bundeldeel blijft als expliciete historische naad voor de best... |
| `werkos-01c.js` | WerkOS-beweging, rail en contextpresentatie: /ds/componenten/werkos.css |
| `werkos-02.js` | Command Center |
| `werkos-03.js` | bouwen en spiegelen |
| `werkos-04.js` | DE BORDSCHIL: het vlak dat over de app komt met de werkvlakken erin |

## `shared/zaakcommand.js`

`public/shared/zaakcommand/` -- 4 delen, 463 regels in de delen

| deel | onderwerp |
|---|---|
| `zaakcommand-01.js` | DE REGIE VAN DE ZAAK -- één weergave, twee huizen |
| `zaakcommand-02.js` | De Regie van de zaak, deel 2: de werkplekken zelf |
| `zaakcommand-03.js` | De Regie van de zaak, deel 3: zoeken en het objectdossier |
| `zaakcommand-04.js` | De Regie van de zaak, deel 4: rechtzetten en de regels |

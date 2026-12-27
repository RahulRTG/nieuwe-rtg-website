# RTG Marketingteam — één marketingafdeling per zaak, in WorkOS

Status: richtingsdocument, 18 december 2026. De eigenaar nam dezelfde dag de
vier besluiten uit par. 3 en gaf opdracht om te bouwen (par. 3.0); de bouw
volgt de volgorde van par. 4. Dit document meet wat er al is en legt vast wat
er gebouwd wordt. Net als `CONCIERGE.md` krijgt elk onderdeel een van vier
standen: **staat**, **een stap weg**, **vraagt een besluit** of **jaren weg**.

> Een ondernemer zonder marketingafdeling krijgt er een. Hij vertelt één keer
> wie hij is, wat hij aanbiedt en wat hij nooit zegt; daarna stellen de
> agents voor, en hij keurt goed. Niets gaat vanzelf de deur uit.

De aanleiding is een veelgedeeld schema, *One-Person Marketing Team*: één
persoon met zeven afdelingen van elk vijf AI-agents (research, creatie,
distributie, e-mail, leads, zoeken & website, analytics), gevoed door een
klantenbestand, een kennisbank van 24 bestanden en een ochtendoverzicht, met een
menselijke overdracht onderaan. De eigenaar wil dat WorkOS dit aan elke zaak op
RTG kan bieden.

De toetsvraag uit `PLATFORM.md` stuurt dit hele document: **is dit een
zelfstandige capability, of een tweede ingang naar dezelfde?** Het antwoord is
allebei. Ongeveer de helft van de agents bestaat al als capability van een
andere eigenaar (creator-laag, website-maker, RTMAIL, agenda, Directpay, Loop
Fabric). Die worden *aangesloten*, niet opnieuw gebouwd. Nieuw is alleen wat er
in het schema in het midden staat: de laag die ze per zaak bundelt, plus een
handvol agents die nergens bestaan.

---

## 0. De meting: wat er vandaag staat

Gemeten op de modulekoppen en de code, 18 december 2026. Niet elke functie is
in de draaiende app nagelopen; wat hier **staat** heet, staat in de server,
niet noodzakelijk in een scherm van WorkOS.

### 0.1 Research & Content

| agent | stand | waar |
|---|---|---|
| Trend Spotter | een stap weg | alleen de viraliteitsdrempel van De Salon (`kern/salonviraal.js`); geen trendlezing voor een zaak |
| Audience Researcher | een stap weg | totalen in `kern/bedrijfsmaat/maten-markt.js` en `maten-klantwaarde.js`; het klantenboek (`kern/klantenboek.js`) op codenaam |
| Keyword Finder | vraagt een besluit | geen enkele SEO-functie; zie par. 3.4 |
| Post Writer | staat | `kern/creator-content.js` (ideeën en scripts, lokaal sjabloon zonder model), `kern/webmaker-ai.js` |
| Email Writer | een stap weg | `kern/rtmail-schrijf.js` heeft concepten en uitgesteld verzenden; `kern/rtmail-ai.js` vat samen maar schrijft niet |

### 0.2 Creative Studio

| agent | stand | waar |
|---|---|---|
| Video Maker / Editor | staat, smal | `kern/clips-studio.js`: knippen als begin en eind, geluid, ondertitels (`kern/ondertitels.js`). Het beeld staat alleen op het toestel van de maker |
| Graphic Designer | een stap weg | Atelier en Ontwerpstudio zijn productontwerp (mode, jachten). Beeld komt uit `kern/salonpromo.js`: Salon-foto's met naamsvermelding en het eigen campagnebeeld |
| Voiceover | jaren weg | `kern/spraaktekst.js` doet het omgekeerde; lokale tekst-naar-spraak bestaat niet |
| Approval Desk | een stap weg | het patroon bestaat bij de Foundation: publieke berichten gaan pas na landelijke goedkeuring de deur uit (`kern/rtfos/berichten.js`). Voor zaken bestaat het niet |

### 0.3 Distribution & Community

| agent | stand | waar |
|---|---|---|
| Scheduler | een stap weg | publiceren op een gekozen moment (`kern/webmaker-plan.js`), later verzenden in RTMAIL, de contentkalender van de creator. Drie klokken, geen gezamenlijke planning |
| Short-/Long-form Poster | staat binnen het huis, vraagt een besluit erbuiten | binnen: De Salon. `server/opzet/salonregel.js` zegt het letterlijk: *"elke partner doet zijn marketing, producten en folders via De Salon"*. Erbuiten (TikTok, Instagram, LinkedIn, YouTube): geen enkele koppeling; zie par. 3.1 |
| Comment & DM Agent | een stap weg | DM's bestaan (`kern/sociaal.js`), een agent die een antwoord voorstelt niet |
| Escalation | een stap weg | de servicelaag (`SERVICE.md`), niet aangesloten op marketing |

### 0.4 Email & Nurture

| agent | stand | waar |
|---|---|---|
| Newsletter | een stap weg | `nieuwsbrief` is een berichtweg bij de Foundation (`kern/rtfos/berichten.js`) en School (`server/school/omroep.js`), niet voor zaken |
| Sequences | een stap weg | `kern/automatisering.js` heeft draaiboeken (welkom, personeel, facturen, inkoop, btw), elk "bereidt voor en bericht"; geen enkel marketingdraaiboek |
| Lead Magnet | een stap weg | het websiteformulier bestaat; een download in ruil voor een adres niet |
| Segmenter | vraagt een besluit | zie par. 3.2 |
| Win-Back | vraagt een besluit | hangt aan dezelfde vraag als de Segmenter |

### 0.5 Leads & Booking — de sterkste afdeling

| agent | stand | waar |
|---|---|---|
| Lead Catcher | staat | het formulier van de website-maker (`kern/webmaker-meting.js` telt de berichten), aanvragen uit de Mall (`/apps/leverancier-aanvragen.html`) |
| Lead Scorer | vraagt een besluit | zie par. 3.2 |
| Call Booker | staat | `kern/agenda-pro.js` (uitnodigen op codenaam, ICS), `kern/reservering/` |
| Reminder | staat | herinneringen in `kern/agenda-pro.js` |
| Payment Link | staat | betaalverzoek op codenaam in `kern/directpay/verzoek.js` |

### 0.6 Search & Website

| agent | stand | waar |
|---|---|---|
| SEO Writer, Rank Tracker | vraagt een besluit | sites staan op `naam.rtg`, alleen leesbaar voor ingelogde leden. Een eigen domein (`kern/webdomein.js`) staat standaard uit en is een boardroombesluit |
| Page Updater | staat | live blokken in `kern/webplatform.js`, `kern/webmaker-ai.js` ("maak het luxer"), merken met vestigingen in `kern/webmerk.js` |
| Repurposer | een stap weg | nergens; de bloktaal is wel gedeeld tussen website, krant (`kern/journalistiek.js`) en Salon |
| Lead Forms | staat | formulierblok in de website-maker |

### 0.7 The Analytics Loop

| agent | stand | waar |
|---|---|---|
| Post Analyst | staat, smal | `kern/webmaker-meting.js` telt bezoeken per pagina en dag, bewust zonder bezoekers; Salon-betrokkenheid in `kern/salonviraal.js` |
| Call Tracker | werkt | `kern/marketing/campagnes.js`: boekingen en reserveringen per campagnelink, alleen totalen (par. 6.6a) |
| Revenue Tracker | staat | `kern/bedrijfsmaat/` voor een zaak; `kern/rtgcampagne.js` + `kern/rtgboek.js` + `kern/aanmeldkanaal.js` voor RTG zelf (kosten en telling per campagne, nooit per lid) |
| Email Analyst | werkt | `kern/marketing/kliks.js`: kliks per mail, nooit wie (par. 6.6a) |
| Loop Feeder | staat | `kern/creator-groei.js` (doel → proef → waarneming → evaluatie, append-only) en `kern/loop-fabric/` |

### 0.8 De bovenlaag van het schema

| onderdeel | stand | waar |
|---|---|---|
| System of record | staat, op codenaam | klantenboek, orders, boekingen; geen marketing-CRM, en dat hoort zo (par. 2) |
| "Rules once" + kennisbank van 24 bestanden | een stap weg | per zaak bestaat alleen een huisstijl (`merkHuisstijl` in `kern/webmaker.js`). Een merkdossier dat elke agent leest bestaat niet. **Dit is de belangrijkste ontbrekende bouwsteen** |
| "What you see every morning" | een stap weg | `kern/ochtendkaart.js` bestaat voor personeel, als *lezing* zonder eigen data; dat is precies het goede model |
| Human handoff | staat | het is het ontwerp van het huis: `kern/agent.js` ("niets gaat vanzelf de deur uit"), `creator-content.js` ("er is niets gepubliceerd") |
| Signal, Render, Lead, Agent servers | geen apart onderdeel nodig | dit is in het schema infrastructuur; hier is dat `kern/ai` (lokaal eerst, `LOCAL_AI_URL`), SSE en de bestaande opslag |

**Telling.** Van de 35 agents (Video Maker en Editor, en Short- en Long-form
Poster, tellen elk als twee): 14 staan, 13 zijn een stap weg, 7 vragen een
besluit, 1 is jaren weg. Van de 14 die staan zijn er vier smal (video en
editor, de post-analist) of alleen binnen het huis (de twee posters). Wat
"staat" is ook nergens als marketing aan een zaak aangeboden: het staat bij
een andere eigenaar.

---

## 1. Eén laag, geen vijfendertig apps

Het schema tekent 35 agents. Zo bouwen zou 35 tweede ingangen geven naar
capabilities die al een eigenaar hebben, en dat is precies wat
`SCHERMEIGENAAR.json` tegenhoudt. De laag bestaat daarom uit drie nieuwe dingen
en verder alleen uit aansluitingen:

1. **Het merkdossier** (par. 1.1) — wat de zaak één keer vertelt.
2. **De marketingbalie** (par. 1.2) — één wachtrij van voorstellen waar de
   ondernemer goedkeurt, aanpast of afwijst.
3. **De marketingochtend** (par. 1.3) — een lezing op wat er al staat.

De agents zelf zijn geen apps maar **voorstelmakers**: functies die uit het
merkdossier en uit een bestaande bron een voorstel maken en dat bij de balie
neerleggen. Wie het voorstel uitvoert, is de bestaande eigenaar: een Salon-post
gaat via De Salon, een mail via RTMAIL, een pagina via de website-maker, een
afspraak via de agenda, een betaalverzoek via Directpay.

### 1.1 Het merkdossier

Het schema noemt acht mappen: `/voice /offer /rules /audience /content
/channels /compliance /reporting`. Hier worden dat velden van één dossier per
zaak, met een versie:

| map | hier | al te vullen uit |
|---|---|---|
| voice | toon (je/u), woorden die wel en niet passen, voorbeeldzinnen | — (de ondernemer) |
| offer | wat de zaak verkoopt, met prijzen | zaakprofiel, menu, winkelcatalogus, `commerce/koopbaar.js` |
| rules | wat de zaak nooit zegt of belooft | de huisregels van RTG staan er vast in en zijn niet uit te zetten (par. 2) |
| audience | voor wie, in woorden, niet als lijst van mensen | — (de ondernemer); totalen uit `bedrijfsmaat` als spiegel |
| content | wat al gepubliceerd is | Salon-posts van de zaak, website, krant |
| channels | waar de zaak publiceert | De Salon, `naam.rtg`, RTMAIL; extern alleen na par. 3.1 |
| compliance | genre-eisen | `kern/aanmeldingen/bewijs.js`, `kern/persoonseis.js` |
| reporting | welke cijfers de ondernemer wil zien | `bedrijfsmaat`-definities |

Het dossier bezit niets wat al een eigenaar heeft: *offer* en *compliance*
zijn verwijzingen, geen kopie, net als de live blokken van `webplatform.js`.
Wat de ondernemer zelf schrijft (voice, rules, audience) is het enige nieuwe.

Het dossier gaat nooit in zijn geheel naar een extern model. Wat een agent
meekrijgt, kiest het contextpakket (`kern/ai/contextpakket.js`), lokaal eerst,
en zonder model draait elke agent op een sjabloon, zoals
`creator-content.js` al doet.

### 1.2 De marketingbalie

Eén wachtrij per zaak. Een voorstel heeft een soort (post, mail, pagina,
antwoord, aanbieding), een concept, een bron (welke agent, welke dossierversie,
welke gegevens), een kanaal en een voorgesteld moment. De ondernemer of een
gemachtigde medewerker keurt goed, past aan of wijst af. Pas bij akkoord gaat
het naar de eigenaar van het kanaal.

Het patroon bestaat twee keer: de inkoopvoorstellen van `kern/agent.js` en de
grendel op publieke berichten in `kern/rtfos/berichten.js`. De balie is geen
derde motor maar dezelfde vorm voor marketing; bij de uitwerking moet eerst
gemeten worden of een van die twee de motor kan zijn (`LAT.md` regel 4).

Wie mag goedkeuren is een recht in de werkruimte (`kern/workspace-rechten.js`),
geen nieuwe rolstructuur.

**Besluitcontract (herstelbron, 20 december 2026).** Aanpassen en goedkeuren
vragen `gezienConcept`: exact de tekst uit de eigen lezing. Ontbreekt die of
heeft iemand tussendoor gewijzigd, dan volgt 409 zonder wijziging of
overdracht. Het scherm leest opnieuw; het probeert het akkoord niet stil
opnieuw. Na zelf aanpassen geldt de teruggelezen, bewaarde tekst. Het actuele
merkdossier wordt bij goedkeuren opnieuw getoetst, inclusief de gekozen
uitgang. Een ingetrokken kanaal laat het voorstel op `wacht`.

De Salon-eigenaar controleert de volledige post vóór enig effect: maximaal
600 tekens. Zijn pure voorcontrole wordt ook door de balie gebruikt; een te
lange tekst blijft daar op `wacht` tot de manager hem aanpast. De directe
Salon-deur gebruikt dezelfde grens en kapt de tekst evenmin stil af.

### 1.3 De marketingochtend

Het schema eindigt in "what you see every morning". Dat wordt een kaart naast
de ochtendkaart van het personeel, en met dezelfde drie regels: hij bezit niets
en schrijft niets; "alles loopt" staat er alleen als elke regel gemeten is; en
een vermoeden heet een vermoeden. Inhoud: wat er op de balie wacht, wat er
gisteren gepubliceerd is, de tellingen van site en Salon, nieuwe aanvragen en
boekingen, omzet uit `bedrijfsmaat`.

De uitgang legt `afhandeling` vast als `concept`, `bezorgd` of `geplaatst`.
Conceptopslag in RTMAIL of de website telt apart als klaargezet; alleen een
bezorgde draaiboekmail of geplaatste post telt als naar buiten gegaan. De
ochtend leidt dit niet af uit de toelichting. Bij oude of onbekende
afhandeling blijft publicatie of verzending onbekend; lezen herschrijft geen
historie. Deze bronreparatie vraagt nog toetsing op de gezamenlijke kandidaat.

---

## 2. De grenzen

Deze gelden vóór elke functie. Waar een agent uit het schema botst met een
grens, vervalt de agent of krijgt hij een smallere vorm. De grens schuift niet.

1. **Niets gaat vanzelf de deur uit.** Elke publicatie, elke mail en elk
   antwoord aan een klant is een voorstel tot een mens akkoord geeft. Er is
   geen "automatisch posten"-schakelaar, ook niet per kanaal.
2. **Codenamen blijven codenamen.** Geen agent krijgt echte namen; mails gaan
   via RTMAIL op codenaam, zoals de draaiboeken al doen.
3. **Tellen, niet volgen.** Wat `webmaker-meting.js` en `aanmeldkanaal.js`
   zeggen, geldt hier: een telling van gebeurtenissen, geen dossier van wie
   wat deed. Geen trackingpixel, geen terugkerende bezoeker, geen herkomst per
   lid.
4. **Geen verslavende patronen.** Geen kunstmatige urgentie ("nog 2 plekken!"
   als het niet waar is), geen afteltimers, geen nep-schaarste. Een Trend
   Spotter die dat soort teksten voorstelt, is fout.
5. **De huisregels staan in elk dossier en zijn niet uit te zetten.** Geen
   echte hotel- of luchtvaartmerken als bevestigde partner, nooit beloven dat
   een boeking verwerkt is, en een zaak mag nooit toegang tot een RTG-pas
   beloven.
6. **Beeld volgt de merkregel.** Agents gebruiken alleen beeld uit
   `salonpromo.js` of eigen media van de zaak, met naamsvermelding; geen stock,
   geen extern beeld.
7. **Fiscale uitspraken dragen hun klasse.** Een agent die iets over btw of
   prijzen zegt, sluit af met de zin van zijn klasse uit
   `kern/fiscaal/zekerheid.js`.

---

## 3. Wat de eigenaar moet beslissen

Vier vragen waar het schema vanuit een ander huis is getekend. Per vraag de
opties, de aanbeveling eerst.

### 3.0 De besluiten van de eigenaar (18 december 2026)

| vraag | besluit |
|---|---|
| 3.1 publiceren buiten RTG | **a, concept klaarzetten.** De eigenaar liet de keuze aan het advies; het past bij "alles intern": geen koppeling en geen sleutel van een extern platform in het huis |
| 3.2 segmenten | **a, regels en geen profielen.** Geen score per persoon; win-back mag als regel |
| 3.3 mailstatistieken | **a, alleen kliks, per mail.** Geen opens, niets per ontvanger |
| 3.4 SEO | **intern.** De eigenaar wil alles intern en de RTG-browser veel meer en beter gebruiken. Er komt dus geen SEO voor het open web; de Search-afdeling werkt aan vindbaarheid in de RTG-browser (par. 3.5) |

Met de keuze voor bouwen is ook het besluit genomen dat `CONSOLIDATIE.md`
vraagt voor een nieuwe laag in WorkOS.

**Aanvulling op 3.2 (20 december 2026).** Bij het bouwen van de draaiboeken
besliste de eigenaar twee dingen:

- **Alleen na aanmelding.** Een mail van een draaiboek gaat alleen naar een lid
  dat zich zelf aanmeldde voor post van die zaak, in Mijn Mall onder "Post van
  zaken". Kopen is geen aanmelding en volgen op De Salon ook niet. Afmelden kan
  daar altijd, en elke mail zegt dat.
  Een persoonlijk account met eigen codenaam kan zijn toestemming lezen en
  wijzigen, ook met de gratis Community-laag of na verlies van een betaalde
  pas. Een bezoeker zonder account kan dit niet; de body kan nooit een andere
  codenaam als eigenaar kiezen.
- **Op verzoek van de manager.** Er is geen planner. De manager start een
  draaiboek en er komt één voorstel op de balie. Pas bij goedkeuren wordt de
  regel opnieuw geteld en verstuurd.

Bevinding die hier niet onder valt: de bestaande PR Plus-nieuwsbrief
(`server/routes/supplier/prplus.js`) mailt de volgers van een zaak op De
Salon, en ziet volgen dus wél als toestemming. Die is niet aangeraakt; of hij
dezelfde regel moet volgen, is een apart besluit.

### 3.1 Publiceren buiten RTG

Het schema post naar TikTok, YouTube, Instagram en LinkedIn. Hier gaat
marketing via De Salon, en het web is besloten.

- **a (aanbevolen): concept klaarzetten, de ondernemer post zelf.** De agent
  maakt een variant per extern formaat (lengte, beeldverhouding, ondertitels)
  en de ondernemer downloadt of kopieert hem. Geen koppeling, geen sleutels
  van derden in het huis. Kost weinig.
- **b: koppelingen per platform, na goedkeuring per post.** Vraagt OAuth per
  platform, sleutels in de kluis, netwerktoegang en een DPIA. Veel werk, en
  het maakt RTG afhankelijk van de API's van vier bedrijven.
- **c: alleen De Salon.** Het kleinst, maar dan is dit voor een zaak met
  klanten buiten RTG maar een half marketingteam.

Let op: De Salon staat volgens `CONSOLIDATIE.md` niet in de lanceerbare kern.
Zolang hij zijn productiepoort niet haalt, heeft de balie binnen het huis
alleen website en RTMAIL als kanaal.

### 3.2 Segmenteren, lead scoring en win-back

- **a (aanbevolen): segmenten zijn regels, geen profielen.** "Klanten die in
  de laatste 90 dagen niets kochten" is een vraag aan het klantenboek op het
  moment van verzenden; er wordt geen label en geen score per persoon
  bewaard. Win-back kan zo. Lead scoring niet: een aanvraag krijgt hooguit een
  *reden* ("vraagt naar een datum"), geen getal.
- **b: scores per persoon, op codenaam.** Gangbaar in marketingsoftware, maar
  een bewaarde score per mens is profilering, en dat gaat tegen privacy by
  design in.
- **c: geen segmenten.** Alleen mails aan iedereen die zich aanmeldde.

### 3.3 Mailstatistieken

- **a (aanbevolen): kliks tellen via een RTG-doorverwijzing, per mail, niet
  per ontvanger.** Opens meten niet.
- **b: opens en kliks per ontvanger.** Vraagt een trackingpixel; botst met
  grens 3.

### 3.4 SEO en zoekwoorden

SEO heeft alleen zin als een site buiten het huis te lezen is.

- **a (aanbevolen): uitstellen tot het besluit over eigen domeinen**
  (`webdomein.js`, boardroomfunctie `dom-eigendomein`). Tot dan krijgt
  `naam.rtg` alleen een interne zoekfunctie.
- **b: SEO voor sites met een eigen domein, nu.** Een SEO-schrijver die
  titels en beschrijvingen voorstelt is klein; een rank tracker vraagt een
  externe zoekdienst en dus netwerktoegang.

### 3.5 Vindbaarheid in de RTG-browser

De RTG-browser (`kern/webmaker-blader.js`) zoekt over titel, adres,
beschrijving en trefwoorden. De Search-afdeling gebruikt alleen inhoud die
de zaak zelf heeft vastgelegd en echte sitecijfers:

| agent uit het schema | hier |
|---|---|
| SEO Writer | stelt per site een korte beschrijving en trefwoorden voor, uit het merkdossier (offer, audience) en de pagina's. De ondernemer keurt goed; pas dan staan ze op de site |
| Keyword Finder | stelt trefwoorden voor uit de expliciete eigen site en het merkdossier, met die bronnen erbij; dit is geen meting van zoekvraag |
| Rank Tracker | telt per site hoe vaak hij in zoekresultaten verscheen en werd geopend, per dag, zonder bezoekers (zoals `webmaker-meting.js`) |

En de browser zelf: zoeken over titel, adres, beschrijving en trefwoorden, met
een eenvoudige en uitlegbare relevantie (exacte titel boven trefwoord boven
beschrijving). Geen betaalde plaatsing: een zaak koopt zich niet omhoog in de
zoekresultaten van het huis.

**Open onderdeel: geanonimiseerde marktbrede zoekvraag.** Dit blijft ontvangen
scope, maar heeft nog geen verantwoord ontwerp en bewijs. Vrije mislukte
zoektekst wordt daarom niet opgeslagen of aan zaken doorgegeven. Een
naamfilter of drie verzoeken maakt tekst niet anoniem. Oude vrije termen
worden niet meer gelezen; een volgende bestaande zoek-, trefwoord- of
wismutatie verwijdert hun oude opslag. Lezen voert die opruiming niet uit.
Eigen inhoudssuggesties en echte siteverschijningen voltooien dit open
onderdeel niet.

---

## 4. Volgorde

De besluiten van par. 3 zijn genomen (par. 3.0), en daarmee ook het besluit
dat `CONSOLIDATIE.md` vraagt voor een nieuwe laag. De rest van dat besluit
blijft gelden: elke stap heeft eigen groene toetsen, en naar `main` gaat het
pas na een expliciet integratiebesluit.

1. **Merkdossier** met versie en de vaste huisregels; scherm in de bestaande
   zaakomgeving, geen nieuwe app.
2. **Marketingbalie**, eerst gemeten tegen `agent.js` en `rtfos/berichten.js`.
3. **Eerste drie agents op wat al staat:** Post Writer (creator-content),
   Page Updater (webmaker-ai), Email Writer (RTMAIL). Elk levert alleen een
   voorstel.
   *Stand op 19 december 2026: stap 1 tot en met 3 staan, met een eigen scherm
   voor de manager (`public/apps/leverancier-marketing.html`, onder Meer in de
   zaak-app), en de balie is aangesloten op drie uitgangen.
   De Salon plaatst de post; RTMAIL krijgt een concept zonder ontvanger en
   verstuurt niets; de website krijgt een kop en tekst in het concept van de
   site, en publiceren blijft de knop van de leiding. Elke stap staat in een
   geketend journaal.*
4. **Marketingochtend** als lezing.
   *Stand op 20 december 2026: de ochtend staat (`server/kern/marketing/ochtend.js`)
   en leest de balie en het journaal: wat er wacht, wat gisteren naar buiten
   ging, wat niet aankwam en wat zelf te plaatsen is. De tellingen van site en
   Salon, nieuwe aanvragen en de omzet staan er als "niet na te kijken" tot ze
   zijn aangesloten; daarom zegt hij nog nooit "alles loopt". Hij rijdt mee op
   de balie-route en bovenaan het marketingscherm, zonder eigen opslag.*
5. **Draaiboeken voor nurture en win-back** als segmentregels volgens par. 3.2.
   *Stand op 20 december 2026: de draaiboeken staan
   (`server/kern/marketing/draaiboeken.js`), en niet in `automatisering.js`,
   zoals hier eerst stond. Dat is met opzet: `automatisering.js` doet zijn
   werk zonder mens, en een draaiboek legt alleen een voorstel op de balie.
   Win-back is "aangemeld en langer dan 60, 90 of 180 dagen niets gekocht";
   nurture is "aangemeld en nog nooit of één keer gekocht". De zaak ziet een
   aantal en nooit wie. Bij goedkeuren gaat de mail via RTMAIL naar wie er DAN
   in valt, met een afmeldregel erbij. De aanmelding zelf
   (`server/kern/marketing/aanmelding.js`) bewaart per zaak en per codenaam
   alleen aan of uit en wanneer.*
6. **Repurposer**: één goedgekeurd stuk wordt voorstellen voor andere kanalen,
   ook als concept voor externe platforms (par. 3.1).
   *Stand op 20 december 2026: de Repurposer staat
   (`server/kern/marketing/hergebruik.js`). Op het marketingscherm heeft elk
   goedgekeurd stuk de knop "Hergebruik voor andere uitgangen". Hij haalt het
   onderwerp en de kern uit het stuk en zet die in de opzet van elke andere
   uitgang uit het merkdossier. Voor `extern` maakt hij twee varianten om zelf
   te plaatsen: een kort bericht tot 280 tekens en een lang bijschrift tot 2200
   tekens. Hij werkt zonder model en zonder beeld; beeldverhouding en
   ondertitels vragen beeldmateriaal, en dat levert de ondernemer zelf. Elk
   resultaat is een apart voorstel op de balie, en de huisregels gelden er
   opnieuw voor. Per uitgang wordt een stuk één keer hergebruikt, tenzij dat
   voorstel werd afgewezen. Een afgeleid stuk wordt niet opnieuw hergebruikt.*
7. **Vindbaarheid in de RTG-browser** (par. 3.5).
   *Stand op 20 december 2026: de vindbaarheid staat. De browser
   (`server/kern/webmaker-blader.js`) zoekt over titel, adres, trefwoorden en
   beschrijving, in die volgorde van gewicht. Elk woord moet raken, de hele
   titel staat bovenaan, bij gelijke stand beslist het alfabet, en elk resultaat
   zegt waar het raakte. Bezoekcijfers tellen niet mee en betaalde plaatsing
   bestaat niet. Beschrijving, trefwoorden en tellingen staan in
   `server/kern/webmaker-vindbaar.js`: per site per dag hoe vaak hij verscheen,
   zonder de zoektekst te bewaren. Vrije mislukte zoektekst wordt ook na
   herhaling niet opgeslagen; oude termen worden niet geprojecteerd en bij
   een bestaande mutatie gericht verwijderd. De Search-afdeling
   (`server/kern/marketing/vindbaar.js`) leest dat: de SEO Writer stelt uit de
   eigen site een beschrijving en trefwoorden voor, en die komen pas na
   goedkeuring op de site; de Keyword Finder gebruikt alleen eigen site- en
   dossierinhoud met bronvermelding, zonder zoekpopulariteit te suggereren;
   de Rank Tracker telt verschijningen en
   openingen en zegt wat hij niet meet. Rank Tracker en Keyword Finder zijn
   geen eigen knoppen maar staan als lezing op het marketingscherm.*
8. Daarna de rest, afdeling voor afdeling, elk met een eigen toets.
   *Stand op 20 december 2026: de eerste afdeling daarvan is The Analytics Loop
   (par. 0.7). De marketingochtend meet nu bereik, boekingen en omzet van
   gisteren, uit dezelfde smalle ingang (`dagcijfers` in
   `server/opzet/kanalentoegang.js`): hoe vaak de eigen site werd geopend en in
   de zoekresultaten stond, hoeveel boekingen en bestellingen binnenkwamen, en
   wat er werd betaald zonder terugbetaald. De bereikregel zegt dat De Salon
   niet per dag telt. Een cijferbron die faalt, zegt dat, en wordt geen nul.
   De Post Analyst (`server/kern/marketing/analyse.js`) zegt per goedgekeurd
   stuk wat het opleverde: likes en reacties op De Salon, of aan hoeveel
   aangemelde leden een draaiboekmail werd bezorgd. De balie bewaart daarvoor
   alleen een verwijzing (de Salon-post of het aantal), nooit een ontvanger.
   De Email Analyst (kliks per mail, besluit 3.3 en 6.6a) staat er sinds 20
   december 2026: een zaakmail via de balie of de PR Plus-nieuwsbrief wordt bij
   verzending geteld; na "Toch openen" in de RTMAIL-lezer meldt de lezer een
   klik (`server/kern/marketing/kliks.js`). Alleen een bericht in het eigen
   postvak, van een zaak, met een link die echt in dat bericht staat, telt. De
   zaak ziet per mail kliks en ontvangers, nooit wie; opens meten we niet. De
   Call Tracker (besluit 6.6a: campagnecode, alleen totalen) staat er ook: de
   manager maakt een campagnelink naar de Foodcourt of de Mall met een code
   erin (`server/kern/marketing/campagnes.js`). Een boeking of reservering via
   die link bij DEZE zaak verhoogt alleen de teller van de campagne; op de
   boeking zelf komt niets, dus nergens staat welk lid via welke campagne kwam.
   Een zaak zonder vakgenre verkoopt en levert in Werk OS; sinds 20 december
   2026 lezen Pipeline en Delivery daar ook (`server/bedrijf/zaakwerk.js`): een
   kans die tien dagen in de fase offerte stilstaat krijgt een opvolgconcept, en
   een lopend project met een klant hooguit eens per week een stand uit de
   taken die af zijn. Werk OS heeft geen kanaal naar die klant: na goedkeuren
   staat het concept klaar en verstuurt de ondernemer het zelf.*

   *Stand op 20 december 2026, de rest van het marketingteam:*
   - *Newsletter: een derde draaiboek, `nieuwsbrief`, naar iedereen die zich
     bij de zaak aanmeldde (`server/kern/marketing/draaiboeken.js`). De PR
     Plus-nieuwsbrief volgt dezelfde regel (besluit 6.6a).*
   - *Escalation: een gastbericht met een spoedwoord (allergie, klacht,
     annuleren, geld terug...) krijgt in de melding aan de zaak het voorvoegsel
     "Spoed" met de woorden die hem raakten (`server/routes/member/terplaatse.js`).
     Een vaste woordenlijst mist formuleringen; dat staat erbij.*
   - *Scheduler: een voorstel krijgt bij goedkeuren een moment. Een Salon-post
     met een moment in de toekomst gaat naar de bestaande PR-klok
     (`server/routes/supplier/prplus.js`) en wordt dan geplaatst; er kwam geen
     nieuwe klok bij. Mail en website zetten een concept klaar, dus een moment
     verandert daar niets. De planning toont voorstellen, de PR-klok en het
     publicatiemoment van de site samen (`server/kern/marketing/studio.js`).*
   - *Comment & DM Agent: per reactie op een Salon-post van de zaak waarop de
     zaak nog niet antwoordde, een antwoordconcept op de balie, met spoedvlag.
     Na goedkeuren staat het antwoord onder de reactie, onder de naam van de
     zaak, en krijgt het lid een seintje. Directe berichten aan een zaak zijn de
     gastchat; die beantwoordt Support. DM's tussen leden zijn van de leden.*
   - *Trend Spotter: hashtags in openbare Salon-posts die de laatste veertien
     dagen bij meer leden opkwamen dan de veertien dagen ervoor, alleen vanaf
     drie verschillende leden en als aantal leden.*
   - *Audience Researcher: klanten, volgers en aanmeldingen in aantallen;
     onder vijf klanten geen verdeling, omdat een klein getal een mens aanwijst.*
   - *Graphic Designer: bij een Salon-voorstel een beeld kiezen uit de eigen
     foto's, het RTG-campagnebeeld en beeld "Uit De Salon" (altijd met naam
     in de post). Alleen eigen bronnen; RTG maakt geen beeld en haalt niets van
     buiten.*
   - *Lead Magnet: een aanmeldtekst voor de site (of De Salon) met een link
     naar Mijn Mall. Daar staat de zaak dan bij "Post van zaken", met de knop
     uit; het lid zet hem zelf aan. Geen download in ruil voor een adres.*
   - *Niet gebouwd: Voiceover (geen lokale tekst-naar-spraak), Lead Scorer en
     Contact Finding (besluiten 3.2 en 6.6a), en posten op externe platforms
     (besluit 3.1: concept klaarzetten).*

   *Stand op 20 december 2026, een lokaal model:* Post Writer, Email Writer en
   Page Updater bouwen eerst hun vaste opzet; is er een eigen modelserver
   (`LOCAL_AI_URL`), dan herschrijft `server/kern/marketing/schrijver.js` die
   opzet in de stem van het dossier. Drie regels:
   - *Alleen lokaal. Een merkdossier is bedrijfsinformatie van een zaak; de
     aanroep draagt `alleenLokaal` en `server/ai.js` slaat dan elke externe
     aanbieder over. Geen eigen modelserver, of `RTG_AI_UIT=1`: de opzet blijft.*
   - *Nakijken voor de balie. De modeltekst vervangt de opzet alleen als hij de
     vorm heeft (mail met "Onderwerp:", pagina met "# "), geen huisregel of
     niet-woord raakt die de opzet niet raakte, en GEEN GETAL noemt dat de
     manager niet gaf: zo kan het model geen prijs, datum of korting bedenken.
     Namen en feiten zonder cijfers vangt dit niet; daarvoor kijkt de manager
     op de balie, en dat zegt de uitleg.*
   - *Het antwoord zegt welke het werd (`werkwijze: 'opzet'` of
     `'lokaal model'`) en bij een opzet waarom.*

   *De andere afdelingen kregen het lokale model op 20 december; zie par. 6.6b.*

**De proef die dit eerlijk houdt** (`BEWIJSMACHINE.md` par. 6a): een toets die
een agent een voorstel laat doen en controleert dat er daarna *niets* buiten de
balie veranderd is: geen Salon-post, geen mail in een postvak, geen
gepubliceerde pagina. Een mutatie die de goedkeuring overslaat, moet die toets
laten zakken.

---

## 5. Wat dit document niet zegt

- Het belooft geen groei. Net als `creator-content.js`: een voorstel is geen
  gemeten of gegarandeerde groei.
- Het telt geen marketingsoftware als concurrent. Het schema is een richting,
  geen specificatie: wat hier niet past, vervalt.
- Het is geen marketingplan voor RTG zelf. RTG's eigen campagnes staan in
  `kern/rtgcampagne.js` en hebben hun eigen besluiten (C6, C12).

## 6. Daarna: de zes andere afdelingen (inventaris, 20 december 2026)

Het tweede schema van de eigenaar ("142 AI Agents Run This Entire Company")
zet marketing naast zes andere afdelingen. Dit hoofdstuk zegt per agent wat er
vandaag voor een ZAAK staat. Gelezen in de code, niets gebouwd. Drie standen:
**werkt** (een zaak kan het nu), **basis er** (de functie bestaat, maar geen
agent die een voorstel op de balie legt) en **ontbreekt**. Geen enkele agent
hieronder legt vandaag een voorstel op een balie; alleen marketing doet dat.

Het frame is al gebouwd en geldt ongewijzigd: kennis (merkdossier, par. 1.1),
"Needs your yes" (de balie, 1.2), de ochtend (1.3) en het scorebord (de
Analytics Loop). Een nieuwe afdeling is dus nieuwe agents op hetzelfde frame,
op bestaande modules, en geen nieuw domein (`CONSOLIDATIE.md`).

### 6.1 Outreach
- **Account Sourcing — basis er, alleen inkomend.** `kern/partnernetwerk.js`
  (aanvragen uit de Mall die bij vak en regio passen, anoniem) en
  `kern/samenwerking.js` (andere RTG-zaken). `kern/onderneming/relaties.js`
  zegt met opzet dat er binnen RTG geen proces is dat leads maakt.
- **Contact Finding — ontbreekt, en hoort niet gebouwd te worden.** Contacten
  van vreemden zoeken is profileren buiten het huis (par. 2, besluit 3.2).
- **Opener Writing — basis er.** De Email Writer schrijft aan het eigen,
  aangemelde publiek; `/api/supplier/samenwerking/voorstel` gaat naar een
  andere RTG-zaak die zelf ja of nee zegt.
- **Meeting Setting — basis er.** `kern/agenda-pro.js` (uitnodigen op codenaam,
  de ander zegt ja of nee) en `kern/vakwerk/agenda.js` (boekbare tijden).

**Stand op 20 december 2026: Opener Writing is gebouwd, binnen RTG en alleen
inkomend** (besluit par. 6.6a; `kern/marketing/outreach.js`,
`POST /api/supplier/marketing/outreach/openers`). De bron is de Mall: vragen die
leden zelf stelden en die bij vak en werkgebied van de zaak passen
(`kern/mall/aanvragen.js` `voorZaak`, de vrager op codenaam). Per open vraag
waarop de zaak nog niet reageerde, een reactieconcept op de balie, zonder prijs
of datum. Na goedkeuren kijkt de uitgang opnieuw of de vraag nog open staat en
zet de reactie langs dezelfde `reageer` als de knop in de Mall; het lid kiest.
**Meeting Setting staat er bewust niet als agent**: de Mall houdt het lid
anoniem tot het zelf kiest, en de agenda van een lid (`kern/agenda-pro.js`) is
van het lid. Een afspraak ontstaat na de keuze, in de klusketen, waar Delivery
het overneemt. Account Sourcing en Contact Finding blijven weg (par. 6.6a).

### 6.2 Pipeline
- **Call Prep — werkt (20 december 2026).** `kern/marketing/pipeline.js`
  `belvoorbereiding`: op codenaam wat de zaak zelf van een klant heeft (bezoek
  uit het klantenboek, offertes, open facturen). Het is een lezing: er wordt
  niets bewaard, er komt geen score of label bij, en niets uit De Salon of van
  een andere zaak (par. 3.2). De klantnotitie van vakwerk leest hij bewust niet:
  die schreef een medewerker voor zichzelf.
- **Proposal Drafting — werkt, alleen voor vakgenres.** `kern/vakwerk/pro.js`
  met `kern/onderneming/offertebouw.js`: prijs uit de eigen dienstregels, btw
  via de regelsom, geen voorgestelde prijs. Werk OS heeft een eigen pijplijn
  (`server/bedrijf/klant-pijplijn.js`).
- **Follow-up — werkt (20 december 2026).** De Follow-up Writer
  (`kern/marketing/pipeline.js` `opvolgen`) legt per offerte die tien dagen of
  langer bij de klant ligt (de drempel van `kern/onderneming/pijplijn.js`) een
  kort opvolgconcept op de balie: zonder korting, zonder termijn, met ruimte om
  nee te zeggen, en in de aanspreekvorm van het merkdossier. Na goedkeuren kijkt
  de uitgang opnieuw of de offerte nog bij de klant ligt en zet hij een concept
  in het RTMAIL-postvak van de zaak met de klant als ontvanger; versturen doet
  een mens. Dezelfde offerte komt pas na veertien dagen terug, en niet zolang er
  een voorstel wacht. Een opvolging kan niet uit een verzoek komen en wordt niet
  hergebruikt als marketing.
- **Demo builds — ontbreekt.**
- **Contract — werkt.** `server/bedrijf/contract.js` (twee namen bij tekenen,
  opzegtermijn gerekend) en `/api/supplier/contract/*`.

### 6.3 Research
- **Competitor Watch — basis er, minimaal.** `kern/onderneming/kans.js` telt
  RTG-zaken van hetzelfde soort op dezelfde plek. Met naam genoemde
  concurrenten volgen ligt dicht bij profileren van andere zaken.
- **Meeting Briefs — ontbreekt.** Een klantprofiel uit De Salon in een brief
  vraagt eerst een privacybesluit.
- **Market Notes — basis er.** `kern/onderneming/verkenning.js` (geeft onder
  twee gemeten bronnen bewust geen uitkomst) en de genresignalen van
  `/api/supplier/puls`.

**Stand op 20 december 2026: Market Notes, Competitor Watch en Meeting Briefs
zijn gebouwd, als lezingen** (`kern/marketing/research.js`). Market Notes en
Competitor Watch: de kansverkenning van `kern/onderneming/kans.js` voor genre
en plaats van de zaak (`POST /api/supplier/marketing/research/markt`):
concurrenten als aantal RTG-zaken, nooit namen; een bron zonder gegevens staat
er als niet gemeten. Meeting Briefs (`/research/briefs`): per klus die de
komende zeven dagen is ingepland, de lezing van de Call Prep -- alleen eigen
gegevens van de zaak, op codenaam, niets bewaard (besluit par. 6.6a).

### 6.4 Support
- **Ticket Answering — werkt, door mensen.** `server/bedrijf/service.js`
  (Werk OS), de gastchat `/api/supplier/chat/*` en het teampostvak met SLA
  (`kern/rtmail-team.js`, `kern/rtmail-sla.js`). De SLA-klok stopt alleen bij
  een menselijk antwoord: een agent mag hier dus alleen een concept klaarzetten.
- **Urgent Flagging — basis er.** Prioriteit wordt in Werk OS met de hand
  gekozen; `kern/service/prioriteit.js` rekent alleen voor RTG's eigen balie.
- **Help Docs — werkt.** `server/bedrijf/kennis.js` (eigenaar, vervaldatum,
  versies).

**Bronstand op 20 december 2026: Ticket Answering en Urgent Flagging zijn
uitgewerkt** (`server/kern/marketing/support.js`), op dezelfde balie voor de
bestaande gastchat. De integratie en runtimekwalificatie op de gezamenlijke
kandidaat blijven afzonderlijk bewijs.
`POST /api/supplier/marketing/support/antwoorden` legt per onbeantwoorde lijn
van de eigen zaak een antwoordconcept neer, zonder model of autonome verzending.
De vraag staat er volledig naast; huisregels toetsen alleen het antwoord. Een
vaste woordenlijst markeert mogelijke spoed en noemt haar beperkte dekking.

Aanpassen en goedkeuren vereisen exact de werkelijk gelezen concepttekst.
De interne bronbinding bevat het gesprek-id, zaak, lid, afdeling, deelnemers en
een afdruk van de volledige gelezen berichtinhoud en laatste berichtgrens.
De bestaande kanaalingang controleert deze bron puur voor het baliebesluit en
opnieuw direct voor `commGast.stuurZaak`. Een nieuwe, gewijzigde, verwijderde of
al beantwoorde vraag vraagt een nieuw voorstel; een verdwenen of vervangen
chat wordt niet geopend of hersteld. Alleen voorbereiden mag de bestaande
historische gastchatimport gebruiken, ook bij een al zichtbare kernlijn. Pas
na het geldige importmerk `oudBinnen` wordt context gebonden. Ontbreekt dit
merk later, dan weigeren controles en projectie zonder import of herstel. De balielezing toont bij ingetrokken
zaak- of gastdeelname een neutrale kaart, zonder vraag, sleutel, codenaam,
spoedwoorden of mogelijk citerend concept; de opgeslagen historie blijft staan.

De kanaaleigenaar weigert lege antwoorden, meer dan 500 tekens en randwitruimte
voor een effect; niets wordt afgeknipt. Een eigen intern Supportvoorstel vraagt
geen marketingkanaal in het merkdossier, maar blijft onder actueel managergezag.
Pas een bevestigd bericht krijgt een uitgevoerd baliebesluit en de getypeerde
uitkomst `bezorgd` (in de chat geplaatst, geen leesbevestiging van de gast).
Een bekende weigering verandert het baliebesluit niet. Een uitzondering of
onbevestigde verzenduitkomst meldt onzekerheid en vraagt controle in de chat;
RAM-invoeging bij een savefout is geen duurzaam verzendbewijs.

Nog open: atomair crashherstel tussen chat en baliebesluit en multiworkerbewijs.
De main-uitbreiding voor postvak, tickets en teampost blijft aangesloten, maar
voorbereiden en verzenden blijven geblokkeerd zolang hun kanaaleigenaar geen
volledige actuele bronbinding en bevestigde verzenduitkomst levert. Dit is geen
kwalificatie van deze nieuwe kanalen. Help Docs gebruikt uitsluitend nog
toegankelijke, daadwerkelijk bezorgde antwoorden; publicatie blijft menselijk.
Er is geen tweede ontvangstregister of algemene afdelingstoegang toegevoegd.

De aanvullende main-ontwerp- en bronrichting voor deze kanalen:

**Later op 20 december 2026 ook het postvak van de zaak en de Werk OS-tickets.**
Dezelfde knop legt nu ook een concept op de balie voor elke draad in het
RTMAIL-postvak van de zaak (`code@partner.rtg`) waarin de afzender het laatste
woord heeft, uit de laatste dertig dagen, en voor elk open ticket in de
Werk OS-werkruimte onder de zaakcode waarop nog geen mens reageerde. Elk
voorstel gaat terug langs het kanaal waar de vraag binnenkwam (uitgang
`gastchat`, `postvak` of `tickets`).
- *Postvak.* Systeemberichten, automatische berichten (afwezig, bevestiging),
  eigen zaakpost en post met een gevaarlijke link of een gebroken zegel krijgen
  geen voorstel. Na goedkeuren gaat het antwoord in dezelfde draad, vanaf het
  zaakadres, met "-- naam, namens de zaak" eronder: het adres is gedeeld, de
  hand niet (dezelfde regel als `kern/rtmail-teampost.js`).
- *Tickets.* Lezen en de reactie zetten doet Werk OS zelf
  (`server/bedrijf/service.js`, `zaakTickets` en `zaakReactie`); de balie
  schrijft niet in de werkruimte. De reactie telt als menselijke eerste
  reactie, want een mens keurde precies die tekst goed, en draagt zijn naam.
  Prioriteit kritiek of hoog zet een spoedvlag met die prioriteit als reden.
- *Het teampostvak* (besluit van 20 december, par. 6.6a). Een RTMAIL-team
  hangt aan de persoon die het oprichtte, niet aan een zaak. Daarom koppelt de
  manager er zelf een (`kern/marketing/teampost.js`,
  `routes/supplier/marketing-teampost.js`): alleen een team waarvan hij met zijn
  eigen ledenaccount eigenaar is. Een manager die alleen met een pincode
  inlogde, heeft geen eigen teams en kan niets koppelen. Daarna leest Support
  de wachtende draden van dat team (kanaal `teampost`) en vertrekt een
  goedgekeurd antwoord vanaf het teamadres. Is het team intussen ontkoppeld,
  dan stuurt een wachtend voorstel niets.
- *Help Docs als agent.* Uit wat de zaak de laatste negentig dagen echt
  beantwoordde, maakt Help Docs een pagina "Veelgestelde vragen" (hooguit acht,
  elke vraag een keer) als gewoon websitevoorstel op het merkdossier. Pas
  vanaf twee beantwoorde vragen, en geen tweede zolang er een wacht. De vragen
  zijn woorden van gasten; het antwoord zegt de manager er namen en persoonlijke
  details uit te halen voor hij goedkeurt. Op de site komt het als concept;
  publiceren blijft de knop van de leiding.

### 6.5 Finance
- **Payment Matching — basis er, met de hand.** De verkoper zet een factuur
  op betaald (`kern/facturatie/afboeken.js`); bankregels aan facturen koppelen
  bestaat niet.
- **Invoice Chasing — basis er.** `kern/onderneming/debiteuren.js` geeft een
  ouderdomslijst met advies, maar verstuurt niets en er is geen
  herinneringsbrief.
- **Month-End Close — werkt, alleen lezend.** `kern/fiscaal/aansluiting.js`
  (`/api/supplier/btw/afsluiting`) telt tot op de cent wat bewezen is; de
  periode gaat niet op slot.
- **Spend Tracking — werkt.** `server/bedrijf/uitgave.js` (functiescheiding,
  tekenlimiet, een mens drukt op betalen) en `/api/onderneming/crediteuren`.

**Stand op 20 december 2026: de eerste twee financeagents zijn gebouwd**
(`server/kern/marketing/finance.js`, op dezelfde balie als marketing). De
**Invoice Chaser** (`POST /api/supplier/marketing/finance/herinneringen`) legt
per vervallen factuur een herinneringsconcept op de balie, in de
aanspreekvorm van het merkdossier (zonder dossier de u-vorm). Een herinnering
met boete, incassokosten of rente wordt niet goedgekeurd (`HERINNERINGSREGEL`
in `vorm.js`); dezelfde factuur krijgt pas na veertien dagen weer een
voorstel. Na goedkeuren staat het concept in het RTMAIL-postvak van de zaak;
versturen doet een mens. De **Payment Matcher**
(`POST /api/supplier/marketing/finance/koppelen`) stelt alleen eenduidige
koppelingen voor tussen een inkomende boeking op de RTG-rekening van de zaak
en een open factuur: volledig referentietoken en bedrag (F-10 is geen F-1), of alleen het bedrag als er precies
een factuur en een boeking met dat bedrag zijn. Na goedkeuren staat de factuur
op betaald via de bestaande afboeking, die terug te draaien is. Beide uitgangen
controleren voor het akkoord en direct voor uitvoering de vastgelegde bron:
de eigen open factuur (nummer, klantbinding, centbedrag en vervaldatum) en bij
een koppeling de eigen bankboeking (identiteit, tijd, centbedrag, omschrijving
en rekeningbinding). Dezelfde matchkeuze wordt opnieuw op de vrije bronnen
getoetst. Gewijzigde, ontbrekende of dubbelzinnige onderbouwing geeft 409 zonder
statuswissel of afboeking; oude voorstellen zonder binding moeten opnieuw
voorbereid worden. De balie bewaart voor klant- en rekeningbinding alleen
interne vingerafdrukken, geen tweede naam- of rekeningkopie. Dit is broncontrole
van het voorstel, geen bewijs van een nieuwe betaling of duurzame bankcommit. Een
financevoorstel komt alleen uit de motor, nooit uit een verzoek, en wordt
niet hergebruikt als marketing. Op het marketingscherm staan twee knoppen
("Herinneringen voorstellen", "Betalingen koppelen") en de voorstellen staan
op de balie als Finance.

**Sinds 20 december 2026 ook Month-End Close en Spend Tracking**, als regels
in de marketingochtend (`server/kern/marketing/finance-ochtend.js`), alleen
lezend: de afsluiting van vorige maand uit `kern/fiscaal/aansluiting.js`
(bewezen, afwijkend, onder geen controle; "bewezen is dekking, geen
juistheid"), en wat de zaak zelf nog moet betalen uit
`kern/onderneming/crediteuren.js`, met wat er deze week vervalt. Een periode
gaat niet op slot en er wordt niets betaald: dat blijven handelingen van de
zaak. En de Invoice Chaser slaat een factuur over waarvoor Werk OS in de
laatste veertien dagen al herinnerde (besluit par. 6.6a).

### 6.6 Delivery
- **Kickoff Running — werkt (20 december 2026).** De Kickoff Writer
  (`kern/marketing/delivery.js` `kickoffs`) legt per klus waar een klant ja op
  zei (`kern/onderneming/klussen.js`, stadium akkoord of ingepland) een bericht
  op de balie: dank voor het akkoord, de datum als die in de agenda staat, en de
  vraag of er iets veranderd is. Eén kickoff per klus; een afgewezen kickoff mag
  opnieuw.
- **Weekly Updates — werkt (20 december 2026).** Een week na een goedgekeurde
  kickoff, en daarna hooguit eens per week, een korte stand. Alleen wat de agenda
  weet: de datum, of dat er nog geen is. Voortgang wordt niet beloofd, want de
  agenda bewijst die niet. Uitgevoerd werk en facturen laat Delivery aan Finance
  over. Werk OS-projecten (`server/bedrijf/project.js`) leest hij nog niet.
- Beide zetten na goedkeuren een concept in het RTMAIL-postvak van de zaak met de
  klant als ontvanger, nadat de uitgang opnieuw heeft gekeken of de klus nog
  loopt. Versturen doet een mens. Een kickoff of update kan niet uit een verzoek
  komen en wordt niet hergebruikt als marketing.

### 6.6a De besluiten van de eigenaar (20 december 2026)

De eigenaar vroeg om alles volledig te bouwen en nam daarvoor deze besluiten:

| vraag | besluit |
|---|---|
| Email Analyst | bouwen: links in een zaakmail lopen via een RTG-doorverwijzing die per mail telt, nooit wie klikte |
| Call Tracker | een campagnecode in de link van een goedgekeurd stuk; een boeking daarlangs telt mee, de zaak ziet alleen totalen per campagne |
| Meeting Briefs | alleen uit de eigen gegevens van de zaak, op codenaam, niets bewaard; niets uit De Salon of van andere zaken |
| RTMAIL-teampostvak | de manager koppelt een van zijn eigen teams aan de zaak; daarna beantwoordt Support ook dat postvak |
| Outreach | alleen binnen RTG en inkomend: eigen klanten, eigen volgers en wie een aanvraag deed; geen koude benadering, geen contacten zoeken |
| PR Plus-nieuwsbrief | gelijktrekken met de draaiboeken: alleen wie zich bij de zaak aanmeldde voor post |
| Directe factuur-AI | via de balie: eerst een voorstel, geboekt na goedkeuren |
| Werk OS-betaalherinnering | de Invoice Chaser slaat een factuur over waarvoor Werk OS in de laatste veertien dagen al herinnerde |

Vraag 2 van par. 6.8 besliste de eigenaar op 21 december 2026: **Werk OS
(`/api/bedrijf`) hoort bij WorkOS in de lanceringskern.** Zie par. 6.8.

*Uitgevoerd:* de directe factuur-AI legt een factuur nu als voorstel van de
**Invoice Writer** op de balie (`kern/facturatie/plan.js`,
`POST /api/supplier/marketing/finance/factuur`); geboekt wordt pas na
goedkeuren, en wat er geboekt wordt is het concept zoals het op de balie stond.
De **PR Plus-nieuwsbrief** gaat alleen nog naar leden die zich bij de zaak
aanmeldden, met dezelfde afmeldregel als de draaiboeken; het overzicht telt
aangemelden, geen volgers. De **Invoice Chaser** slaat facturen over waarop
Werk OS de laatste veertien dagen al herinnerde.

### 6.6b Het lokale model bij de afdelingen (besluit van 20 december 2026)

De eigenaar besloot dat Finance, Support, Pipeline, Delivery en Outreach hun
opzet door het eigen lokale model mogen laten herschrijven, onder twee
voorwaarden: **alleen lokaal en op codenaam**, en van de klant **alleen het
laatste bericht**. Gebouwd in `server/kern/marketing/proza.js`:

- De afdeling legt eerst haar eigen opzet op de balie, zoals altijd. Daarna
  herschrijft het model alleen de NIEUWE voorstellen, en alleen proza:
  herinnering, antwoord, opvolging, kickoff, update en opener. Een afboeking
  en een factuurvoorstel zijn boekhouding en blijven zoals ze zijn.
- Het model krijgt de opzet zoals de afdeling hem maakte, dus met codenamen;
  een echte naam uit de kluis komt er niet in. Van een gastvraag krijgt het
  alleen de laatste regel: het bericht waarop geantwoord wordt.
- Elk getal uit de opzet moet blijven staan (een herinnering houdt haar
  bedrag, nummer en datum), en er komt geen getal bij dat niet in de opzet of
  dat ene klantbericht stond. Anders houdt het voorstel zijn opzet.
- De herschreven tekst komt op de balie als aanpassing "door lokaal model":
  het journaal toont het, de huisregels worden opnieuw getoetst, en de kaart
  zegt dat de manager namen en feiten nakijkt. Het model keurt niets goed.
- Zonder model, of met `RTG_AI_UIT=1`, verandert er niets.

**Op 21 december 2026 ook de Comment & DM Agent** (antwoord op een
Salon-reactie, `kern/marketing/studio.js`), onder dezelfde regels: het model
ziet de ene reactie waarop de zaak antwoordt, op codenaam en zonder de
spoedvlag van de balie. Het ziet ook de eigen post van de zaak waaronder die
reactie staat, op uitdrukkelijk verzoek van de eigenaar ("anders weet hij niet
hoe hij moet antwoorden"); dat is openbare tekst van de zaak zelf. Andere
reacties onder de post ziet het niet.
`test/marketing-proza.test.js` 3b en `test/marketing-lokaalmodel-routes.test.js` 3.

### 6.7 Grenzen die bij deze afdelingen gaan knellen
- **Voorbehouden blijft voorbehouden.** Een Invoice Chaser zet nooit vanzelf
  een boete, incassokosten of wettelijke rente op een herinnering; een
  financeagent dient niets in namens een zaak.
- **Support stuurt niets zelf.** Concept op de balie, een mens verstuurt.
- **Geen leads van buiten, geen scores.** Outreach blijft binnen het huis.
- **De afwijking van het voorstelmodel is weg**: `/api/supplier/facturen/ai`
  boekt niet meer zelf maar verwijst naar de balie (par. 6.6a).

### 6.8 Wat de eigenaar hier moet beslissen
1. **Welke afdeling eerst.** Finance heeft de meeste basis (debiteuren,
   afboeken, aansluiting); Support en Pipeline volgen.
2. ~~**Hoort Werk OS (`/api/bedrijf`) bij "WorkOS" in de lanceringskern?**~~
   *Besloten op 21 december 2026: ja.* `CONSOLIDATIE.md` noemt "WorkOS (het
   kantoor)" zonder routes; de eigenaar rekende Werk OS (projecten, tickets,
   betaalherinneringen) erbij. Gevolg: Werk OS moet voor de lancering dezelfde
   productiepoort halen als de rest van de kern.
   *Stand op 21 december 2026: de poort staat er.* Later die dag besloot de
   eigenaar: "Ik wil dat alles in productie werkt." Werk OS staat in productie
   daarom OPEN, en de gatenlijst hieronder wordt nu afgewerkt. Met
   `RTG_WERKOS_DICHT=1` zet de eigenaar hem dicht; dan zijn
   `/api/bedrijf`, `/api/werk-gast` en `/api/werk-leverancier` dicht (503,
   `functie-niet-beschikbaar`) tot `RTG_WERKOS_VRIJGEGEVEN=1` samengaat met een
   commit-gebonden runtimebewijs en een getekend extern dossier waarin
   juridische vrijgave, DPIA, een onafhankelijke pentest en een bewezen
   back-upherstel groen zijn (`server/config/werkos-vrijgave.js`,
   `server/middleware/werkos-productiepoort.js`). De interne ingangen sluiten
   met hetzelfde besluit: de afdelingsagents lezen Werk OS dan niet, en de
   Experience-broker voert geen Werk OS-opdracht uit. Open blijven alleen vier
   veilige uitgangen: een sleutel intrekken, een uitgavegoedkeuring intrekken,
   een storing melden en de stand van de eigen betaling van een gast.
   Wat Werk OS nog moet bewijzen voordat die vrijgave zin heeft (gelezen uit
   de registers van 11 tot 21 december, nog vers te meten): voor 116 van de
   155 routes is niet bewezen dat een zaak niet bij andermans gegevens kan,
   waaronder alle factuurroutes; 8 van de 155 routes hebben een toets met een
   verkeerde rol; bij 3 routes is het verklaarde recht strenger dan wat de
   route controleert (`ondernemen/factuur/herinnering/verstuur`, `…/voorbeeld`,
   `zaakregie`); 3 routes voeren een herhaald verzoek opnieuw uit; 14
   toetsbestanden zijn nog niet door de mutatieproef gegaan. De volgorde is die
   van het besluit: eerst de toegang tot andermans gegevens bij de facturen.
   Zolang die gaten openstaan, is in productie niet bewezen dat een zaak niet
   bij gegevens van een andere zaak kan.
   *Afgewerkt, nog op 21 december 2026:*
   - **De facturen**: een tweede werkruimte van hetzelfde bedrijf (dezelfde
     verkoper) komt op zes factuurroutes niet bij een factuur van de eerste
     (`test/werkos-factuur-idor.test.js`).
   - **De drie rechten-tegenspraken** waren geen gat maar een register dat de
     diepere poort niet zag: de route-ingang eist alleen een inlog, de
     controle per object zit in `werkPoort` + `vind` (facturen) en in de
     eigenaarscontrole van `zaakregie`. Die staan nu als handgelezen poort in
     `server/kern/handlerpoorten/buiten-routes.js`; Werk OS heeft in
     MUTATIECONTRACT.json geen tegenspraak meer.
   - **De drie "dubbel bij herhalen"-routes** (`lid/aanmeld`, `mijn`,
     `ondernemen`) hebben al een besluit van de eigenaar in IDEMBESLUIT.json
     (code-maker, code-maker, berekening). Dat was geen gat; de inventaris
     las het register verkeerd.
   - **De werkruimtegrens over elke route**
     (`test/werkos-werkruimtegrens.test.js`): werkruimte B maakt een echt lid
     met alle rechten en spreekt met haar lid- en haar beheersleutel
     werkruimte A aan, op elke Werk OS-route die de server kent (161 nu; een
     nieuwe route doet vanzelf mee). Geen enkel antwoord onder de 400, en
     nergens iets van A in een antwoord. De tegenproef: met haar eigen
     sleutels komt A op 143 routes langs de poort, en op precies die routes
     strandt B met 401/403 bij de poort, niet op een ontbrekend veld. Een
     poort die elke beheersleutel of een vreemde lidsleutel aanneemt, laat de
     toets zakken (met de hand nagegaan, plus de mutatieproef op `deuren.js`).
   - **De zestien routes met een RTG-sessie**
     (`test/werkos-sessiegrens.test.js`): twee echte RTG-accounts, elk
     gekoppeld aan een lid van hun eigen werkruimte. Op de negen routes met
     sessie plus werkruimtesleutel (`bedrijfsprofiel`, `herkomst/open`,
     `lid/koppel`, `post/*`, `zaakregie`, de twee factuurherinneringen) komt
     A zelf langs de poort en strandt B met haar sessie en haar eigen
     sleutels met 403. Waar de route belooft dat de sessie bij het lid hoort
     (`bedrijfsprofiel`, `post/omzetten`, `zaakregie`), helpt een gestolen
     lidsleutel van A met de sessie van B ook niet. `mijn` toont A niet aan B
     en wel aan A. En een gast- of leverancierslink (`werk-gast/*`,
     `werk-leverancier/*`) waarvan de stukken verwisseld zijn (A's werkruimte
     met B's id en token, of A's id met B's token) geeft overal 404, terwijl
     de echte link werkt. Een linkcontrole zonder hashvergelijking laat de
     toets zakken (met de hand nagegaan, plus de mutatieproef op
     `praktijk-delen.js`).
   De eigenaarscontrole BINNEN `zaakregie` is sinds 22 december bewezen
   (`test/zaakregie-workos-route.test.js`): voor de Servicekant gold dat al,
   en nu ook voor Bureau. Een lid van dezelfde werkruimte krijgt de
   Bureauzaak van een ander niet te zien: zonder Lifestyle Pass houdt de
   productpoort hem tegen, met de pas zegt de route "deze zaak kennen wij
   niet" zonder de titel te noemen, en zijn eigen Bureauzaak ziet hij wel.
   Zoekt de route met de hand in alle accounts in plaats van in het eigen
   account, dan zakt de toets (200 in plaats van 404).
   Wat nog NIET bewezen is: productie, waar de passkey-sessie
   het lid draagt in plaats van een sleutel in het verzoek
   (`test/werkcommand-productie.e2e.js` dekt daar het hoofdscenario).
   - **De rollengrens** (`test/werkos-rollengrens.test.js`): ROLPROEF.json
     zet de Werk OS-routes op "niet beproefbaar", omdat de rolcontrole in de
     route zelf zit; vandaar de 8 van de 155. Deze toets maakt een lid van
     elke rol en gaat langs elke `/api/bedrijf`-route. Op de 116 routes die
     een recht vragen wordt een rol zonder dat recht geweigerd, en komt een
     rol met dat recht erdoor (bij 93 een gewone rol, bij 23 kan alleen
     directie het). De 21 routes die elk lid mag gebruiken staan vast in de
     toets; komt er een bij, dan zakt hij tot iemand hem bewust toevoegt.
     Daarop ziet een lid met de rol "extern" (geen enkel recht) niets van
     wat de werkruimte bewaart: zoeken, het werkruimtebeeld, het verloop, de
     samenhang, en het dossier en de geschiedenis van een project dat
     directie wel ziet. De routes van het beheer-token laten geen enkel lid
     binnen, ook directie niet. Een `werkPoort` die het recht niet meer
     controleert, laat de toets zakken (met de hand nagegaan, plus de
     mutatieproef op `rollen.js`). Niet getoetst: wat een lid MET het recht
     daarna precies ziet (alleen dat hij langs de deur komt), en
     `ondernemen/kassaldo` alleen aan de "zonder"-kant, omdat die route
     daarnaast een persoonlijk RTG-account vraagt.
   *Mutatieproef, 21 december 2026.* Van de 110 toetsbestanden die Werk OS
   raken, waren er zes nooit gemeten en twee stonden als "al rood" of "geen
   module". Nu gemeten: `praktijk-sessie`, `regelpublicatie-herstel`,
   `werkcontract-tekenen`, `werkregels`, `werkstart-context` en `praktijk.e2e`
   zakken alle zes op de INHOUD (scherp: de inlogdeuren bleven open). Het
   eerdere "al rood" van `praktijk.e2e` kwam van een ronde op een gedeelde
   PostgreSQL; zonder die database is hij groen en zakt hij onder mutatie.
   `handeling-snapshot` laadt zijn onderwerp in een kindproces en kreeg daarom
   een eigen module in `scripts/mutatie.js`; ook hij zakt. Twee blijven open:
   `werkcommand-productie.e2e` is hier niet te meten, omdat hij op de lokale
   PostgreSQL al zonder mutatie zakt op een opslagfout die ook op `main` lokaal
   optreedt en in de CI niet (in het register staat hij dus nog ongemeten), en
   `functies.test` heeft in `server/functies.js` maar één mutatiepositie, die
   de motor niet kan gebruiken.
   De tenantroutes (`/api/tenant`, `TENANT.md`) lezen de rollen van een
   werkruimte en vallen buiten deze poort.
3. **Outreach naar buiten**: blijft het bij inkomend en binnen RTG?
4. **De directe factuur-AI**: laten staan, of ook via de balie?

## 7. De demozaak

Wie het marketingscherm in de demostand opent, ziet zonder voorbereiding bij elke afdeling "nog niets". `npm run demo:marketing` vult daarom één demozaak, Sal de Mar (`KIKUNOI`), op een lokale server in Magnaat Test (`RTG_MAGNAAT_TEST=1`, `server/testomgeving.js`) (`scripts/demo-marketing.js`).

- **Alleen via de voordeur.** Het script gebruikt dezelfde API-routes als de app, met de demo-inlog en de demopincode van de manager. Niets schrijft rechtstreeks in de opslag, dus elke stap gaat door dezelfde controles, hetzelfde journaal en dezelfde huisregels.
- **Wat er komt te staan:** het merkdossier, een aanmelding voor post, een gastvraag met een allergie (spoed), een Salon-bericht met een reactie van een zakelijk lid, een open factuur, een site op het RTG-web, en de voorstellen van Post Writer, Email Writer, Page Updater, Support, Comment & DM, Lead Magnet, het nurture-draaiboek en de SEO Writer. Alles wacht op de balie; het script keurt niets goed.
- **Wat het niet verzint:** geschiedenis. De factuur is van vandaag en dus niet vervallen; de Invoice Chaser zegt eerlijk dat er niets na te bellen is.
- **Alleen lokaal en één keer.** Een adres buiten deze machine wordt geweigerd. Heeft de zaak al een merkdossier, dan zet het script niets bij.

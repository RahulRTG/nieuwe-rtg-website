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
| Call Tracker | werkt | `kern/marketing/campagnes.js`: boekingen en reserveringen per campagnelink, alleen totalen en de stand van gisteravond (par. 3.3 en 6.6a) |
| Revenue Tracker | staat | `kern/bedrijfsmaat/` voor een zaak; `kern/rtgcampagne.js` + `kern/rtgboek.js` + `kern/aanmeldkanaal.js` voor RTG zelf (kosten en telling per campagne, nooit per lid) |
| Email Analyst | werkt | `kern/marketing/kliks.js`: kliks per mail, nooit wie, en de stand van gisteravond (par. 3.3 en 6.6a) |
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
en of er een model meeschreef) en een uitgang. De manager van de zaak keurt
goed, past aan of wijst af. Pas bij akkoord gaat het naar de eigenaar van die
uitgang.

**Wat u goedkeurt, komt aan zoals u het zag** (22 december 2026,
`kern/marketing/balie-besluit.js` en `uitgangregels.js`). Tot die dag kon een
tekst onderweg korter worden, bleef een geweigerd voorstel vastzitten, en gold
een goedkeuring ook voor een tekst die een collega net had veranderd. Nu:

- *Precies deze tekst.* Elk voorstel heeft een versie. Een besluit geldt voor de
  versie die op het scherm stond; is er intussen een andere, dan gebeurt er
  niets en ziet de manager die eerst. Wat hij zelf net had getypt staat erbij, en
  het moment en het beeld die hij koos blijven staan. Wat voor later was, gaat
  nooit stil meteen naar buiten: een moment dat intussen voorbij is wordt
  geweigerd, en meteen gaat alleen wat geen moment heeft of waar hij het zelf af
  haalde.
- *Niets gaat er stil af.* Elke uitgang heeft een maat: een Salon-post 600
  tekens, een antwoord op De Salon 300, de gastchat 500, een reactie in de Mall
  400, een onderwerp of kop 160, een voorstel zelf 4000. De kaart telt mee. Past
  het niet, dan wordt goedkeuren geweigerd met het getal erbij. Hetzelfde geldt
  voor wat een agent of draaiboek meekrijgt en voor het merkdossier: te lang is
  een weigering, geen schaar. Een site neemt hooguit zestig blokken; is hij vol,
  dan zegt de balie dat en verdwijnt er geen blok.
- *Wat klaarstaat is te vinden.* Een mail, een betaalherinnering, een opvolging
  van een offerte of een bericht over een klus wordt na goedkeuren een concept in
  het RTMAIL-postvak van de zaak, en een mens verstuurt het. Alleen had dat postvak
  geen scherm voor concepten: wat goedgekeurd was, kon niemand zien, versturen of
  weggooien, en bij tweehonderd weigerde de balie elke volgende mail. Nu is er een
  tabblad Concepten (`public/apps/leverancier-rtmail-concepten.js`) en wijst de
  kaart op de balie naar precies dat ene concept. Versturen bewaart eerst wat er
  op het scherm staat, en teruggaan naar de lijst doet dat ook als er iets is
  gewijzigd. Lukt dat niet, of schreef een ander scherm intussen in hetzelfde concept,
  dan blijft het open met de reden. De terugknop van de telefoon, verversen of een
  andere bladzijde nemen de tekst ook mee, behalve bij een gepland bericht: dat blijft
  zoals het stond. Een concept gaat een keer de deur uit, ook als twee schermen het
  tegelijk versturen (`server/kern/rtmail-schrijf.js`,
  `test/rtmail-concept.pg.test.js`). Een herinnering heeft de klant al
  als ontvanger als RTG zeker weet wie dat is: een lid of een zaak op de factuur.
  Bij een getypte naam kiest u zelf.
- *Een weigering is geen besluit.* Lukt de uitgang niet, dan wacht het voorstel
  weer, met de reden, en kan het opnieuw. Een besluit dat lukte is een eindpunt.
  Zolang een uitgang bezig is, neemt niemand er een tweede besluit bij.
- *Een antwoord hoort bij zijn vraag.* Schrijft een gast door in de chat, schrijft een
  afzender door in zijn maildraad, of past een lid zijn vraag in de Mall aan, terwijl
  het antwoord nog op de balie wacht, dan gaat dat antwoord niet de deur uit. Het
  voorstel wacht weer, met de nieuwe vraag en haar
  spoedwoorden erop, en is een versie verder. De tekst van de manager blijft staan;
  alleen een opzet die nog niemand aanraakte, haalt de nieuwe vraag aan
  (`kern/marketing/balie-vraag.js`). De knop van de afdeling doet hetzelfde en zegt
  hoeveel voorstellen een nieuwe vraag kregen.
- *Iedereen komt aan de beurt.* Een afdeling legt er hooguit twintig per keer bij.
  Wie ze afwijst en nog eens klikt, krijgt eerst wat nog niet aan de beurt was; wat is
  afgewezen komt daarna, het oudste voorstel eerst (`kern/marketing/telling.js`).
- *Terug kan zolang het niet buiten is.* Een geplande post en een tekst die de
  ondernemer zelf plaatst gaan met een knop terug naar de wachtrij.
- *De regels van nu.* Een wachtend voorstel wordt bij elke lezing opnieuw naast
  het merkdossier gelegd. Wie vandaag een woord op "nooit" zet, ziet het meteen
  bij wat er al lag.
- *Het scherm zegt wat er gebeurde.* De uitkomst staat op de kaart en boven de
  lijst en verdwijnt niet vanzelf. Wat afgehandeld is staat ingeklapt. Bij elk
  voorstel staat of het een vaste opzet is, of dat het lokale model meeschreef.
  De ondernemer kan ook eigen tekst op de balie leggen, zonder agent. Laadt een
  deel van het scherm niet, dan zegt dat deel het en werkt de rest door.

Van het merkdossier houden alleen de woorden die de zaak nooit gebruikt en de
huisregels van RTG een voorstel tegen. Woorden die passen, eigen regels en
voorbeeldzinnen zijn een aanwijzing voor het lokale model; het scherm zegt dat.

Toetsen: `test/marketing-besluit.test.js`, `test/marketing-uitgangregels.test.js`,
`test/leverancier-rtmail-concepten.e2e.js` (van goedkeuren tot aankomst, in een browser),
`test/marketing-nogwaar.test.js` en in de browser
`test/leverancier-marketing-ds.e2e.js`.

Het patroon bestaat twee keer: de inkoopvoorstellen van `kern/agent.js` en de
grendel op publieke berichten in `kern/rtfos/berichten.js`. De balie is geen
derde motor maar dezelfde vorm voor marketing; bij de uitwerking moet eerst
gemeten worden of een van die twee de motor kan zijn (`LAT.md` regel 4).

Vandaag keurt alleen de manager goed. Mag ook een medewerker dat (par. 6.8,
vraag 5), dan is het een recht in de werkruimte (`kern/workspace-rechten.js`) en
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

Het schema eindigt in "what you see every morning". Dat is een blok bovenaan het
marketingscherm, met dezelfde drie regels als de ochtendkaart van het personeel:
hij bezit niets en schrijft niets; "alles loopt" staat er alleen als elke regel
gemeten is; en een vermoeden heet een vermoeden. Inhoud: wat er op de balie
wacht, wat er gisteren naar buiten ging, wat er klaargezet of gepland is, het
bereik van de site, wat er gisteren binnenkwam en wat er aan boekingen en
bestellingen is betaald.

"Naar buiten" is ook echt buiten (22 december 2026): een concept in RTMAIL of op
de site ligt nog binnen en heet klaargezet, en een geplande post telt pas op de
dag dat hij geplaatst is. Een factuur die via de balie op betaald is gezet, gaat
nergens heen en heeft een eigen regel (27 december 2026). Wat dit huis niet
bijhoudt, zoals het bereik op De Salon per dag, staat er als niet geteld.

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
  Een persoonlijk account met eigen codenaam kan zijn toestemming altijd lezen en
  intrekken, ook met de gratis Community-laag of na verlies van een betaalde
  pas. Zich aanmelden kan alleen met een pas: met gratis accounts zou een zaak
  de drempel van vijf rond een klant kunnen vullen (par. 3.2). Een bezoeker zonder account kan dit niet; de body kan nooit een andere
  codenaam als eigenaar kiezen.
- **Op verzoek van de manager.** Er is geen planner. De manager start een
  draaiboek en er komt één voorstel op de balie. Pas bij goedkeuren wordt de
  regel opnieuw geteld en verstuurd.

Dezelfde regel geldt sinds 20 december voor de PR Plus-nieuwsbrief
(`server/routes/supplier/prplus.js`): die mailde de volgers van een zaak op De
Salon, en mailt nu alleen wie zich aanmeldde (par. 6.6a).

**Een nieuwsbrief, twee wegen, dezelfde lezers (27 december 2026).** De PR-kamer en
het draaiboek Nieuwsbrief delen hun rem en hun maat
(`server/kern/marketing/nieuwsbrief.js`): hoogstens een nieuwsbrief per zeven dagen,
langs welke weg ook, en hooguit vijfduizend leden in een keer. Eerst gold de rem
alleen in de PR-kamer, en stopte de balie zonder het te zeggen bij duizend. De balie
vraagt de rem bij het klaarzetten en nog eens bij het goedkeuren; ging er intussen
een brief weg, dan wacht het voorstel met de reden. Win-back en nurture gaan naar
hooguit duizend klanten in een keer (`server/kern/marketing/draaiboekregels.js`).
Zijn er meer aangemeld dan er passen, dan zeggen de telling en de uitkomst hoeveel
klanten de mail niet krijgen, en van een tot en met vier alleen "minder dan 5".

**Wat er met een aanmelding gebeurt als iemand weggaat (22 december 2026).**
Aanmelden vraagt een pas, afmelden niet. Wie zijn pas opzegt houdt zijn account
en zijn postvak, dus zijn aanmelding loopt door tot hij haar intrekt; hij ziet
haar in Mijn Mall en zet haar daar uit. Vraagt iemand "verwijder mijn
gegevens", dan gaan zijn aanmeldingen en het journaal ervan weg, en ook zijn
codenaam en zijn woorden op de balies van zaken
(`server/kern/vergeten/zaken.js`). Dat een zaak een voorstel goedkeurde, wie dat
deed en wanneer, blijft staan: dat is haar eigen administratie. Wachtte het
voorstel nog, dan vervalt het.

De zaak leest op haar balie niet wie er wegging
(`server/kern/marketing/balie-vergeten.js`). Een uitkomst noemt nooit aan wie iets
verstuurd is, een pagina met zijn vraag erop gaat mee, en een afdeling legt zijn
mail, klus, offerte of aanvraag bij een volgende druk niet opnieuw neer. Noemt een
ander voorstel hem, dan staat daar "(verwijderd)", en dat gaat pas de deur uit als
de zin is aangepast. Zijn berichten in het RTMAIL-postvak van de zaak wist dit niet;
wat daarmee gebeurt is een apart besluit van RTMAIL. Tot dat er is, kan een mail van hem
in een draad waar nog geen voorstel van was bij de volgende druk op Support alsnog op de
balie komen.

Wat de zaak op De Salon over hem schreef noemt hem ook niet meer
(`server/kern/salon/vergeten.js`). In een post, een aanbieding of een reactie van de zaak
staat "(verwijderd)" waar zijn codenaam stond. Een geplande post met zo'n lege plek wordt
niet geplaatst: hij blijft met de reden in de PR-kamer staan, en de manager haalt hem daar
weg en plant een nieuwe. Zijn stem in een poll telt nog mee, zonder hem. Van een aanbieding
die hij claimde blijft alleen het aantal; zijn code werkt niet meer.

Ook uit de boeken van de zaak gaat hij weg (`server/kern/vergeten/zaakboeken.js`; elk
domein beslist zelf wat van hem is):

- Zijn vraag in de Mall verdwijnt. Nam een zaak de klus aan, dan blijft alleen de klus
  staan, gesloten en zonder naam en woorden. Reageren kan niet meer, en de Opener
  Writer maakt er geen voorstel meer van.
- Van zijn beoordeling blijft alleen het cijfer. Zij staat op geen lijst meer; het
  gemiddelde verandert niet.
- Van een offerte blijven de bedragen en de stand. Stond zij nog open, dan telt zij niet
  als verloren verkoop.
- De notitie over hem in het klantenboek, een mail aan hem die nog klaarlag, en zijn
  plek onder de volgers op De Salon gaan weg.
- Zijn vaste afspraak en zijn plek op een wachtlijst gaan weg, dus de zaak plant niets
  meer voor hem in. Van de gastenlijst van een evenement dat nog komt gaat hij af; bij
  een evenement dat geweest is blijft alleen het aantal.
- Zijn dossier bij een modezaak en zijn gastprofiel bij een restaurant gaan in hun geheel
  weg. Op een rekening van RTG Eten blijven de gerechten, de bedragen en zijn codenaam;
  zijn adres, zijn allergie en wat hij erbij schreef niet.
- Een hulpvraag aan tafel gaat weg. Een bericht via de eigen site van de zaak blijft als
  klus op haar werklijst staan, zonder naam en zonder woorden.
- In de bel van de zaak blijft van een melding over hem een vaste regel over ("Melding
  vervallen"). De bel zoekt op zijn codenaam. Een bericht via de site en een aanvraag die
  een medewerker doorzette noemen die niet; zo'n melding verwijst sinds 22 december 2026
  naar de klus of de reservering, en wat er al stond wordt op het moment teruggezocht. Een
  andere melding zonder codenaam vindt de bel niet.

Een bestelling, een reservering en een boeking blijven in de administratie van de zaak
staan, nog op zijn codenaam. Nog niet gewist worden een tafellijst met wensen, een
prijsmelding, een retour en de gastenlijst van een club; wat daarvan bekend is, staat in de
kop van `server/kern/vergeten/zaakboeken.js` (OPEN). De bezem in `test/vergeten.test.js`
loopt als lid langs de plekken hierboven, verwijdert, en doorzoekt daarna de hele database.
Wat er dan nog staat, noemt hij met de reden (`NOG_OPEN`). Waar die wandeling niet komt,
ziet hij niets.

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

**Een zaak ziet een aantal, nooit wie (22 december 2026).** Een mailing wordt
per aangemeld lid als los bericht bewaard, met de zaak als afzender. Daardoor
las de zaak in haar eigen verzonden map, haar mappen, gesprekken, zoekvak, IMAP
en export per bericht wie het kreeg en of het gelezen was. Dat is dicht
(`server/kern/rtmail-massa.js`): voor de verzender is een mailing een regel in
Verzonden, met het onderwerp, de tekst, het moment en een aantal. Schrijft een
ontvanger zelf terug, dan ziet de zaak dat gesprek wel, met de mail waarop hij
antwoordt.

Een klein aantal is ook een naam: wie weet wie zich gisteren aanmeldde, leest in
"1 ontvanger" een mens. Onder de vijf staat er daarom "minder dan 5"
(`server/kern/kleinaantal.js`, dezelfde grens als bij "Uw publiek"), in de
verzonden map, de draaiboeken, de Email Analyst, de kliks en de nieuwsbrief. Een
mailing van voor 22 december 2026 bewaart haar echte getal nog; de balie, de
analyse en het logboek laten het bij het lezen weg.

**Het getal is de stand van gisteren (22 december 2026).** De zaak ziet elke bon en
elke boeking met codenaam binnenkomen. Telde een scherm met de stand van nu, dan
versprong het aantal bij Nurture op het moment dat Anna haar tweede bon kreeg, en dan
wist de zaak dat Anna zich had aangemeld, ook een zaak met tweehonderd klanten. Daarom
rekenen de draaiboeken met de aankopen tot en met gisteren
(`server/opzet/kanalentoegang-klanten.js`) en tonen de schermen de aanmeldingen van
gisteravond (`stand` in `server/kern/marketing/aanmelding.js`). De mail zelf gaat naar
wie op dat moment aangemeld is: wie zich vandaag afmeldde krijgt niets, wie zich
vandaag aanmeldde wel. De uitkomst noemt het echte aantal brieven. Zet iemand zijn
aanmelding op een dag uit en weer aan, hoe vaak ook, dan verandert het getal niet
(27 december 2026): een aanmelding bewaart of het lid aan het begin van de dag van
zijn laatste wijziging aangemeld was. Het lid leest dat in de uitvoer van zijn eigen
gegevens als `wasAlAan`.

**Een mailing is een handeling (22 december 2026).** De nieuwsbrief en de
draaiboekmail liepen de hele postopslag bij elke ontvanger opnieuw door. Bij
duizend aangemelden kreeg anderhalve minuut lang niemand in het huis antwoord, en
boven de twintigduizend berichten verdween stil de oudste post van anderen, ook uit
een postvak onder juridische bewaring. Nu gaat een mailing in een keer weg
(`server/kern/rtmail-bezorg.js`), helemaal of niet, en verdringt zij nooit gewone
post (`server/kern/rtmail-ruimte.js`). Is RTMAIL vol, dan krijgt zij alleen de
plaats van mailings van langer dan dertig dagen geleden die niemand bewaarde of
beantwoordde. Past het dan nog niet, dan leest de manager dat en is er niets
verstuurd; de rem van zeven dagen op de nieuwsbrief gaat dan niet lopen. Wat plaats
maakt laat een regel na bij de vernietigingen. Elke mailing draagt haar eigen
nummer: twee gelijke mailings kort na elkaar blijven twee regels in Verzonden, en
bij een grote mailing telt elke klik.

**Nul mag er alleen staan als er niemand achter zit.** Bij het totaal van de
aanmeldingen is dat zo, en een manager moet kunnen zien dat er niets te versturen
valt. Op twee plekken kent de zaak de mens er al bij, en daar geldt een strengere
regel:

- *Een draaiboek met maar een paar klanten binnen of buiten de regel.* De zaak weet
  uit haar eigen klantenboek wie er binnen een regel valt en wie erbuiten. Kocht
  alleen Anna vaker dan een keer, dan zegt het aantal bij Nurture, naast het totaal,
  of zij zich aanmeldde. Daarom telt `aantalDicht`
  (`server/kern/marketing/draaiboekregels.js`) in het klantenboek, aangemeld of niet,
  hoeveel klanten er aan elke kant zitten, en hoeveel van hen ooit met een pas
  kochten: zonder pas kan niemand zich aanmelden, en vijf gratis accounts rond Anna
  verbergen haar dus niet. Zijn dat er aan een kant 1 tot en met 4, dan staat er geen
  aantal, ook geen nul en geen "minder dan 5", maar dat er te weinig klanten binnen
  de regel vallen, of juist erbuiten. Dat wordt bij het versturen vastgesteld en
  reist met de mailing mee, zodat ook de uitkomst, de analyse, de kliks en de
  verzonden map het aantal niet noemen. Een spoedbon van het eigen team, een kaartje
  aan de deur en een bestelling of boeking die vooraf betaald moest worden en dat nooit
  werd, zijn daarbij geen klant. Dat hangt aan OOIT betaald en niet aan de stand van nu:
  wie zo'n bestelling later annuleert, laat het aantal staan (27 december 2026). De
  regel van de nieuwsbrief sluit niemand uit; haar aantal is het totaal.
- *De Call Tracker.* De zaak ziet elke boeking binnenkomen. Een teller die op dat
  moment verspringt, zegt wie er via de campagne kwam. Hij toont daarom de stand van
  gisteravond, en van 0 tot en met 4 altijd "nog geen 5".
- *De kliks per mail (27 december 2026).* Klikt een lid in de mail van de zaak op de
  campagnelink en reserveert het een minuut later, dan ziet de zaak die reservering
  meteen. Sprong er op dat moment een klik bij, dan wist zij dat dit lid haar mail
  kreeg en zich dus aanmeldde. De Email Analyst volgt daarom dezelfde regel als de Call
  Tracker, per mail en per link, ook in de volgorde van de links. Van een link staat er
  alleen dat hij de vijf haalde en nooit het aantal: naast het totaal zegt dat het
  aantal van de andere link. Bij een mail van voor die dag weet niemand of haar getal
  van gisteren is; daar staat hooguit "5 of meer kliks", tot de dag na de eerstvolgende
  klik of mailing van die zaak.

**Wat dit niet dekt:**

- *Twee regels naast elkaar.* Vallen er zes klanten in de regel van 60 dagen en vijf
  in die van 90, dan is het verschil een mens.
- *De ochtend erna.* Kwam er gisteren maar een klant, dan zegt de stand van vandaag
  iets over die ene. En kwamen de boekingen van een dag allemaal via de campagne, of
  geen van alle, dan zegt de teller het van iedereen die toen boekte. Voor de kliks
  geldt hetzelfde: een dag met een klik en een reservering zegt iets over dat lid.
- *Iedereen of niemand.* Meldde van een groep van vijf of meer iedereen zich aan, of
  juist niemand, dan zegt het aantal dat ook.
- *Het echte aantal brieven.* Wijkt dat af van de stand van gisteren, dan meldde zich
  vandaag iemand aan of af.
- *Dat er een mail uitgaat.* Heeft een regel een enkele klant, dan zegt het versturen
  het: gaat de mail weg, dan is die klant aangemeld; is er niemand om naar te sturen,
  dan niet.

Dicht krijgen vraagt grover tellen (afronden op vijftallen) of een regel met een paar
klanten niet versturen, en dat is aan de eigenaar.

De Call Tracker telt aanvragen, ook als er daarna niet betaald is. Tellen bij het
betalen kan alleen als de campagne bij de boeking bewaard wordt, en dan staat naast
een codenaam waar die mens vandaan kwam.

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
   alleen aan of uit, wanneer, en of het lid aan het begin van die dag al
   aangemeld was.*
6. **Repurposer**: één goedgekeurd stuk wordt voorstellen voor andere kanalen,
   ook als concept voor externe platforms (par. 3.1).
   *Stand op 20 december 2026: de Repurposer staat
   (`server/kern/marketing/hergebruik.js`, met de vorm per uitgang in
   `hergebruik-vorm.js`). Op het marketingscherm heeft elk
   goedgekeurd stuk de knop "Hergebruik voor andere uitgangen". Hij haalt het
   onderwerp en de kern uit het stuk en zet die in de opzet van elke andere
   uitgang uit het merkdossier. Voor `extern` maakt hij twee varianten om zelf
   te plaatsen: een kort bericht tot 280 tekens en een lang bijschrift tot 2200
   tekens. Een stuk gaat er helemaal in zolang de uitgang het aanneemt; is het
   langer, dan stopt de tekst na een heel woord en zegt het scherm bij welk
   voorstel er iets af ging. Een link naar RTG krijgt voor `extern` het openbare
   adres van deze installatie ervoor; is dat er niet, dan valt de regel met de
   link weg en staat dat op de kaart. Passen niet alle voorstellen op de balie,
   dan komt er geen een. Hij werkt zonder model en zonder beeld; beeldverhouding en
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
   de zoekresultaten stond, hoeveel boekingen en bestellingen binnenkwamen (op de dag
   dat de zaak ze kreeg: wie vooraf moest betalen en dat niet deed, telt niet mee), en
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
   zaak ziet per mail kliks en ontvangers, nooit wie: de stand van gisteravond, en
   onder de vijf geen getal (par. 3.3). Opens meten we niet. De
   Call Tracker (besluit 6.6a: campagnecode, alleen totalen) staat er ook: de
   manager maakt een campagnelink naar de Foodcourt of de Mall met een code
   erin (`server/kern/marketing/campagnes.js`). Een boeking of reservering via
   die link bij DEZE zaak verhoogt alleen de teller van de campagne; op de
   boeking zelf komt niets, dus nergens staat welk lid via welke campagne kwam.
   De zaak ziet de stand van gisteravond, en onder de vijf geen getal (par. 3.3).
   Zo'n link en de aanmeldlink zijn sinds 22 december 2026 klikbaar in RTMAIL, op
   De Salon en op een site in de RTG-browser (`public/shared/huislink.js`):
   precies die twee vormen, ook met het eigen domein ervoor zoals het scherm van de zaak
   de link toont, en ook tussen haakjes of aanhalingstekens. Elke andere link in tekst
   van een ander blijft tekst, ook met een domein dat erop lijkt.
   Een zaak zonder vakgenre verkoopt en levert in Werk OS; sinds 20 december
   2026 lezen Pipeline en Delivery daar ook (`server/bedrijf/zaakwerk.js`): een
   kans die tien dagen in de fase offerte stilstaat krijgt een opvolgconcept, en
   een lopend project met een klant hooguit eens per week een stand uit de
   taken die af zijn. Werk OS heeft geen kanaal naar die klant: na goedkeuren
   staat het concept klaar en verstuurt de ondernemer het zelf.*

   *Stand op 20 december 2026, de rest van het marketingteam:*
   - *Newsletter: een derde draaiboek, `nieuwsbrief`, naar iedereen die zich
     bij de zaak aanmeldde (`server/kern/marketing/draaiboeken.js`). De PR
     Plus-nieuwsbrief volgt dezelfde regel (besluit 6.6a), en deelt haar rem van
     zeven dagen en haar maat (par. 3.2).*
   - *Escalation: een gastbericht met een spoedwoord (allergie, klacht,
     annuleren, geld terug...) krijgt in de melding aan de zaak het voorvoegsel
     "Spoed" met de woorden die hem raakten (`server/routes/member/terplaatse.js`).
     Een vaste woordenlijst mist formuleringen; dat staat erbij.*
   - *Scheduler: een Salon-post kan bij goedkeuren een moment krijgen en gaat dan
     naar de bestaande PR-klok (`server/routes/supplier/prplus-klok.js`); er kwam
     geen nieuwe klok bij. Bij de andere uitgangen kan het niet: tot 22 december
     2026 kon men daar een moment kiezen dat niets deed. De planning toont voorstellen,
     de PR-klok en het publicatiemoment van de site samen, in de tijd van de zaak
     (`server/kern/marketing/planning.js`); staat het toestel van de manager in een
     andere tijdzone, dan zet de balie de tijd van dat toestel erbij. Bij elke post op
     de klok staat waar hij terug te nemen is: op de balie als hij daar vandaan komt, en
     anders in de PR-kamer. Onder de planning staat een knop die de PR-kamer opent
     (`leverancier.html#pr-kamer`, alleen voor managers); het Kantoor opent verder
     alleen uit de personeelskiezer van Magnaat Test.*
     *Op het moment zelf vraagt de klok alles opnieuw: mag deze zaak op De Salon,
     staat de Salon voor haar aan, is haar profiel compleet, en is het beeld er
     nog en nog toegestaan. Zo niet, dan gaat de post niet naar buiten en blijft
     hij met de reden staan, op de balie, in de planning en in de PR-kamer, tot de
     manager iets doet; ook als het later weer zou mogen. De leiding hoort het
     meteen in de bel van de zaak, een keer per post. Plaatsen en de planning
     bijwerken gebeurt in een keer, zodat twee servers een post nooit allebei
     plaatsen (`server/kern/salon/gepland.js`, `test/prplus-klok.pg.test.js`). Een
     nieuwsbrief aan niemand wordt geweigerd en kost de zaak geen week wachten; bij
     een geschorste zaak kan niemand zich aanmelden, wel afmelden.*
     *Een post die te laat aan de beurt komt, bijvoorbeeld na een stilstand van de
     server, gaat tot zes uur na zijn moment alsnog; is het tien minuten of meer,
     dan zegt de balie hoeveel later hij ging. Daarna gaat hij niet meer vanzelf:
     hij blijft staan met de reden, en de manager kiest een nieuw moment of haalt
     hem weg. "Vanavond livemuziek" van eergisteren komt zo niet meer op De Salon.*
     *Het scherm stuurt een gekozen moment met tijdzone, en de server weigert er een
     zonder (`server/kern/marketing/moment.js`): de PR-kamer plande tot 27 december 2026
     op de klok van de server, dus een uur naast wat de manager koos. Verder dan een
     jaar vooruit plannen kan op de balie en in de PR-kamer niet: dat is een verkeerd
     jaartal. Het logboek van de zaak noemt het moment in de tijd van de zaak. Hetzelfde
     plan staat er een keer, ook na een dubbele klik of met twee servers
     (`server/routes/supplier/prplus-plan.js`). Keurt de balie een post goed die de
     PR-kamer al voor dat moment plande, dan blijft het voorstel wachten en zegt de
     kaart dat (`server/routes/supplier/salon/voorbalie.js`). Weghalen uit de planning
     staat in het logboek en verdwijnt meteen bij collega's; was de klok eerder, dan
     zegt het antwoord dat de post al op De Salon staat. Een tegengehouden post kan in
     de PR-kamer opnieuw; het formulier zegt dan dat het zijn nieuwe versie is, en
     alleen dan gaat de oude uit de lijst. De geplande posts hebben een eigenaar
     (`server/kern/salon/planning.js`).*
   - *Comment & DM Agent: per reactie op een Salon-post van de zaak waarop de
     zaak nog niet antwoordde, een antwoordconcept op de balie, met spoedvlag.
     Na goedkeuren staat het antwoord onder de reactie, onder de naam van de
     zaak, en krijgt het lid een seintje. Directe berichten aan een zaak zijn de
     gastchat; die beantwoordt Support. DM's tussen leden zijn van de leden.*
   - *Trend Spotter: hashtags in openbare Salon-posts die de laatste veertien
     dagen bij meer leden opkwamen dan de veertien dagen ervoor, alleen vanaf
     drie verschillende leden en als aantal leden.*
   - *Audience Researcher: klanten, volgers en aanmeldingen in aantallen;
     onder vijf klanten geen verdeling, en bij een tot en met vier aanmeldingen
     geen aantal, omdat een klein getal een mens aanwijst.*
   - *Graphic Designer (`server/kern/marketing/beeld.js`): bij een Salon-voorstel
     een beeld kiezen uit de eigen foto's, het RTG-campagnebeeld en beeld dat een
     andere zaak voor iedereen op De Salon zette (altijd met haar naam in de
     post). RTG maakt geen beeld en haalt niets van buiten.*
     *Sinds 22 december 2026 zonder foto's van leden, ook niet als RTG ze
     uitlichtte: het vinkje dat een lid zet zegt "op de site en in de campagne"
     van RTG, en reclame van een zaak staat daar niet bij. De server kiest zelf of
     een beeld mag en welke naam eronder komt; een pad of een naam uit het verzoek
     telt niet. Dat was nodig omdat een foto in een Salon-post van een zaak voor
     iedereen leesbaar wordt, ook zonder inlog. Een geplande post waarvan het beeld
     intussen weg is, wordt niet geplaatst en ook niet stil zonder beeld: hij blijft
     met de reden in de PR-kamer en de planning staan.*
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
of datum. Na goedkeuren kijkt de uitgang opnieuw of de vraag nog open staat en of het lid
nog hetzelfde vraagt (wat, waar, wanneer en voor hoeveel), en zet hij de reactie
langs dezelfde `reageer` als de knop in de Mall; het lid kiest. Paste het lid zijn
vraag aan, dan wacht het voorstel weer, met de nieuwe vraag erop (par. 1.2).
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
concurrenten als aantal andere RTG-zaken, nooit namen; een bron zonder gegevens
staat er als niet gemeten. Meeting Briefs (`/research/briefs`): per klus die de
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

**Stand op 20 december 2026: Ticket Answering en Urgent Flagging zijn gebouwd**
(`server/kern/marketing/support.js`, op dezelfde balie), voor de gastchat van
de zaak. `POST /api/supplier/marketing/support/antwoorden` legt per gastchat
waarin de gast het laatste woord heeft een antwoordconcept op de balie,
zonder model: een bedankje en de zin dat de zaak erop terugkomt, zonder
tijdstip, prijs of boeking. De vraag van de gast staat ernaast en wordt niet
getoetst; het antwoord wel. Een vaste woordenlijst (allergie, klacht,
annuleren, ...) zet een spoedvlag met de woorden die hij raakte; dat de lijst
formuleringen mist, staat in het antwoord en op het scherm; hij kent alleen
Nederlandse woorden. Na goedkeuren gaat precies dat antwoord, hooguit 500 tekens,
in die chat. Is er intussen al geantwoord, of schreef de gast intussen iets
nieuws, dan wordt niets gestuurd; bij iets nieuws krijgt het voorstel die vraag
erop en wacht het weer (par. 1.2). Heeft de zaak of de gast geen toegang meer tot dat gesprek,
dan verbergt de balie de naam, de vraag en de tekst (`kern/marketing/balie-bron.js`).

**Later op 20 december 2026 ook het postvak van de zaak en de Werk OS-tickets.**
Dezelfde knop legt nu ook een concept op de balie voor elke draad in het
RTMAIL-postvak van de zaak (`code@partner.rtg`) waarin de afzender het laatste
woord heeft, uit de laatste dertig dagen, en voor elk open ticket in de
Werk OS-werkruimtes van de zaak waarop nog geen mens reageerde (welke dat
zijn: zie "De werkruimte van een zaak" in par. 6.8; tot 22 december 2026 stond
hier "de werkruimte onder de zaakcode", en die bestaat niet). Elk
voorstel gaat terug langs het kanaal waar de vraag binnenkwam (uitgang
`gastchat`, `postvak` of `tickets`).
- *Postvak.* Systeemberichten, automatische berichten (afwezig, bevestiging),
  eigen zaakpost en post met een gevaarlijke link of een gebroken zegel krijgen
  geen voorstel. Na goedkeuren gaat het antwoord in dezelfde draad, vanaf het
  zaakadres, met "-- naam, namens de zaak" eronder: het adres is gedeeld, de
  hand niet (dezelfde regel als `kern/rtmail-teampost.js`). Schreef de afzender intussen
  door in die draad, dan gaat er niets uit en komt zijn nieuwe vraag op dezelfde kaart;
  de tekst van de manager blijft staan. Er ligt dus hooguit een voorstel per draad te
  wachten (`opzet/kanalentoegang-post.js`, 27 december 2026). Voor een teampostvak geldt
  hetzelfde.
- *Tickets.* Lezen en de reactie zetten doet Werk OS zelf
  (`server/bedrijf/service.js`, `zaakTickets` en `zaakReactie`); de balie
  schrijft niet in de werkruimte. De reactie telt als menselijke eerste
  reactie, want een mens keurde precies die tekst goed, en draagt zijn naam.
  Prioriteit kritiek of hoog zet een spoedvlag met die prioriteit als reden.
- *Meelezen is een eigen keuze van de werkruimte (22 december 2026).* Een
  werkruimte aan een entiteit koppelen was bedoeld om tekenlimieten te laten
  meetellen. Wie dat deed, heeft niet gezegd dat de beheerders van zijn zaak de
  vragen van klanten en de lopende offertes mogen lezen. Support, Pipeline en
  Delivery zien daarom pas iets uit Werk OS als de eigenaar dat daar aanzet
  (Werk OS, Uitgaven, "Zaak laten meelezen"; `server/bedrijf/zaakafdelingen.js`).
  Het staat standaard uit, ook voor koppelingen die er al lagen. Uitzetten mag
  iedereen die de werkruimte beheert. Gaat het uit, vertrekt de eigenaar, of gaat
  de werkruimte dicht, dan verbergt de balie de naam en de tekst van wat er al
  lag en kan zo'n voorstel alleen nog worden afgewezen
  (`server/kern/marketing/balie-bron.js`). Komt de eigenaar terug, dan zet hij het
  zelf weer aan: wie hem weer toeliet, koos niet namens hem (AUTHORITY.md par. 5e).
  Wordt de werkruimte vernietigd, dan
  wordt die tekst bij de zaak gewist, en het bewijs van vernietiging telt mee
  hoeveel voorstellen dat waren.
- *Het teampostvak* (besluit van 20 december, par. 6.6a). Een RTMAIL-team
  hangt aan de persoon die het oprichtte, niet aan een zaak. Daarom koppelt de
  manager er zelf een (`kern/marketing/teampost.js`,
  `routes/supplier/marketing-teampost.js`): alleen een team waarvan hij met zijn
  eigen ledenaccount eigenaar is. Een manager die alleen met een pincode
  inlogde, heeft geen eigen teams en kan niets koppelen. Daarna leest Support
  de wachtende draden van dat team (kanaal `teampost`) en vertrekt een
  goedgekeurd antwoord vanaf het teamadres. Is het team intussen ontkoppeld,
  dan stuurt een wachtend voorstel niets.
  *Het team blijft van hem (22 december 2026).* Alleen bij het koppelen werd
  gekeken of het team van hem was. Vertrok hij, dan bleef de zaak zijn post lezen
  en vanaf zijn adres antwoorden, en loskoppelen kon hij niet meer, want hij kwam
  de zaak niet meer in. Nu wordt bij elke lezing en bij elk antwoord gevraagd of de
  eigenaar van het team nu beheerder van deze zaak is, met een open account
  (`server/opzet/kanalentoegang-post.js` `teamVoorZaak`). Zo niet, dan leest
  Support niets en gaat er niets uit, en zegt het scherm dat de koppeling is
  vervallen en waarom, zonder te zeggen wie er wegging. Wat al uit dat team op de
  balie lag, is dan verborgen en kan alleen nog worden afgewezen; dat geldt ook als
  het team is ontkoppeld, als er een ander team hangt of als het is opgeheven, en
  het geldt ook voor een pagina met veelgestelde vragen die er een vraag uit
  herhaalt. Een pagina van voor die dag noemt haar bronnen niet: die is altijd
  verborgen en houdt een nieuwe niet tegen. Er is niets gewist: komt de koppeling terug, dan is het er weer. De post
  zelf staat gewoon in het postvak van het team.
  `test/marketing-teampost-vertrek.test.js`.
- *Help Docs als agent.* Uit wat de zaak de laatste negentig dagen echt
  beantwoordde, maakt Help Docs een pagina "Veelgestelde vragen" (hooguit acht,
  elke vraag een keer) als gewoon websitevoorstel op het merkdossier. Pas
  vanaf twee beantwoorde vragen, en geen tweede zolang er een wacht. De vragen
  zijn woorden van gasten; het antwoord zegt de manager er namen en persoonlijke
  details uit te halen voor hij goedkeurt. Op de site komt het als concept;
  publiceren blijft de knop van de leiding. De pagina onthoudt uit welke
  voorstellen haar vragen komen: laat een van die gasten zijn gegevens
  verwijderen, dan gaat de pagina op de balie mee, en leest de werkruimte van een
  ticket niet meer mee, dan gaat zij dicht. De Repurposer maakt er geen post of
  mail van. Wat al op de site staat, is de eigen publicatie van de zaak.

### 6.5 Finance
- **Payment Matching — basis er, met de hand.** De verkoper zet een factuur
  op betaald (`kern/facturatie/afboeken.js`); bankregels aan facturen koppelen
  bestaat niet. *Sinds 22 december 2026 staat dat ook op zijn facturenscherm*
  (`public/apps/leverancier/leverancier-34b.js`): bij een factuur op rekening
  staat of hij open is en tot wanneer, met de knop "Betaald" of "Toch niet
  betaald". Sinds 27 december 2026 zegt hij ook dat de klant nog geld terugkrijgt, of
  dat een creditnota het hele bedrag dekt: tot dan las een klant met geld tegoed "te
  betalen uiterlijk". De stand wordt op een plek uit het saldo gerekend
  (`server/kern/facturatie/stand.js`), en de zaak, het lid en de PDF lezen dezelfde.
  Drie zinnen op de balie stuurden de manager daar al heen, en er was
  alleen een PDF-knop. Houdt Werk OS er een deelbetaling, afspraak of herinnering
  op bij, dan zegt het scherm dat in plaats van een knop die geweigerd wordt.
- **Invoice Chasing — basis er.** `kern/onderneming/debiteuren.js` geeft een
  ouderdomslijst met advies, maar verstuurt niets en er is geen
  herinneringsbrief.
- **Month-End Close — werkt, alleen lezend.** `kern/fiscaal/aansluiting.js`
  (`/api/supplier/btw/afsluiting`) telt tot op de cent wat bewezen is; de
  periode gaat niet op slot.
- **Spend Tracking — werkt.** `server/bedrijf/uitgave.js` (functiescheiding,
  tekenlimiet, een mens drukt op betalen) en `/api/onderneming/crediteuren`.

**Stand op 20 december 2026: de eerste twee financeagents zijn gebouwd**
(`server/kern/marketing/finance.js` en, voor de Payment Matcher,
`finance-koppelen.js`, op dezelfde balie als marketing). De
**Invoice Chaser** (`POST /api/supplier/marketing/finance/herinneringen`) legt
per vervallen factuur een herinneringsconcept op de balie, in de
aanspreekvorm van het merkdossier (zonder dossier de u-vorm). Een herinnering
met boete, incassokosten of rente wordt niet goedgekeurd (`HERINNERINGSREGEL`
in `vorm.js`); dezelfde factuur krijgt pas na veertien dagen weer een
voorstel. Meldde de koper zelf dat hij heeft voldaan (`koperVoldaanOp`, een inkoop tussen
zaken), dan komt er geen herinnering en zegt het antwoord dat de zaak eerst nakijkt of het geld
binnen is. Kiest zij bij Facturen "Toch niet betaald", dan vervalt die melding en mag de Invoice
Chaser weer (`kern/facturatie/afboeken.js`). Het bedrag is wat er nu vervallen en onbetwist open
staat: na een
deelbetaling de rest, bij een betaalafspraak de termijnen die voorbij zijn. Na goedkeuren staat het concept in het RTMAIL-postvak van de zaak;
versturen doet een mens. De **Payment Matcher**
(`POST /api/supplier/marketing/finance/koppelen`) stelt alleen eenduidige
koppelingen voor tussen een inkomende boeking op de RTG-rekening van de zaak
en een open factuur: het hele factuurnummer (F-10 is geen F-1) en bedrag, of alleen het bedrag als er precies
een factuur en een boeking met dat bedrag zijn en de boeking niet van voor de
factuurdatum is. Na goedkeuren staat de factuur op betaald via de bestaande
afboeking, die terug te draaien is. Staat een factuur na "Toch niet betaald" weer
open, dan zoekt hij er opnieuw een betaling bij; een koppeling die is afgewezen of
teruggedraaid komt niet nog eens. Een factuur met
een deelbetaling, een betaalafspraak of een herinnering koppelt hij niet: die
handelt de zaak af in Werk OS, en het antwoord zegt dat. Beide uitgangen
kijken bij goedkeuren opnieuw of de factuur nog open staat, en bij een koppeling ook of de
betaling er nog is en nog past. Een herinnering gaat ook
niet door als het bedrag dat nu open staat niet in het bericht staat, als er een andere
termijn is vervallen dan die in het bericht, als de betaalafspraak eerst opnieuw moet
worden beoordeeld in Werk OS, of als de koper intussen meldde dat hij heeft voldaan
(`kern/marketing/nogwaar.js`). De kaart onthoudt welk bedrag zij het laatst noemde:
verandert het daarna en staan er meer bedragen in de tekst, dan leest de manager het
bericht eerst na. Een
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
  over. Lopende Werk OS-projecten met een klant krijgen alleen het weekbericht,
  geen kickoff, en alleen als de werkruimte de zaak laat meelezen (par. 6.4).
  Werk OS heeft geen kanaal naar die klant: na goedkeuren staat het bericht klaar
  om zelf te versturen, en niet in RTMAIL.
- Een kickoff of weekbericht over een klus wordt na goedkeuren een concept in het
  RTMAIL-postvak van de zaak met de klant als ontvanger, nadat de uitgang opnieuw heeft
  gekeken of de klus nog loopt en of de dag in het bericht die van de agenda is, op
  welke manier die ook geschreven staat. Is de klus verzet, dan moet de dag van nu erin
  staan. Versturen doet een mens. Een kickoff of update kan niet uit een verzoek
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

Bij de Call Tracker hoort sinds 22 december 2026 dat de zaak de stand van
gisteravond ziet en onder de vijf geen getal, ook geen nul. Zij ziet elke boeking
binnenkomen, en een teller die op dat moment verspringt zou alsnog zeggen wie er
via de campagne kwam (par. 3.3).

Vraag 2 van par. 6.8 besliste de eigenaar op 21 december 2026: **Werk OS
(`/api/bedrijf`) hoort bij WorkOS in de lanceringskern.** Zie par. 6.8.

*Uitgevoerd:* de directe factuur-AI legt een factuur nu als voorstel van de
**Invoice Writer** op de balie (`kern/facturatie/plan.js`,
`POST /api/supplier/marketing/finance/factuur`); geboekt wordt pas na
goedkeuren, en wat er geboekt wordt is het concept zoals het op de balie stond.
Vier dingen klopten daar niet, en zijn op 22 en 27 december 2026 hersteld:

- *De prijs is inclusief btw, en dat staat er ook.* De kaart zei "Totaal zonder
  btw" terwijl dit huis een stukprijs inclusief rekent (`kern/regelsom.js`). Wie
  240 euro zonder btw goedkeurde, stuurde dus een factuur van 240 euro inclusief.
  Een opdracht, een ouder voorstel of een omschrijving op de balie die over een prijs
  zonder btw praat, wordt teruggegeven met die reden, hoe het er ook staat: "excl. 21%
  btw", "100 euro netto" of "btw komt er nog bij" (`kern/facturatie/zonderbtw.js`, 27
  december 2026). Werk dat zelf over btw gaat ("aangifte btw 3e kwartaal 150 euro") is
  een gewone omschrijving. Is dat niet te zien ("80 euro en btw"), dan vraagt de melding
  er "inclusief btw" bij te zetten. "1.200 euro" is twaalfhonderd; wat op twee manieren
  te lezen is ("1 200 euro") wordt niet geraden.
- *Een aantal wordt net zo streng gelezen als een bedrag (27 december 2026).* Elk getal
  voor "dagen" of "uur" was een aantal: 500 euro met een betaaltermijn van 30 dagen werd
  een voorstel van 15.000 euro, en van "2,5 uur" bleef de 5 over. Nu telt een aantal
  alleen als de prijs per stuk is ("3 uur consult a 80 euro", "3 x 80 euro"); anderhalf
  uur wordt een regel met de prijs van dat anderhalve uur. Is de prijs per stuk ("a",
  "per les", "p.p.", "25 euro elk"), dan is elk ander getal of telwoord een vraag: "Is
  twee het aantal? Schrijf dan 2 x ...". Een deel van een bedrag ("30% van 1500 euro")
  rekent de lezer niet uit (`kern/facturatie/twijfel.js`). Wat op twee manieren te lezen
  is, gaat terug met een zin die zegt hoe het wel moet, en een termijn, datum, tijd,
  half uur of halve dag blijft in de omschrijving staan (`kern/facturatie/opdracht.js`
  en `getallen.js`).
- *Het totaal op de kaart volgt uit aantal en prijs (27 december 2026).* Wie het aantal of
  de prijs wijzigt, krijgt het nieuwe totaal erbij. Wie alleen het totaal wijzigt, ziet
  zijn getal staan met de reden waarom het niet past, en de kaart is dan niet goed te
  keuren (`kern/facturatie/plan.js`, `bijgewerkt`).
- *Op rekening is nog niet betaald.* De factuurmotor zag de betaalwijze `factuur`
  als bewijs van betaling, dus elke factuur die een zaak zelf maakte stond meteen
  op betaald en kwam nooit op de debiteurenlijst of bij de Invoice Chaser. Hij
  staat nu open met een uiterste datum, en de klant hoort die datum in zijn RTMAIL,
  op de PDF en bij zijn facturen. Wat voor die dag al op betaald stond, is niet
  veranderd; de manager kan het op het facturenscherm zelf weer openzetten. Een open
  factuur en geld dat nog terug moet staan daar altijd bovenaan, hoeveel er sindsdien
  ook verkocht is; de rest komt per zestig met "Toon meer" (`kern/facturatie/loket.js`).
  Meldt een
  andere zaak in de handelsketen dat zij een inkoopfactuur voldaan heeft, dan staat die
  dag op de factuur bij beide zaken; op betaald zet alleen de verkoper haar
  (`kern/facturatie/koperopgave.js`, 27 december 2026). De verkoper kan de melding ook
  weerspreken met "Toch niet betaald", ook als de factuur nog openstaat; dan is zij weg
  bij beide zaken.

De hele weg, van opdracht tot aangekomen herinnering, staat in
`test/marketing-factuurketen.test.js`; het scherm in `test/leverancier-facturen.e2e.js`.
De **PR Plus-nieuwsbrief** gaat alleen nog naar leden die zich bij de zaak
aanmeldden, met dezelfde afmeldregel als de draaiboeken en met een rem en een
maat die zij met het draaiboek Nieuwsbrief deelt (par. 3.2); het overzicht telt
aangemelden, geen volgers. De **Invoice Chaser** slaat facturen over waarop
Werk OS de laatste veertien dagen al herinnerde.

*Vragen aan de facturen-assistent* (`/api/supplier/facturen/ai` en, voor een lid,
`/api/facturen/ai`) gaan sinds 22 december 2026 alleen nog naar het eigen lokale
model (`alleenLokaal`), want in de opdracht staan omzet, btw en uitgaven. Zonder
eigen model antwoordt de telling. Een AI-antwoord aan een zaak sluit af met de zin
van zijn fiscale klasse. `test/facturatie-ai-lokaal.test.js`.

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
  een echte naam uit de kluis komt er niet in. Van een gast krijgt het alleen
  het laatste bericht, en dat heel: tot 22 december 2026 zag het van een mail of
  ticket alleen de laatste regel, dus vaak de groet in plaats van de vraag.
- Elk getal uit de opzet moet blijven staan (een herinnering houdt haar
  bedrag, nummer en datum), en er komt geen getal bij dat niet in de opzet of
  dat ene klantbericht stond. Anders houdt het voorstel zijn opzet.
- De herschreven tekst komt op de balie als aanpassing "door lokaal model":
  het journaal toont het, de huisregels worden opnieuw getoetst, en de kaart
  zegt dat de manager namen en feiten nakijkt. Het model keurt niets goed.
- Zonder model, of met `RTG_AI_UIT=1`, verandert er niets.

**Eerst vast, dan het model (22 december 2026).** Een model denkt seconden na over
elke tekst, en intussen gaat het werk op de balie door. Het verzoek hield al die tijd
zijn werk vast: een tekst die een manager bewaarde terwijl het model nadacht werd
overschreven, en op PostgreSQL eindigde "Vragen beantwoorden" in een 409 zodra iemand
intussen iets goedkeurde, met al het schrijfwerk weg. Nu geldt:

- alle nieuwe voorstellen staan met hun opzet vast voordat het model aan het eerste
  begint (`server/kern/marketing/balie-plek.js`, `server/kern/eigenslot.js`), en het
  scherm toont ze meteen;
- elke herschreven tekst komt er in een eigen korte handeling bij, over de versie die
  het model kreeg. Paste iemand het voorstel intussen aan, of besliste hij al, dan
  blijft het model ervan af en ziet het die tekst ook niet. Het scherm telt die mee
  ("was intussen al aangepast of behandeld");
- typt u op een kaart terwijl het model hem herschrijft, dan blijft uw tekst in het
  veld staan en staat die van het model eronder;
- twee servers geven dezelfde gast geen twee voorstellen.

`test/marketing-proza.test.js` 7 tot en met 9, `test/marketing-lokaalmodel-routes.test.js`
4, `test/marketing-model.pg.test.js` (twee servers op PostgreSQL) en
`test/marketing-model.e2e.js` (de browser).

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
   `werkcommand-productie.e2e` is hier niet te meten (zie de correctie
   hieronder; in het register staat hij nog ongemeten), en
   `functies.test` heeft in `server/functies.js` maar één mutatiepositie, die
   de motor niet kan gebruiken.
   *Correctie, 22 december 2026: de productieproef draait NIET in de CI.* Hier
   stond dat `werkcommand-productie.e2e` lokaal zakt "en in de CI niet". Dat
   was onjuist gelezen: in de CI wordt hij OVERGESLAGEN (`[infra:pg]
   Productiecommandobalk vereist PostgreSQL`), omdat de schermronde geen
   database heeft en het bestand niet in `scripts/lib/pg-toetslijst.js` staat.
   Er is dus nergens een automatische ronde die de productieweg van Werk OS
   (passkey, PostgreSQL) bewijst. Lokaal, tegen een eigen PostgreSQL 16,
   slaagde hij op 22 december in 1 van de 4 rondes. De oorzaak van het zakken
   is gevonden en ligt niet bij Werk OS: vijftien seconden na een
   productiestart draait `kern.handelsregelwacht.check()`
   (`server/opzet/kernlaag4c.js`, daarna elke zes uur) en roept zestien keer
   `save()` aan buiten een verzoek (`server/kern/handelsregelwacht.js`). De
   PostgreSQL-schrijfpoort sluit dan bedoeld
   (`achtergrond: mutatie buiten requestcontext`, `server/db/postgres-verzoeken.js`,
   beschreven in de kop van `test/resync-licht.test.js`), en elk verzoek dat op
   dat moment loopt krijgt een 503 -- ook stijlbladen en scripts, waardoor de
   pagina die net laadt breekt. De proef eist nul 5xx en botst daar op tijd
   mee. Blijft de botsing uit, dan slaagt het hele scenario: passkey
   registreren en inloggen, uitvoeren, het verloren antwoord, hervatten zonder
   duplicaat en de rechtenintrekking. Open: de proef in een ronde MET database
   laten draaien, en beslissen of een achtergrondbewaring lopende verzoeken
   mag laten zakken.
   *Hersteld, 22 december 2026: de werkruimte van een zaak.* Support, Pipeline
   en Delivery lazen "de werkruimte onder de zaakcode"
   (`server/bedrijf/service.js`, `server/bedrijf/zaakwerk.js`), en het
   toegangsbeeld van de onderneming deed hetzelfde
   (`server/kern/onderneming/toegang.js`). Zo'n werkruimte bestaat niet: een
   werkruimte krijgt een eigen code ('W' + vijf hex), een zaak de hare uit haar
   naam. In het huis zelf kwam er dus nooit een ticket, kans of project op de
   balie, en zei het toegangsbeeld tegen elke ondernemer dat hij geen
   werkruimte had. De toetsen zagen het niet, want ze zetten zelf een
   werkruimte onder de zaakcode neer en bewezen daarmee alleen hun eigen
   opzet. Erger was de omgekeerde kant: heette een zaak toevallig (of met
   opzet) zoals de code van een vreemde werkruimte, dan had zij diens tickets
   gelezen en beantwoord.
   Nu is er een plek die zegt welke werkruimtes voor een zaak werken,
   `server/bedrijf/zaakketen.js`: de werkruimte hangt aan een
   Concern-entiteit (gezet door een directielid dat die entiteit bezit), de
   entiteit wijst de onderneming aan (door wie de onderneming bezit), en de
   onderneming is aan de zaak gekoppeld (met bewijs dat de zaak van hem is).
   Een koppeling is een aantekening van toen en bevoegdheid is van nu. Bij elke
   lezing wordt daarom opnieuw gekeken of entiteit en onderneming dezelfde
   eigenaar hebben, of die eigenaar in de werkruimte vandaag nog het recht
   `werkruimte` heeft en bij de zaak nog beheerder is, en of de werkruimte open
   is. Voor meelezen moet hij het bovendien met zoveel woorden hebben aangezet
   (par. 6.4). De koppeling `onderneming.werkruimte` van de contractklok
   telt hier met opzet NIET: die legt de ondernemer zelf, op zijn eigen
   leesrecht, en maakt de werkruimte niet tot de werkruimte van zijn zaak.
   Een zaak kan zo meer dan een werkruimte hebben; het nummer van een ticket,
   kans of project draagt daarom zijn werkruimte mee (`W1A2B3:nummer`), en bij
   het antwoorden op een ticket wordt de keten opnieuw gelopen: een sleutel
   uit het lichaam is geen bewijs.
   `test/marketing-werkos-keten.test.js` bouwt de keten langs de echte routes:
   wie mag het aanzetten, wat ziet de zaak dan, en wanneer houdt het op. Op de
   oude code zakt hij meteen, omdat de keuze om mee te lezen daar niet bestaat;
   `test/marketing-support.test.js`, `test/marketing-werkos.test.js` en
   `test/onderneming-toegang.test.js` leggen vast dat een naamgenoot onder de
   zaakcode niets oplevert, dat een vreemde eigenaar of een ontbrekende schakel
   de keten breekt, en dat een zaak niet in de werkruimte van een ander
   schrijft. Wat dit voor de ondernemer betekent: zolang de werkruimte de zaak
   niet laat meelezen blijven deze drie afdelingen voor Werk OS leeg. Het
   marketingscherm zegt dat bij Support, met waar hij het aanzet.
   De keten is sindsdien ook op de SCHERMEN te leggen. De routes bestonden, maar
   geen scherm riep ze aan, en Werk OS vroeg om een entiteitnummer dat nergens
   stond. In Concern wijst de eigenaar bij "Onderneming en zaak" zijn
   onderneming aan en koppelt hij de zaak waar hij beheerder van is
   (`public/apps/concern-onderneming.js`, met een bevestiging, want op een
   scherm is dat niet terug te draaien). In Werk OS, Uitgaven, kiest hij zijn
   entiteit uit een lijst en zet hij "Zaak laten meelezen" aan. De keuzelijsten
   daar beginnen bij wat er nu geldt: ze begonnen altijd bij de eerste keuze, en
   een klik zonder te kiezen zette de betaalwijze dan terug op extern en het
   meelezen op uit. Losmaken is een eigen knop; een leeg veld is dat niet meer. Wie
   dezelfde entiteit nog eens koppelt, leest dat er niets is gewijzigd en hoe het
   meelezen nu staat (`server/bedrijf/entiteitbeeld.js`).
   `test/werkuitgaven.e2e.js` legt de hele keten in een echte browser.
   *Lek gevonden en gedicht, 22 december 2026: de brug onderneming-werkruimte.*
   Buiten `/api/bedrijf` om bestond een tweede weg naar een werkruimte:
   `/api/onderneming/werkruimte` koppelde ELKE bestaande werkruimtecode aan de
   eigen onderneming, en `/api/onderneming/contracten` gaf daarna titel,
   wederpartij en data van de contracten van die werkruimte. Een proef met twee
   losse accounts bevestigde het; een niet-bestaande code gaf bovendien een
   ander antwoord dan een bestaande, dus de deur was ook een orakel. Nu geldt
   dezelfde regel als in Werk OS zelf (`werkPoort(..., 'recht')`): de eigenaar
   van de onderneming moet in die werkruimte een actief lid zijn dat aan zijn
   RTG-account hangt, met de rol directie of jurist en een venster dat vandaag
   open staat. Dat wordt bij het koppelen EN bij elke lezing gewogen, zodat ook
   een oude koppeling niets meer leest; bestaat-niet en niet-van-u geven
   hetzelfde antwoord (`server/kern/onderneming/contracten.js`,
   `test/onderneming-contracten.test.js`,
   `test/onderneming-werkruimtebrug.test.js`; die laatste zakt op de oude code).
   De tenantroutes (`/api/tenant`, `TENANT.md`) lezen de rollen van een
   werkruimte en vallen buiten deze poort.
   *Productiefout gevonden en hersteld, 22 december 2026: het marketingscherm op
   een lege opslag.* Met PostgreSQL weigert de opslag een antwoord dat iets
   veranderde zonder het te bewaren
   (`server/db/postgres-verzoeken.js`). Terecht, maar zestien schermen en knoppen
   die niets te bewaren hadden, maakten bij het openen een lege bak aan en gaven
   dus een 500 zolang niemand die bak ooit had gevuld: de balie, de planning,
   vindbaarheid, "Uw publiek", de knoppen van Support, Pipeline en Delivery, het
   PR-overzicht, het postvak van de zaak, de eigen site, de loonaangiftes, de
   teampostvakken, en "mijn onderneming" en het Concern van een ondernemer. Op
   een gewone testopslag is daar niets van te zien. Lezen schept nu niets meer (`kijk()` naast `bak()`,
   `server/kern/eigencollectie.js`); `test/leeszonderscheppen.test.js` bewaakt
   dat per eigenaar en `test/marketing-verse-opslag.pg.test.js` opent alle
   marketingschermen op een lege PostgreSQL-database, schrijft erop en start
   opnieuw. Buiten marketing bestaat dezelfde fout nog op andere schermen van het
   huis; dat is een eigen besluit.
3. ~~**Outreach naar buiten**: blijft het bij inkomend en binnen RTG?~~
   *Besloten op 20 december 2026: ja* (par. 6.6a).
4. ~~**De directe factuur-AI**: laten staan, of ook via de balie?~~
   *Besloten op 20 december 2026: via de balie* (par. 6.6a).
5. **Wie mag goedkeuren op de balie**: alleen de manager (zo is het nu), of ook
   een medewerker die de manager daarvoor aanwijst?

## 7. De demozaak

Wie het marketingscherm in de demostand opent, ziet zonder voorbereiding bij elke afdeling "nog niets". `npm run demo:marketing` vult daarom één demozaak, Sal de Mar (`KIKUNOI`), op een lokale server in Magnaat Test (`RTG_MAGNAAT_TEST=1`, `server/testomgeving.js`) (`scripts/demo-marketing.js`).

- **Alleen via de voordeur.** Het script gebruikt dezelfde API-routes als de app, met de demo-inlog en de demopincode van de manager. Niets schrijft rechtstreeks in de opslag, dus elke stap gaat door dezelfde controles, hetzelfde journaal en dezelfde huisregels.
- **Wat er komt te staan:** het merkdossier, een aanmelding voor post, een gastvraag met een allergie (spoed), een Salon-bericht met een reactie van een zakelijk lid, een open factuur, een site op het RTG-web, en de voorstellen van Post Writer, Email Writer, Page Updater, Support, Comment & DM, Lead Magnet, het nurture-draaiboek en de SEO Writer. Alles wacht op de balie; het script keurt niets goed.
- **Wat het niet verzint:** geschiedenis. De factuur is van vandaag en dus niet vervallen; de Invoice Chaser zegt eerlijk dat er niets na te bellen is.
- **Alleen lokaal en één keer.** Een adres buiten deze machine wordt geweigerd. Heeft de zaak al een merkdossier, dan zet het script niets bij.

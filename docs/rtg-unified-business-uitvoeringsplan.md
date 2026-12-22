# RTG Next — Unified Business & Adaptive Intelligence-uitvoeringsplan

Onderzoeks-, bouw- en planningsbijlage, bijgewerkt 8 december 2026, bij [het afbouwprogramma](../AFBOUWPROGRAMMA.md), [het Premium Afbouwplan](rtg-premium-afbouwplan.md) en de bestaande richting [RTG 2030](rtg-2030.md).

**Doel:** de functionele breedte van een enterprise-suite verbinden met een RTG-omgeving die zich vormt naar onderneming, activiteit, functie, persoon en context. WorkOS is de primaire zakelijke omgeving; de vier werelden gebruiken domeincapabilities via hun bestaande eigenaren.

**Status:** gecombineerd uitvoeringsplan met een eerste lokale implementatie (§15); geen productkwalificatie of livegang. De opdracht autoriseert plan en bouw. Nieuwe bouwscope wordt bij uitvoering expliciet aan het bestaande afbouwprogramma gekoppeld; bestaande afgewezen modellen en externe voorwaarden worden niet stilzwijgend opgeheven. RTG Next is de naam van dit samenhangende programma, geen extra platformlaag of completion-register.

## 1. Onderzochte basis en beperkingen

Onderzocht: lokale checkout met HEAD `0c1883178fbd85b882935e4850f3e76e4666d19d`, plus aanwezige ongecommitte wijzigingen. Deze checkout is niet als actuele remote main of productie geverifieerd. Bestaand werk is behouden. De tellingen hieronder zijn opnieuw uit de lokale code gelezen; historische documentcijfers zijn geen actuele productstatus.

| Onderdeel | Vastgesteld | Betekenis |
|---|---|---|
| Bedrijfsregister | 79 genres, 28 sectoren | Mijn eerdere vermelding van 26 sectoren was verouderd. |
| Aanvraagstanden | 57 open, 10 met bewijs, 8 intern, 2 uitnodiging, 2 huis | 67 aanvraagbare soorten; aanvraagbaar betekent niet operationeel bewezen. |
| Werkvormen | 9 afgeleide combinaties | Meerdere activiteiten per zaak zijn al mogelijk. |
| Concern | Entiteiten, vestigingen, operating units, employment en scopes aanwezig | Een hotel en restaurant kunnen al als afzonderlijke units aan één vestiging hangen. |
| PersonalOS | Deterministische compositie, voorkeuren, versiehash en Authority-adapter aanwezig | Geen nieuwe personalisatiebackend nodig; zakelijke diepte en contextketens moeten worden uitgebreid en bewezen. |
| APPWERKT | Opgeslagen telling 114 BEWEZEN, stempel 9 november 2026, commit `d3a2cd8a66` | Dit bewijs hoort niet bij deze gewijzigde checkout; hieruit volgt geen actuele 114/114-claim. |

Bronnen: [genres](../server/seed/genres.js), [werkvormen](../server/kern/werkvormen.js), [vestigingen](../server/kern/concern/vestiging.js), [PersonalOS-engine](../server/kern/personalos/engine.js), [APPWERKT](../APPWERKT.json).

Dit is een architectuur- en broninventarisatie met gerichte code-inspectie, aangevuld met de lokale tests en microbenchmarks uit §15. Er zijn geen nieuwe volledige operationele keten-, productiebelasting- of productievrijgaveproeven uitgevoerd. Bestandsaanwezigheid is een aanknopingspunt voor hergebruik, geen bewijs van volledige werking. Waar een volledige keten niet is aangetoond, staat een onderzoeks- of bouwopdracht; dat is geen absolute uitspraak dat nergens bruikbare code bestaat.

### Odoo als vastgezette referentie

De openbare [Odoo-appcatalogus](https://www.odoo.com/page/all-apps) is geraadpleegd. Voor toetsbare details gebruikt deze eerste versie **Odoo 19.0-documentatie**; dit is een expliciete vergelijkingsbasis, geen bewering dat 19.0 de nieuwste release is. Een volledige vergelijking van alle modules, edities, landen en optionele integraties is nog niet uitgevoerd.

De eerste detailbronnen zijn [Studio](https://www.odoo.com/documentation/19.0/applications/studio.html), [automatiseringen](https://www.odoo.com/documentation/19.0/applications/studio/automated_actions.html), [Manufacturing](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing.html), [stuklijsten](https://www.odoo.com/documentation/19.0/applications/inventory_and_mrp/manufacturing/basic_setup/bill_configuration.html) en [payroll-localisaties](https://www.odoo.com/documentation/19.0/applications/hr/payroll/payroll_localizations.html).

De functionele vergelijking legt per use case versie, Community/Enterprise-editie, land, benodigde provider en meetdatum vast. Een bedrijfsuitkomst mag in RTG anders worden bereikt. De benchmark verandert alleen via een beoordeelde wijziging, zodat de ontwikkelachterstand meetbaar blijft. Odoo heeft zelf al configureerbaarheid, automatisering en branchespecifieke mogelijkheden; het RTG-onderscheid moet in de werkelijke gebruikersroute worden bewezen.

## 2. Architectuur: samenvoegen met wat er staat

| Naam uit het voorstel | RTG-basis | Concrete keuze |
|---|---|---|
| Universal Capability Platform | Functieregister, domeinroutes, SCHERMEIGENAAR, Experience | De zestien groepen zijn een productindeling boven bestaande eigenaren. Geen zestien nieuwe backends. |
| Business DNA Resolver | Genres, werkvormen, Concern, onderneming/intake | Een versiebeheerd bedrijfsprofiel samenstellen uit bestaande bronnen. |
| Experience Compiler | PersonalOS-engine en catalogusadapter, Experience, ADAPTIEF | Bestaande compositie uitbreiden met bedrijf, vestiging, functie en gevalideerde sectorconfiguratie. |
| Process Intelligence | Domeinwerkstromen, bedrijfsregels, uitvoerings- en herstelcontracten, Loop Fabric | Alleen ontbrekende duurzame procescoördinatie toevoegen; bestaande domeinen blijven beslissen en schrijven. |
| RTG Studio | Create, Webmaker, Office-formulieren, bedrijfsregels, App Store | Eén zakelijke configureerervaring; geen hergebruik van een toevallig gelijknamige Studio zonder betekeniscontrole. |
| Rahul, Edge en Blikveld | Bestaande schil, communicatie, Experience en beveiligde actieroutes | Dezelfde bron en actie op hoofdscherm en tweede scherm; geen eigen klanten-, taak- of beladministratie. |
| Trust & Governance | Accounts, Authority, tenant, bewijs, Sentinel en releasepoorten | Vanaf de eerste wijziging toepassen; geen late beveiligingsfase. |

Leidend: [PLATFORM](../PLATFORM.md), [CONCERN](../CONCERN.md), [PERSONALOS](../PERSONALOS.md), [CREATE](../CREATE.md), [OS](../OS.md), [AFBOUWPROGRAMMA](../AFBOUWPROGRAMMA.md).

### Gedeelde contracten, domeineigen gegevens

De twaalf objectnamen uit het voorstel zijn bruikbare begrippen voor vindbaarheid en uitwisseling. Ze worden geen twaalf verplichte supertabellen en ook geen universeel objecttype. OFFICE en PLANNING hebben eerder onvoldoende gemeenschappelijke betekenis gevonden voor zo'n model.

- Een klant, gast en medewerker kunnen naar dezelfde gecontroleerde identiteit verwijzen; hun relaties, dossiers en toegangsrechten blijven bij de verantwoordelijke organisatie en het domein.
- Een kamer, tafel en voertuig gebruiken passende beschikbaarheidscontracten. Hun boekingsvoorwaarden, capaciteit, prijs, conflictregels en lifecycle blijven domeineigen.
- Een financiële betaling, verkooporder en terugbetaling behouden hun eigen transactieregels. Een gedeelde referentie maakt ze vindbaar; zij maakt ze niet onderling uitwisselbaar.
- Contracten, documenten, taken en servicezaken worden gekoppeld via bronverwijzingen en toegestane acties. Een view mag geen tweede administratie worden.

Uitbouwen vanaf [Experience-objectrefs](../server/kern/experience/objectrefs.js), de bestaande envelop en domeincontracten. Per koppeling vastleggen: brondomein, referentie, schemaversie, organisatie/context, classificatie, vereiste bevoegdheid, toegestane werkwoorden, conflictgedrag en herkomst. Niet elk veld hoeft in elke bestaande referentie te worden toegevoegd; gebruik de juiste bestaande contractlaag.

Een gedeelde infrastructuur geeft een hotelgroep bovendien geen automatisch gezamenlijk klantenbestand over alle juridische entiteiten. Gedeeld inzicht is een toegestane projectie met doel en scope.

## 3. Zestien productgroepen: hergebruik, achterstand en eindproef

Alle bronnen hieronder zijn bestaande lokale aanknopingspunten. De kolom 'nog sluiten' bevat de vereiste delta naar het doel, niet een verklaring dat elk genoemd onderdeel volledig ontbreekt. Eerst de exacte bestaande route meten, vervolgens aansluiten, repareren of bouwen.

| Groep | Gevonden RTG-basis | Nog sluiten / bouwen | Vereiste eindproef |
|---|---|---|---|
| Commerce | `server/bedrijf/klant-pijplijn.js`, `kern/onderneming/pijplijn.js`, `offertebouw.js`, `kern/commerce/`, `kern/retail/` | Eigenaarschap van overlappende klant-/verkooproutes vastleggen; lead, offerte, order, levering, abonnement, verhuur en retour als complete routes kwalificeren; verlenging en prijsversies | Lead → geaccepteerde offerte → levering → factuur → betaling → gedeeltelijke retour, ook bij dubbel verzoek |
| Finance | `kern/factuur.js`, `factuurcorrectie.js`, `factuursaldo.js`, `kern/bank/grootboek.js`, `kern/fiscaal/`, `bedrijf/beeld-consolidatie.js` | Zakelijke boekhouddekking en grootboekeigenaar per entiteit aantonen; periodeafsluiting, bankreconciliatie, analytische administratie, valuta, intercompany en eliminaties kwalificeren | Een maand afsluiten met creditnota, bankverschil en intercompany; totaal sluit en iedere post heeft herkomst |
| People | `kern/concern/employment.js`, `bedrijf/indienst.js`, `uitdienst.js`, `kern/onderneming/werving.js`, `kern/payroll/` | Werving → contract → toegang → rooster → loon samenvoegen; land-/jaar-/cao-dekking expliciet; offboarding en correcties; geen personeelsranglijst | Aannemen, opleiding, eerste loonrun, correctie en uitdienst; ingetrokken toegang werkt direct op alle oppervlakken |
| Operations | `bedrijf/project.js`, `taak.js`, `kern/onderneming/klussen.js`, `capaciteit.js`, bestaande planning | Opdracht, planning, uren, werkbon en kosten verbinden; afhankelijkheden, reistijd en gedeelde capaciteit onder echte conflicten meten | Twee opdrachten concurreren om dezelfde medewerker; herplanning blijft verklaarbaar en leidt tot correcte facturatie |
| Supply Chain | `kern/groothandel/`, `kern/retail/`, `kern/onderneming/voorraad.js`, `kern/keuken/voorraad.js`, `kern/rtfos/inkoop.js` | Voorraadbron per domein kiezen; magazijnlocaties, eenheden, transfers, barcode, batch/serienummer, reservering, telling, waardering en retouren afbouwen | Inkoop → deellevering → voorraad → verkoop → retour; dubbele scan en gelijktijdige laatste voorraad geven geen dubbeltelling |
| Manufacturing | Hardwarelab heeft conceptuele stuklijsten; voorraad-, onderhouds- en planningsbouwstenen bestaan | Een complete MRP/PLM-keten is in deze scan niet aangetoond. Groot bouwpakket: versievaste BOM, bewerkingen, werkcentra, capaciteit, productieorders, WIP, kostprijs, afval, kwaliteit, wijzigingsbeheer en traceerbaarheid | Grondstof inkopen → produceren → kwaliteitsafkeur/herwerk → gereed product → levering; voorraad en kosten sluiten |
| Office | `kern/office/` met documenten, delen, rechten, samenwerking, formulieren, DOCX/XLSX-code | Huidige formaten en documentmodel tegen verliesproeven meten; rijke tekst, revisies, gelijktijdig bewerken, presentaties, kennis en export afbouwen | Twee mensen bewerken een document; conflict, herstart en export/import behouden afgesproken inhoud en classificatie |
| Sign | `bedrijf/contract.js`, `samentekenen.js`, `tekengrens.js`, `kern/onboarding/tekenvast.js` | Bedrijfsgoedkeuring onderscheiden van documentondertekening; ondertekenaars, volgorde, bevroren documentversie, verval, weigering en bewijsbundel verbinden; benodigde externe trustdienst expliciet | Wijziging ná ondertekening maakt oude instemming niet geldig voor nieuwe inhoud; volledige bewijsbundel exporteerbaar |
| Marketing | `kern/rtgcampagne.js`, `kern/rtfos/campagnes.js`, RTMail, Salon en publicatiekanalen | Zakelijke campagnecyclus, segmentatie binnen bevoegdheid, kanaaltoestemming, uitschrijving, afleverstatus, frequentie en attributie; echte mail/sms/social-koppelingen | Campagne voorbereiden, goedkeuren, verzenden en meten; ingetrokken toestemming voorkomt verzending, ook bij retry |
| Digital | `kern/webmaker*.js`, Commerce, retail en bestaande portalen | Website, productcatalogus, checkout, klantportaal, CMS, formulieren, domein, SEO en retouren als één beheerde publicatieroute | Ondernemer publiceert, klant koopt, bedrijf levert en verwerkt retour; rollback bewaart orders |
| Communication | `kern/comm/`, `kern/rtmail*.js`, `routes/staff/bellen.js`, `routes/social/bellen.js` en gedeelde Edge-communicatie | Zakelijke context en kanaalcontinuïteit; echte externe mail/telefonie waar gewenst; browser-/apparaatproeven voor chat, audio en video, permissies en netwerkherstel | Twee echte deelnemers bellen/videochatten, wisselen scherm en netwerk; juiste zaak blijft gekoppeld, beëindigen stopt media |
| Service | `kern/service/`, `bedrijf/service.js`, afspraken en bestaande veldrollen | Ticket → triage → SLA → planning → uitvoering → nazorg; beschikbaarheid en escalatie per team; geen tweede casebackend | Klantmelding wordt veldopdracht, medewerker lost op en klant ontvangt de juiste terugkoppeling; uitval is herstelbaar |
| Learning | `kern/lesmaker.js`, `server/school/`, bestaande leer- en vakbewijsfuncties | Zakelijke opleidingen aan functie en onboarding koppelen; competenties, toetsing, certificaatverval en bevoegdheid onderscheiden | Opleiding afronden, bewijs aftekenen en vervallen laten raken; verlopen bewijs verleent geen werkbevoegdheid |
| Intelligence | PersonalOS, Experience, `bedrijf/inzicht.js`, `inzicht-graaf.js`, `kern/service/kwaliteit.js`, Rahul | Brongegronde KPI's en rapporten, metriekdefinities, actualiteit, ontbrekende bronnen, forecasting met onzekerheid en nul-/nameting | Dashboardbedrag herleiden tot bron; ontbrekende data is zichtbaar; Rahul antwoordt binnen actieve organisatie |
| Studio | Create, Webmaker-versies, Office-formulieren, `bedrijf/regels.js` en `regelpoort.js` | Eén configureerervaring, versie/diff/preview/publicatie, beperkte schema-uitbreidingen, workfloweditor, migratie en rollback; zelfgemaakte objecten alleen tenantgebonden en onder domeincontract | Regel ontwerpen, simuleren, goedkeuren, publiceren, terugzetten; maker kan geen rechten of financieel grootboek omzeilen |
| Governance | Authority, tenant, Concern, bedrijfsregels, audit, bewijs- en releaseketen | Per use case controles, functiescheiding, bewaartermijnen, export, sleutelbeheer, herstel, risico/ESG-bronnen en bewijs toewijzen | Rol intrekken, tenant wisselen, backup herstellen en audit controleren; resultaat hoort bij exact gemeten kandidaat |

Prioritaire onbekenden: manufacturing, warehouse-diepte, marketingkanalen, volledig veilige Studio-uitbreidingen en internationale payroll/accounting. Behandel deze als aparte productketens met eigen bewijs; tel algemene modules niet als functionele pariteit.

## 4. Business DNA als uitbreiding op bestaande werkvormen

Het bedrijfsprofiel verwijst naar organisatie, entiteit, vestiging en operating units. Daaruit volgen activiteiten, landen/valuta/tijdzones, schaal, rollen, bevestigde bedrijfsdoelen en benodigde configuratie. Het profiel bewaart geen kopieën van klanten, personeel, financiële data of effectieve rechten.

De samensteller volgt deze volgorde:

1. Lees de bestaande organisatie- en activiteitenbronnen met hun versies.
2. Leid kandidaatfuncties af uit genres en werkvormen; vul sectorconfiguratie aan met terminologie, documenten, KPI-definities en procesvoorstellen.
3. Controleer productbeschikbaarheid, contractdekking, configuratie, vereiste bewijsstukken en actuele bevoegdheid. Een capability afleiden is geen toegang verlenen.
4. Toon een begrijpelijk voorstel met redenen en ontbrekende voorwaarden. De ondernemer bevestigt activiteiten en inrichting.
5. Activeer de benodigde configuratie via bestaande routes; maak de eerste echte taken beschikbaar.
6. Versiebeheer de inrichting. Toevoegen, stoppen en verplaatsen van een activiteit krijgen een impactoverzicht en herstelpad; historie blijft bestaan.

Nog te bouwen: de samengestelde zakelijke onboarding, versievaste sectorconfiguraties, conflictregels tussen activiteiten, koppeling aan zakelijke PersonalOS-context, preview/diff en gecontroleerde activatie. Bestaande `werkvormen.js` en Concern blijven eigenaar van hun feiten.

**Eerste samengestelde proef:** hotel + restaurant + transferdienst onder één entiteit en twee vestigingen. De manager ziet bezetting, open service en goedkeuringen; receptie check-ins; housekeeping kamers; chauffeur ritten. Een restaurant toevoegen wijzigt de juiste rollen en werktafel, zonder een tweede gastendossier of financieel grootboek aan te maken.

## 5. Adaptive Experience en Edge

PersonalOS krijgt een zakelijke compositie boven de bestaande catalogus en Authority-adapter. De input is bedrijf, vestiging, rol, expliciete voorkeur, toegankelijkheid, apparaat en actuele taak. De output bevat passende ingangen, taal, prioriteiten en contextacties met uitleg. De gebruiker kan vastzetten, terugzetten en alle toegestane functies terugvinden.

Cache eerst het gedeelde, niet-persoonlijke configuratiedeel. Een eventuele persoonlijke cache gebruikt minimaal organisatie, subject, actieve context en revisies van profiel, catalogus, voorkeuren en beleid. Bij intrekking, contextwissel of uitloggen worden relevante caches en zichtbare data gewist; late antwoorden uit de oude context worden verworpen. TTL is niet voldoende voor intrekking. Iedere beschermde lees- en schrijfhandeling controleert opnieuw de actuele bevoegdheid.

Edge blijft een gedeelde bediening en tweede werkoppervlak. Op desktop kan de gast tegelijk een document en gesprek gebruiken; op tablet wordt de indeling beperkter; mobiel houdt één taak voorrang. Een gesprek of videobelverbinding verhuist als dezelfde sessie, zodat openen in Edge geen tweede gesprek, camera of dubbele actie start. De gesloten stand en rustige lippenbediening blijven onderdeel van de bestaande productrichting.

Gebruikersonderzoek vergelijkt restaurant, advocatenkantoor, zelfstandige en multinational op dezelfde taken: een klant vinden, een taak afronden, een uitgave goedkeuren en van context wisselen. Meet taaksucces, tijd, fouten en begrijpelijkheid; geen vergelijking van de waarde of prestaties van mensen.

## 6. Process Intelligence: de ontbrekende verbindingen

Een Office-goedkeuringsstroom, notificatiedraaiboek of Fabric-projectie is niet vanzelf een duurzame algemene workflow-engine. De eerste opdracht meet de bestaande uitvoeringscontracten tegen onderstaande eisen en bouwt uitsluitend de ontbrekende coördinatie.

Per procesdefinitie nodig: versie, eigenaar, trigger, toegestane domeinacties, stapvoorwaarden, gegevensclassificatie, goedkeuringspunten, timeout, retrybeleid, compensatie en beheerder. Per uitvoering: bronreferenties, actuele stap, actor, oorzaak/correlatie, resultaatbewijs en herstelstand. Lopende processen blijven op hun oorspronkelijke definitieversie, tenzij een expliciete, geteste migratie plaatsvindt.

Een retry herhaalt geen extern effect op goed geluk. Gebruik bestaande idempotentiesleutels en uitgaande gebeurtenisregistratie waar aanwezig; bewijs crash na effect maar vóór bevestiging, dubbele callbacks en herstart. Een geboekte betaling wordt niet 'teruggedraaid' door een workflowstatus te wijzigen: herstel loopt via het financiële domein. Uitnodigen, publiceren, betalen en andere beschermde effecten behouden hun bestaande menselijke poort.

**Eerste proces:** kandidaat → beoordeling → contractconcept → ondertekening → employment → rolconfiguratie → opleiding → rooster → eerste gecontroleerde loonvoorbereiding. Bij iedere overgang staat vast welk bestaand domein schrijft. Uitdiensttreding is een eigen tegenproef: rollen, sessies, apparaten en open taken volgen de bestaande offboardingregels.

## 7. Studio in drie uitvoerbare stappen

**Stap A: bestaande instellingen begrijpelijk maken.** Formulieren, documenttemplates, dashboards en goedkeuringsregels configureren via de bestaande routes. De regel 'boven €500 financieel directeur, boven €5.000 óók eigenaar' rust op `bedrijf/regels.js`, `regelpoort.js`, rollen en `samentekenen.js`. Nog nodig: Rahul-voorstel, roltoewijzing, effectpreview, versiebeheer en simulatie op €500, €500,01, €5.000 en €5.000,01. Cumulatieve eisen, valuta, btw-grondslag, afwezige goedkeurder, vervanging en functiescheiding worden expliciet gekozen.

**Stap B: veilige procescompositie.** Een editor kan alleen geregistreerde voorwaarden en acties verbinden. Rahul produceert een valideerbaar voorstel; geen willekeurige scriptcode of SQL. Een testomgeving oefent de echte poorten met geïsoleerde data en beperkte externe adapters. Voor publicatie worden bereik, effecten, rechten en herstel zichtbaar.

**Stap C: gecontroleerde eigen objecten.** Alleen waar de bestaande domeinen geen passende eigenaar hebben: tenantgebonden schema-uitbreidingen met typed velden, relaties, veldrechten, limieten, import/export, bewaartermijn, indexbeleid en migratieplan. Ze mogen geen bestaande betaling, identiteit of voorraadadministratie vervangen. Maak van deze stap een afzonderlijk werkpakket onder Create; zelfgemaakte objecten zijn geen voorwaarde om stap A te leveren.

## 8. Functionele pariteit zonder tweede waarheid

Een Odoo-naar-RTG-mapping wordt een plannings- en referentiebron binnen de bestaande inventaris. APPWERKT blijft de bron voor voltooiing; SCHERMEIGENAAR voor scherm-eigenaarschap; het afbouwprogramma en TOEZEGKLASSEN voor scope. Een nieuw pariteitsrapport wordt uit die bronnen afgeleid en krijgt geen handmatig groen vinkje.

Elke mappingrij bevat: stabiele requirement-id, referentieversie/editie/land, module/use case, RTG-domeineigenaar, bestaande route en scherm/capability, ontbrekende overgang, scopeklasse, afhankelijkheid, vereiste proef, bewijsverwijzing met broncommit/omgeving, externe voorwaarde en oplevercriterium. Per capability wordt minimaal het normale pad én weigering, conflict, dubbele uitvoering en herstel vastgelegd.

Voorgestelde eerste rijen: CRM verkoopcyclus; maandafsluiting; NL-loonrun; documentondertekening; inkoop/voorraad/retour; BOM/productie/kwaliteit; tenantgebonden Studio-regel; e-commerce retour; campagne/uitschrijving; audio/video-herstel. Elk is daarna opgesplitst in toetsbare bedrijfsuitkomsten, niet alleen appnamen.

Gebruik onafhankelijke assen: **scope**, **implementatie**, **integratiebewijs**, **security-/land-/providerdekking** en **releasebesluit**. De acht voorgestelde presentatiestatussen mogen hiervan een leesbare afgeleide zijn; geen nieuwe lineaire ladder waarbij een vinkje 'security' eerdere gaten verbergt. 'Nog niet onderzocht' is noodzakelijk naast 'niet geïmplementeerd'. Deep Green blijft kandidaat- en omgevinggebonden intern bewijs, geen externe certificering.

Meet pariteit alleen over een expliciete noemer. Rapporteer aantallen aangetoonde bedrijfsuitkomsten, open uitkomsten en externe blokkades per vastgezette scope. Geen suitebreed percentage op basis van aantallen routes, schermen of bestanden.

## 9. Bouwvolgorde: tien fasen binnen het bestaande programma

| Fase | Concrete oplevering | Afhankelijkheid en stopcriterium | Bestaande werkstroom |
|---|---|---|---|
| 1. Inventaris en benchmark | Requirements naar eigenaar, huidige bron, Odoo-referentie, ontbrekende overgang en proef; actuele kandidaat vastleggen | Iedere pilotrequirement heeft eigenaar en reproduceerbare meetroute; onbekend blijft zichtbaar | A |
| 2. Zakelijke context | Organisatie/vestiging/rol activeren en wisselen; actuele rechten, intrekking en datawissing | Twee tenants plus privé/werk getest; geen oude respons na contextwissel | D + B |
| 3. Business DNA | Samengestelde activiteiten, inrichtingvoorstel, configuratieversie, preview en gecontroleerde activatie | Hotel/restaurant/transfer zonder dubbele bron; activiteit stoppen bewaart historie | D + C |
| 4. Adaptieve werkdag | Zakelijke PersonalOS, relevante navigatie/KPI's, Edge en alle-functies-ingang | De vier pilotrollen voltooien echte taken op desktop/tablet/mobiel; toegankelijkheid en context blijven correct | D + C |
| 5. Gedeelde procesafbouw | Hiring/onboarding en offerte-tot-betaling, met duurzame voortgang en herstel | Geen dubbel effect na crash/retry; menselijke poorten aantoonbaar; domeineigenaarschap blijft intact | D + B + C |
| 6. Eerste sectoruitgaven | Reisbureau/concierge, samengestelde hospitality en zelfstandige dienstverlener | Volledige dagelijkse ketens en hun failurepaden; TravelOS-provider-/contractblokkades afzonderlijk gesloten | C + D |
| 7. Studio A/B | Configuratie, previews, goedkeuring, versievaste workflows en rollback | €500/€5.000-proef plus ongeautoriseerde maker en actieve oude procesversie | D + B |
| 8. Enterprise functionele breedte | Supply Chain, Manufacturing, marketing, Office/Sign-diepte en internationale dekking per pakket | Elke keten door dezelfde kwalificatie; Manufacturing bouwt op aantoonbare voorraad-, kosten- en planningsgrond | D + C |
| 9. Studio C en enterprise-schaal | Schema-uitbreidingen, integraties, migratie, multi-company en schaal/herstelproeven | Werkelijke schemamigratie/rollback, functiescheiding, bulkgebruik en beproefde disaster recovery | D + B |
| 10. Gecontroleerde vrijgave | Samengevoegd bronbewijs, operationele inrichting, canary, rollback en expliciet releasebesluit | Alle toepasselijke APPWERKT-, EXPERIENCEWERKT-, Deep Green- en productiepoorten geldig voor dezelfde kandidaat | A + B + C + D |

Security, performance, toegankelijkheid en regressiebewijs beginnen in fase 1 en gelden in iedere fase. Fase 9 verdiept schaal en operatie; zij start die verantwoordelijkheid niet. Fase 10 geldt per leverbare verticale release, niet pas na de hele suite. De tien fasen vervangen de bestaande werkstromen niet.

### Eerstvolgende concrete werkpakketten

| Pakket | Wijzigingsgebied | Oplevering | Acceptatie |
|---|---|---|---|
| UB-01 | Bestaande scope-/bewijsinventaris en referentiemapping | Volledig uitgesplitste pilotbacklog, met huidige commit en eigenaars | Geen onbekende eigenaar of impliciet overgenomen oude groenstatus |
| UB-02 | Concern + accounts/sessies + Authority | Actieve bedrijfs-/vestigingscontext door lees- en actiepaden | Tenant A/B, rolintrekking, uitloggen, late response en twee apparaten |
| UB-03 | Werkvormen + Concern + bestaande onboarding | Profielcompositie voor hotel, restaurant, transfer | Voorstel verklaart bron en ontbrekende configuratie; stop/uitbreiding herstelbaar |
| UB-04 | PersonalOS + Experience + gedeelde UI | Dagwerktafel per manager, receptie, housekeeping en chauffeur | Iedere rol vindt en voltooit haar top drie taken; alle overige toegestane functies vindbaar |
| UB-05 | Bedrijfsregels + Create-configuratie + Rahul | Uitgavenregel met simulatie en publicatie | Grensbedragen, cumulatieve goedkeuring, ontbrekende rol, intrekking en rollback |
| UB-06 | Bestaande communicatie + Edge | Chat/audio/video met dezelfde actieve zaak en sessie | Twee deelnemers, microfoon/camera geweigerd, netwerkverlies, reconnect en correct beëindigen |
| UB-07 | Commerce + Finance + Service | Eerste volledige klantorder met nazorg en herstel | Offerte, levering, factuur, betaling, retour; geen schijnbevestiging zonder providerbewijs |

UB-01 begrenst de uitvoering. UB-02 gaat vóór zakelijke compositie en caching. UB-03 en UB-04 leveren de eerste herkenbare bedrijfservaring. UB-05 bewijst configureerbaarheid, UB-06 sluit de eerder gevraagde communicatieroute, UB-07 bewijst economische samenhang. Een afzonderlijke routeproef voor hiring volgt zodra de betrokken contract-, People- en Learning-overgangen klaar zijn.

## 10. Pilots en commerciële prioriteit

| Pilot | Wat hij moet bewijzen | Grens |
|---|---|---|
| RTG Travel + onafhankelijke reisagent | Zelfde reissoftware, eigen klant, leverancier, contract en betaling; aanvraag → offerte → levering → nazorg | Aansluiten op TRAVELOS-UITVOERING; softwaredekking is geen directe boekbaarheid |
| Hotel + restaurant + transfers | Meervoudig profiel, rollen, vestigingen, service en één verklaarde financiële samenhang | Geen persoonsdata tussen ondernemingen delen zonder passende bevoegdheid |
| Zelfstandig dienstverlener | Korte onboarding, opdracht, agenda, uren, factuur en klantcontact | Geen verplichte enterprise-inrichting voor één persoon |
| Advocatenkantoor als tweede golf | Dossier, tijd, vertrouwelijke documenten, contract en facturatie | Professionele dossier- en conflicteisen eerst valideren; een generiek klantrecord is geen volledige praktijksoftware |
| Internationale groep als schaalpilot | Entiteiten, lokale regels, valuta, intercompany, rollen en export | Geen internationale payroll-/boekhoudclaim zonder land- en jaardekking |

Reizen blijft de eerste commerciële identiteit. Hospitality bewijst de samengestelde bedrijfsarchitectuur. Daarna verbreden naar dienstverleners en sectoren waarvan de concrete keten aantoonbaar sluit. Manufacturing blijft onderdeel van de ambitie en krijgt een eigen volledige oplevering, zonder de eerste reis-/service-uitgaven te blokkeren.

## 11. Prestaties, betrouwbaarheid en veiligheid meetbaar maken

| Doel | Meetcontract / acceptatie |
|---|---|
| API-lezen p95 ≤100 ms | Aangescherpt Next-streefdoel, geen huidige meting. Per routeklasse, inclusief auth, beleid en bronlezing; apart warme/koude cache, payload, dataset, gelijktijdigheid en hosting. Rapportage/export hebben aparte budgetten. |
| Profielresolutie p95 ≤10 ms | Alleen het benoemde cache-/compositiedeel; totale HTTP-tijd apart. Meet cachemiss en beleidswijziging. Cachewinst mag nooit intrekking vertragen. |
| INP p75 ≤150 ms; LCP p75 ≤1,5 s | Aangescherpte Next-streefdoelen. Representatieve desktop/tablet/mobiel en netwerk; meet belangrijke taken in echte sessies, niet alleen een lege demo. |
| Beschikbaarheid 99,99% | Langetermijn-SLO voor expliciete kernjourneys; venster, teller/noemer en externe afhankelijkheden vastleggen. Circa 4,32 minuten foutbudget per 30 dagen. Geen SLA-belofte vóór operationeel bewijs. |
| Dubbele financiële effecten: 0 | Invariant beproeven met herhaling, race, crash na commit, dubbele webhook en reconciliatie; geen algemene 'exactly once'-belofte over externe systemen. |
| Ongeautoriseerde tenanttoegang: 0 | Negatieve proeven over API, zoeken, export, objectrefs, cache, Rahul en Edge; onafhankelijke beoordeling voor de vrijgave waar vereist. |
| Audit kritieke handelingen: 100% | Definieer eerst de set kritieke acties. Bewijs registratie bij succes, weigering en storingen en verbind die aan actor, bronversie en uitkomst. |
| Herstel | RTO/RPO per gegevensklasse bepalen, daarna backup-restore en providerreconciliatie oefenen. Voor bevestigd geld geen stil verloren boeking; grens aantonen via ledger/commit/railbewijs. |

Passkeys/MFA, identiteit, tenant, policy, dataclassificatie, AI-toolgrenzen, encryptie en recovery worden op de bestaande eigenaren aangesloten. Cryptografische flexibiliteit begint met algoritme-/sleutel-/protocolinventaris, versiebeheer en migratieproeven; postkwantumvoorbereiding krijgt geen ongefundeerde veiligheidsclaim of nieuwe eigen cryptografie.

## 12. Uitvoering, migratie en productvrijgave

Begin met additieve configuratie en projecties boven bestaande bronnen. Nieuwe compositie wordt eerst vergeleken met de bestaande werktafel; verschillen en reden zijn zichtbaar. Iedere configuratiepublicatie heeft versie, wijzigingsbereik, bevoegde goedkeurder en vorige bruikbare versie. Configuratie terugzetten wist geen transacties en herschrijft geen reeds uitgevoerde processen.

Een vrijgavepakket bevat een schone bronkandidaat, gerichte normale en negatieve proeven, relevante bredere regressie, migratie-/herstelbewijs, versievaste configuratie en operationele afhankelijkheden. Livegang blijft afhankelijk van dezelfde bestaande productpoorten. Providers, lokale loonregels en trustdiensten worden niet door testadapters als echt bewezen beschouwd.

Er wordt nu geen betrouwbare totaaldoorlooptijd in weken gegeven: volledige use-case-inventaris, teamcapaciteit en externe doorlooptijden zijn nog niet vastgesteld. De eerste oplevering wordt begrensd tot UB-01 t/m UB-04. Meet daarna gerealiseerde doorlooptijd per complete keten en maak op basis daarvan capaciteit en volgorde concreet. Finance-localisaties, Manufacturing, Office-modelwerk en Studio C zijn zelfstandige grote werkpakketten.

**Beoogde eerste zichtbare uitkomst:** een ondernemer registreert een samengestelde zaak, bevestigt de inrichting en krijgt direct een relevante werkdag. Medewerkers zien hun eigen taken; Rahul verklaart en bereidt voor; Edge ondersteunt de actieve taak; de bestaande domeinen voeren bevoegd en controleerbaar uit. Dat is de eerste bewijsbare stap naar: *Everything connected. Everything built around you.*

## 13. RTG Next: de technische uitvoering onder dezelfde bedrijfsfuncties

De zestien productgroepen uit §3 bepalen **wat** een onderneming kan doen. De twaalf pijlers hieronder bepalen **hoe** dezelfde functies veilig, snel, adaptief en herstelbaar werken. RTG 2030 beschrijft al veel van deze richting. Next concretiseert die richting binnen de bestaande afbouw; het introduceert geen twaalf nieuwe infrastructuren. De vier OS’en blijven ervaringen boven gedeelde domeineigenaren. Identiteit, autorisatie, financieel gezag en privacy blijven onafhankelijk van de ervaringscompositie.

| Pijler | Aangetroffen basis om te hergebruiken | Nog bouwen of bewijzen | Vrijgavecriterium |
|---|---|---|---|
| Adaptive Intelligence | PersonalOS-engine, werkvormen, Concern, Experience, Authority | Samengesteld Business DNA en rolwerktafels uit UB-02–04; versie- en invalidatieregels | Ander bedrijf, rolintrekking en contextwissel leveren nooit oude bevoegdheden of persoonlijke data op |
| Universal Business Engine | Zestien domeinen en eigenaren uit §3 | Use-case-pariteit per Odoo-versie/editie/localisatie; geen modulevinkjes | Volledige normale, geweigerde en herstelketen per use case |
| Future Security | Gebonden kluisencryptie, release-trust, TLS, Authority | Inventaris naar beoordeeld migratiebeleid, workload-identiteit en gecontroleerde PQC-pilot | Historische decryptie, rotatie, downgradeweigering, scheiding van rollen en onafhankelijke beoordeling |
| Performance Engineering | PersonalOS-benchmark, bestaande performance-/browserproeven | Representatieve journey-baselines, queryplannen, bundle- en netwerkbudgetten | §11 per apparaat/netwerk/belasting; verbetering zonder verslechterde correctheid |
| Resource Intelligence | Kostenkern en peractie-mechanismen | CPU/RAM/netwerk/providerkosten per succesvolle bedrijfsactie, begrensde caches | Teller/noemer inclusief mislukte pogingen en retries; geen kosten- of energieclaim uit alleen CPU-tijd |
| Predictive Intelligence | Hospitality Universe, Rahul en domeinobservaties | Herkomstvaste voorspelcontracten, onzekerheid, backtests, driftbewaking | Beter dan benoemde eenvoudige baseline op niet-gebruikte data; onvoldoende data geeft geen stellige voorspelling |
| Digital Twin & Simulation | Magnaat, Hospitality Universe, bestaande simulatieregels | Zakelijke snapshotadapter en scenariovergelijking buiten het spel | Geïsoleerde, doelgebonden snapshot; geen productiecredentials of schrijfroute naar echte onderneming |
| Autonomous Reliability | Herstelproeven, circuit breakers, canary-/releasegereedschap, Sentinel | Beperkte runbooks, observatiegestuurde diagnose en beoefende failover | Rechten, budget, cooldown, stopknop, audit en herstelbewijs; geen vrije AI-shell in productie |
| Privacy Engineering | Codenamenkluis, scopes, Authority, toestemming | Context-/doelmatrix over zoeken, export, analytics, AI, cache en retentie | Werkgever kan geen persoonlijke LivingOS-data lezen; intrekking en verwijdering werken over afgeleide gegevens |
| Interoperability | Link, API-/capabilitycontracten en domeinadapters | Versiebeheer, webhookreplay, compatibiliteitsproeven en providergrenzen | Authenticated callbacks, idempotentie, limieten en aantoonbare reconciliatie |
| Developer Intelligence | Design System, catalogi, AST-controles, bestaande SDK-/Create-richting | Ontbrekende contractadapters en architecture fitness tests | Nieuwe functie gebruikt bestaande eigenaar; security niet omzeilbaar via Studio of gegenereerde code |
| Evidence Engineering | APPWERKT, Deep Green, bewijsmachine, imageherkomst | Bronvaste metingen en volledige operationele ketens op releasekandidaat | Eén herleidbare kandidaat; geen oud groen, demo of statische telling als productiebewijs |

Geen automatische migratie naar microservices, Kubernetes, Rust, WASM of een tweede eventbus. Iedere wijziging krijgt een gemeten knelpunt, eigenaar, compatibiliteitsstrategie, resourcebudget en terugweg. HTTP/3 en hybride TLS zijn transport-/providerkeuzes die afzonderlijk gemeten moeten worden; een clientlabel bewijst geen onderhandelde verbinding.

### 13.1 Cryptografische volwassenheid vóór nieuwe veiligheidsclaims

De Node-kluis heeft al AES-256-GCM, rijgebonden AAD, versieherkenning en een sleutelring in `server/accounts/gebonden.js`; onderhoud/rotatie heeft een bestaande eigenaar in `server/accounts/onderhoud.js`. `server/config/release-trust.js` begrenst Ed25519-releaseankers met rollen. `server/lib/tls.js` configureert TLS via de runtime. Deze mechanismen worden niet vervangen door één ongecontroleerde generieke encryptiehelper.

**Hoogste onderzoeksprioriteit:** `motor/src/aead.rs` bevat een eigen XChaCha20-Poly1305-implementatie. Dat is geen aangetoonde kwetsbaarheid, maar vraagt expliciete onafhankelijke beoordeling en een migratie naar een passende onderhouden implementatie. Geen automatische ciphertext-herschrijving: eerst fixtures van bestaande versies, nonce-/AAD-contracten, sleutelbeheer, foutafhandeling en back-upherstel bewijzen. Vervolgens versievaste dual-read/single-write-migratie, voortgang/reconciliatie en een herstelroute die reeds vastgelegde gegevens niet onleesbaar maakt.

De broninventaris (§15) is de eerste stap naar een beheerde CBOM. De tweede staat er sinds 22 december 2026: `CRYPTOGRAFIE.json` legt per soort gebruik algoritme, plaats, doel, dreiging, fase en migratie-eis vast. Het oordeel wordt met de hand bijgehouden in `scripts/lib/cryptografie-indeling.js`, en regel 79 van `scripts/check.js` houdt een nieuw kwantumkwetsbaar of verouderd gebruik tegen dat daar niet in staat (WEERBAARHEID.md par. 6). Nog vast te leggen: domeineigenaar, sleutelreferentie (nooit de sleutel), formaatversie en gegevenslevensduur. Dependencies, OS, TLS-negotiatie, certificaten en externe providers apart onderzoeken.

Het bestaande CycloneDX-SBOM (1.5) via `scripts/imageherkomst.js --sbom` blijft bestaan en verandert niet. `npm run cryptografie:cyclonedx` geeft dezelfde vondsten als los CycloneDX 1.6-document, dat zelf zegt onvolledig te zijn; bronkandidaten zijn niet automatisch een standaardconforme CBOM.

NIST heeft ML-KEM (FIPS 203), ML-DSA (FIPS 204) en SLH-DSA (FIPS 205) gestandaardiseerd. ML-KEM kapselt sleutelmateriaal in en vervangt geen bulk-data-encryptie. IR 8547 is definitief gepubliceerd op 27 oktober 2026 en richt zich op uitfasering van kwantumkwetsbare publieke-sleutelstandaarden richting 2035, met eerdere stappen voor risico’s en toepassingen. Dit is geen automatische wettelijke RTG-deadline en geen reden om AES of alle hashes blind te vervangen. Cryptografische flexibiliteit staat afzonderlijk beschreven in CSWP 39.

Bronnen: [NIST FIPS-publicatie](https://csrc.nist.gov/News/2024/postquantum-cryptography-fips-approved/), [NIST overgangsrichtlijn](https://www.nist.gov/publications/transition-post-quantum-cryptography-standards), [CSWP 39 crypto-agility](https://csrc.nist.gov/pubs/cswp/39/upd1/considerations-for-achieving-crypto-agility/final). Bronnen gecontroleerd tijdens dit onderzoek; implementatieondersteuning opnieuw controleren bij de pilot.

PQC-pilot: één benoemd protocol via onderhouden libraries/provider, compatibiliteitsmatrix, handshake-/payloadkosten, gecontroleerde fallback die beleid niet omzeilt en bewijs van werkelijk gebruikte algoritmen. Releasehandtekeningen en historische kluisdata hebben elk een eigen migratiecontract. Geen eigen PQC-algoritmen. HSM/KMS, envelope encryption en sleutelrotatie worden per sleutelklasse gekozen; sleutelverlies, herstel en offline beschikbaarheid horen bij de beslissing.

### 13.2 Zakelijke simulatie en gecontroleerde intelligentie

Magnaat blijft de geïsoleerde leer-/spelomgeving, geen productiedatabase. Een zakelijke Digital Twin krijgt alleen een bevoegde, geminimaliseerde snapshot via bestaande domeineigenaren. Snapshotdatum, herkomst, aannames, modelversie, ontbrekende waarden en onzekerheidsbanden reizen mee met ieder scenario. Overname van een voorstel gebeurt als nieuwe bevoegde bedrijfsactie met menselijke bevestiging; nooit als simulatie-writeback. De 18+-progressiegrens van het spel verandert niet.

Begin met een deterministische capaciteit-/liquiditeitsscenariovergelijking voor de hospitalitypilot. Pas voorspellende modellen toe nadat historische data, kalibratie en een eenvoudige baseline beschikbaar zijn. Rahul kan verschillen verklaren, maar mag onzekerheid niet wegschrijven. Geen verborgen werknemerbeoordeling, persoonsranglijst of automatische HR-sanctie uit voorspellingen.

Zelfherstel begint met observeerbare, omkeerbare runbooks. Een restart, schaalactie, configrollback en datarestore zijn verschillende bevoegdheden. Een datarestore vereist RPO/RTO en financiële reconciliatie; een rollback mag geen bevestigde betaling doen verdwijnen. Iedere runbookactie heeft limieten, cooldown, abortcriterium en audit. Telemetrie wordt geminimaliseerd en bevat geen kluisinhoud, sessiesleutels of vrije chatinhoud als standaardlog.

## 14. Gecombineerde bouwvolgorde en beslispoorten

NX-nummers zijn werkpakketverwijzingen in dit plan, geen nieuwe statusdatabase. Feitelijke scope en bewijs blijven aan de bestaande inventaris en APPWERKT gekoppeld. De zestien domeinen worden per complete verticale keten uitgebreid, niet als zestien losstaande grote bouwprojecten.

| Werkpakket | Prioriteit / afhankelijkheid | Concrete oplevering | Exit-bewijs |
|---|---|---|---|
| NX-01 Inventaris en risico’s | P0; samen met UB-01 | Bronvaste capability-/crypto-/dependency-inventaris, actuele eigenaar en trustboundary-model | Onbekende en uitgesloten delen zichtbaar; iedere kritieke bevinding heeft eigenaar en vervolg |
| NX-02 Toegang en privacy | P0; vóór UB-03–06 | Negatieve ketenproeven voor tenant, rol, doel, context, export en AI-tools | Tenant A/B, ID-wissel, rolintrekking, cache, late response en twee apparaten; geen verborgen persoonlijke context |
| NX-03 Transactie en herstel | P0; vóór financiële productvrijgave | Crash-/retry-/webhookproeven, restore en sleutelmigratiecontract | Geen dubbel effect; herstel uit echte backup, historische decryptie en providerreconciliatie |
| NX-04 Snelheid en middelen | P0; doorlopend | Lokale compositiemeting plus volledige API/browserbaseline en resourcebudget | Meetcontract per taak; CPU, piekgeheugen, netwerk, fouten en retries naast latentie |
| NX-05 Supply chain en crypto-agility | P0 beoordeling, P1 migratie | Bestaande SBOM/releasetrust uitbreiden met beoordeelde cryptocontracten; native crypto-migratie | Ondertekende herkomst, dependencycontrole, oude-formatfixtures, rotatie en downgradeproef |
| NX-06 Adaptive Enterprise | P1; UB-02 en NX-02 | UB-03–07: samengesteld bedrijf, persoonlijke werkdag, Studio-regel, communicatie en klantorder | Echte rollen en providers; scope, foutpad en herstel aantoonbaar |
| NX-07 Transport/PQC-pilot | P1; NX-01/05 | Eén hybride protocolpilot achter expliciete compatibiliteitsgrens | Gemeten handshake, sleutelbeleid, runtimeondersteuning en onafhankelijk beoordeelde downgradegrens |
| NX-08 Voorspelling en Twin | P2; correcte domeindata en NX-02/03 | Eerste zakelijke scenarioadapter en verklaarde voorspelling | Isolatie, kalibratie/backtest, onzekerheid en geen productie-writeback |
| NX-09 Gecontroleerd zelfherstel | P2; NX-03/04 | Eerste beperkte runbooks met circuit-/canary-/rollbackkoppeling | Storingsinjectie in veilige omgeving; begrensde herhaling, audit en menselijke overname |
| NX-10 Benchmark en privacyverdieping | Doorlopend; gerichte pilots P2 | Vergelijkbare taken, onafhankelijke reviews; alleen zinvolle ZKP/DP/confidential-compute-proeven | Zelfde taak/data/apparaat/netwerk, gescheiden cold/warm; geen brede superioriteitsclaim uit één benchmark |

**Eerste leverbare increment:** NX-01/04 instrumentatie, NX-02/03 negatieve bewijsketens en UB-02 actieve bedrijfscontext. Daarna UB-03/04 voor het samengestelde hospitalitybedrijf en reisagent, vervolgens een volledige order-/serviceketen. Onvolledige geld-, communicatie- of herstelroutes gaan vóór nieuwe showcasefuncties. Een echte ontbrekende bedrijfsfunctie wordt gebouwd bij haar bestaande domeineigenaar; een bestaand scherm krijgt niet automatisch het label ‘af’.

Per pakket wordt vóór de volgende implementatie de relevante actuele code onderzocht, een begrensde wijziging geselecteerd en acceptatie uitgevoerd. P0-werk is niet volledig afgerond door de inventaris hieronder. Een onafhankelijk pentest, operationele providerinrichting en landgebonden juridische/fiscale toets blijven externe vrijgavevoorwaarden waar toepasselijk.

De jaarindeling 2027 foundation/hardening, 2028 adaptive enterprise, 2029 predictive ecosystem en 2030+ verdere infrastructuur is een richting, geen capaciteitsbelofte. Kritieke beveiligingsbevindingen wachten niet op een jaartal. Na de eerste complete pilots volgen een onderbouwde capaciteitsschatting, afhankelijkheden, budget en eigenaar per increment. Functionele Odoo-pariteit blijft use-case-, versie-, editie- en landspecifiek.

## 15. Eerste lokale uitvoering: gebouwd en begrensd bewezen

Op deze gewijzigde checkout zijn de volgende eerste verbeteringen uitgevoerd; geen runtimecryptografie vervangen en niets gedeployd:

1. `scripts/lib/crypto-inventaris.js` en `node scripts/imageherkomst.js --crypto-inventaris`: read-only inventaris van JS/Rust-bronkandidaten, hashes en regelnummers. Geen bronfragmenten, sleutels of secrets in uitvoer; runtime-data uitgesloten; symlinks buiten de bronwortel geweigerd. Onleesbare, ontbrekende of onparseerbare bron maakt de scan incompleet. Tooling, server en native bron worden apart geteld. Aanroepnamen zijn kandidaten zonder opgeloste binding; Rust-detectie is tekstueel, geen semantische audit.
2. `server/kern/personalos/engine.js`: wereldgroepering en -scores eenmaal per compositie berekenen, in plaats van dezelfde catalogus herhaald te filteren tijdens sorteren. Geen gedeelde cache of opgeslagen persoonsprofiel toegevoegd; autorisatie blijft bij de bestaande grenzen.
3. `scripts/personalos-benchmark.js`: runtime, enginehash, catalogusgrootte, succesvolle composities, CPU en heapdelta naast percentielen. Synthetische schaal kan expliciet worden meegegeven. Heapdelta is geen piekgeheugen of allocatievolume; deze procesmeting bewijst geen HTTP-, energie-, kosten- of productieschaaldoel.
4. Gerichte tests voor scanuitval, bronwijziging, secrets, symlinks, CLI-flagconflict en onderscheid tooling/runtime; compositietests voor volgorde, verborgen functies, onveranderde invoer, ingetrokken capability en contextwissel.

**Verificatie:** 58 gerichte tests geslaagd over `crypto-inventaris`, `personalos-resource`, `imageherkomst`, `imageherkomst-takken` en `release-trust`. Daarnaast 11 bestaande PersonalOS-/API-contracttests geslaagd. AST-scan van de vier gewijzigde runtime-/toolbestanden: nul fouten en nul waarschuwingen. Deze tests zijn geen volledige reposuite, pentest of Deep Green-certificering.

De broninventaris verwerkte 5.549 bestanden zonder lees-/parseproblemen; bronsethash `6012e3281519917713061a6872084a60fa5cb264aeeae552008624bd52fb3d4c`. Dit is de hash van de benoemde gescande bronset, niet van de gehele checkout of een release. `cryptografischeDekkingBewezen` blijft expliciet `false`. De API-tests gebruiken een tijdelijke lokale testomgeving; productiesleutels en productieconfiguratie zijn hiermee niet gevalideerd. Dit is de uitslag van die dag: de scan leest inmiddels meer soorten bron, en de aantallen van nu geeft `npm run cryptografie:rapport`.

**Lokale microbenchmark (Node 26.14.0, huidige 16 capabilities, 30.000 composities):** vóór de optimalisatie p95 0,0098 ms; na de wijziging p95 0,0081 ms. De nameting rapporteerde circa 8,70 CPU-µs per succesvolle compositie. Dit zijn afzonderlijke lokale runs, geen gecontroleerde brede benchmark; de maximale uitschieter was na de wijziging hoger. Geen claim over lagere geheugenconsumptie, gebruikerslatentie of concurrentievoorsprong. Een synthetische catalogus van 1.600 items gaf lokaal p95 0,5886 ms bij 1.000 composities; dat is geen bewijs voor 1.600 werkende productcapabilities.

**Open grenzen:** volledige CBOM, browser-/dependency-/providerinventaris, tenant- en herstelreleaseproeven, maintained-native-crypto-migratie, echte PQC, volledige businessketens, productiebelasting, onafhankelijke audit, Business Digital Twin en autonoom herstel zijn hiermee niet af. De scan en compositieverbetering leggen een meetbare eerste basis; de overige pakketten blijven expliciet werk.

## 16. Permanente mechanismen, geen vijf nieuwe systemen

| Mechanisme | Bestaande eigenaar / aansluiting | Eerstvolgende concrete bewijsgrens |
|---|---|---|
| Architecture Immune System | `scripts/check.js`, AST, impactbereik, bestaande test-/releaseketen | Een gereproduceerd defect krijgt een blijvende negatieve test; geen tweede algemene architectuurpoort |
| Cryptographic Lifecycle | `CRYPTOGRAFIE.json` met regel 79 van `scripts/check.js`, accounts/gebonden, sleutelonderhoud en releasetrust | Werkelijk gebruik beoordelen; migratie en historische decryptie per formaat bewijzen, niet een algoritmenaam automatisch afkeuren |
| Execution Intelligence | Bestaande domeinregels, uitvoering en menselijke goedkeuringspoorten | Deterministische financiële controle; AI verleent geen toestemming en beslist niet of geld echt is geboekt |
| Continuous Verification | Sentinel, SLO en bestaande bewijslus | Productieafwijking naar reproduceerbare fout en geteste reparatie; geen brede operationele dekking afleiden uit lokale tests |
| Digital Twin Infrastructure | Magnaat/Hospitality en bestaande testopstellingen | Scenario-/lastsimulatie gescheiden van echte ondernemingen; modelkalibratie en productie-isolatie blijven eigen vereisten |

De eerste mijlpaal blijft een complete reisbedrijfketen, niet een groter testtotaal. Deze mechanismen zijn daarbij kwaliteitsvoorwaarden. Een volledige handelsketen vraagt nog de open settlement-, gedeeltelijke-refund-, provider- en operationele acceptatiegrenzen uit `TRAVELOS-UITVOERING.md`.

### Eerste uitvoering van NX-03: betaalbevestiging zonder schijnsucces

Op 8 december is de betaalbewijsgrens in de bestaande klassieke én federatieve reiskern aangescherpt. De klassieke route kon een antwoord zonder expliciete `ok: true` of met een niet-tekstuele/lege boekingsreferentie verwerken. De federatieve route accepteerde truthy succeswaarden en een tegenstrijdige fout naast een bon. De klassieke route kon zo'n tegenstrijdige fout als zekere weigering behandelen en de herstelclaim verwijderen.

Beide routes weigeren nu onduidelijke of tegenstrijdige bevestiging; de oorspronkelijke inning blijft herstelbaar. Een geldige bestaande ontvangst wordt via dezelfde economische identiteit gelezen, zonder opnieuw innen. De bestaande actuele bevoegdheids- en vrijgavepoorten voor nieuw geld blijven ongewijzigd. Geen nieuwe tabel, API, betaalengine of AI-route toegevoegd.

Vijf nieuwe testgevallen zijn eerst rood op de oude code gezien en na reparatie groen. De bredere gerichte ronde omvat 80 geslaagde tests, nul fouten en nul skips: betaalintegriteit, keten, financieel herstel en bevoegdheden, echte routes, nazorg, vrijgave en legacy-isolatie. Daarin draaien ook twee echte SQLite-serverprocessen met gelijktijdige betaling en herstart. De malformed-response-proeven gebruiken expliciet gesimuleerde Pay-antwoorden; zij bewijzen geen echte providerstoring. AST-controle van de twee gewijzigde kernen is groen.

Dit is een begrensde financiële correctheidsverbetering, geen volledige financiële crashkwalificatie, production monitoring, complete businessomgeving of Deep Green. Resultaten en open grenzen zijn ook vastgelegd in het bestaande afbouwprogramma; geen productstatus verhoogd en niets gepubliceerd.

## 17. Tweede bouwincrement: verklaarbaar bedrijfsprofiel en betrouwbare metingen

Op 8 december is verder gebouwd binnen de bestaande eigenaren, zonder nieuwe autorisatie-engine of statusregister:

- **UB-03 / NX-06 — Business DNA-projectie:** `server/kern/werkvormen.js` verklaart nu per activiteit welke bestaande genre-, bedrijfs- of configuratiebron die activiteit activeert. Hotel, restaurant en vervoer kunnen uit dezelfde zaak samenkomen. De projectie heeft een schema- en inhoudsversie, gebonden aan organisatie en zaak. De bestaande beveiligde werkvormenroute levert haar mee met `private, no-store`; ingevoerde organisatie- of zaakvelden vervangen de sessiezaak niet. Het overzicht leidt de activiteiten eenmaal af. Geen klant-, gast- of personeelsdossiers worden gekopieerd. De projectie is expliciet geen bevoegdheidsclaim of bewijs van operationele beschikbaarheid.
- **NX-04 — betekenisvolle prestatiemeting:** de bestaande PersonalOS HTTP-benchmark accepteert alleen een bruikbare private compositie met functies, dezelfde persoon/context/versie en een `no-store`-antwoord. Een snelle lege, publieke of foutieve respons maakt de meting ongeldig. Percentielen gebruiken nearest rank; runtime en geslaagde acties worden vermeld. Een lokale proef met 20 acties onder Node 26.14.0 gaf p95 1,51 ms en circa 82,4 ms van registratie tot eerste bruikbare compositie. Dit is loopback, geen productie-, browser-, internet-, belasting- of concurrentiemeting.
- **NX-01 / NX-05 — browsercrypto in de bestaande inventaris:** `public/` wordt nu apart geïnventariseerd, inclusief Web Crypto-kandidaten zonder verzonnen sleutellengtes. De bestaande bundeldefinitie bepaalt welke delen samen horen. Delen behouden hun hash, maar worden via de bytegelijke canonieke bundel ontleed. Ontbrekende of afwijkende bundels houden de inventaris incompleet. De scan leest 6.962 bestanden, waaronder 1.412 browserbestanden en 532 canonieke bundeldelen, zonder lees-/parseproblemen. Dit is geen volledige CBOM, sleutelbeheercontrole of cryptografische veiligheidskeuring; inline HTML, runtime, dependencies en binding-/gegevensstroomanalyse blijven uitgesloten. *Sinds 22 december:* scripts in HTML, shell, Dockerfile, compose, workflows en cloudsjablonen worden ook gelezen, en een algoritme telt alleen nog als het een waarde of een aanroep is en geen woord in commentaar (§13.1).

De gerichte ronde omvat 86 geslaagde tests zonder skips. Daarbij horen echte lokale HTTP-/auth-/opslagroutes en negatieve proeven voor contextverwisseling, mutatie van gedeelde regels, onbruikbare benchmarkresponsen en ontbrekende/afwijkende bundels. De organisatiebinding is ook bewust verwijderd als defectinjectie: de negatieve profieltest werd rood; na herstel groen. Geen volledige reposuite of onafhankelijke audit uitgevoerd.

**Niet af:** dit bedrijfsprofiel is nog geen complete multi-bedrijf-onboarding of zakelijke PersonalOS-omgeving. De volledige handels- en herstelketens, sectoracceptatie, Studio, gecontroleerde productie-runbooks, onderhouden native crypto-migratie, PQC-protocolpilot, voorspellingen en gevalideerde zakelijke Magnaat-adapters blijven werk. De volgende verticale uitbreiding koppelt de bestaande bedrijfscontext aan één complete hospitality-/reisbedrijfwerkdag, met actuele rechten bij iedere handeling. Deze increment verandert geen APPWERKT-status en is niet gepubliceerd.

## 18. Bedrijfsinrichting vergelijken in het bestaande beheerscherm

De manager kan in **Beheer → Uw bedrijfsinrichting** de huidige activiteiten
ophalen en handmatige aanvullingen vergelijken. Het scherm leest de keuzelijst
uit dezelfde werkvormenbron, zonder eigen sectorcatalogus of lokale opslag.
De nieuwe route `POST /api/supplier/werkvormen/voorstel` gebruikt de bestaande
supplierAuth en managerrol. De zaak komt uitsluitend uit de actuele sessie.

De voorstelkern rekent via `profielVan` met een tijdelijke projectie; zij schrijft
niets. Zij geeft toegevoegde, verwijderde en anders onderbouwde activiteiten en
capabilities terug. Een afgeleide activiteit verdwijnt niet door haar handmatige
aanvulling te verwijderen. De profielversie is verplicht; een andere zaak of
verouderde stand geeft 409. Onbekende velden, werkvormen en dubbele keuzes worden
geweigerd. De gedeelde API-client voegt `lang` toe; de route scheidt die taalhint
van bedrijfsinvoer voordat de gesloten kern wordt aangeroepen.

Het scherm noemt expliciet dat niets geactiveerd is en dat vergunningen,
persoonseisen, abonnement, rollen, operationele inrichting en open verplichtingen
niet door deze vergelijking worden gevalideerd. Er is bewust geen knop die een
preview als toestemming gebruikt. Een nieuwe keuze wist het vorige resultaat;
antwoorden worden alleen verwerkt voor dezelfde sessie, hetzelfde nog gekoppelde
scherm en de actuele aanvraag. Geen gewijzigde rol of resource wordt opgeslagen.

**Lokaal bewijs:** 42 gerichte kern-/HTTP-/leverancierpoorttests en één echte
Chromium-schermproef. De schermproef navigeert vanaf het bestaande WorkOS-
springboard naar Beheer, vergelijkt vervoer, controleert de uitleg en leest
opnieuw de ongewijzigde bedrijfsstand. De versiepoort en managerpoort zijn ieder
afzonderlijk bewust uitgeschakeld; precies de betreffende negatieve proef werd
rood, waarna beide controles zijn hersteld. AST: vier bestanden zonder fouten
of waarschuwingen; ontwerpsysteemcontrole zonder schendingen. Geen CSS-laag
toegevoegd; alleen de bestaande leveranciersbundel uit haar delen herbouwd.

**Open:** gecontroleerde activatie bij de domeineigenaren, multi-vestiging,
zakelijke PersonalOS-context en de volledige operationele hospitalityketen.
Deze vergelijking bewijst geen beëindiging van lopende verplichtingen,
vergunningscontrole, provideracceptatie of productievrijgave. De late-antwoorden-
grens is geïmplementeerd maar nog niet met een netwerkvertragingsproef in de
browser gekwalificeerd. Geen APPWERKT-status verhoogd en niets gepubliceerd.

## 19. Vervolg — gecontroleerde regelsimulatie en ongeldige drempels

De bestaande eigenaar `server/bedrijf/regels.js` blijft eigenaar van beleid en
de centrale regelselector. Ongeldige, negatieve, lege of coercerende bedragen
worden nu geweigerd in plaats van stilzwijgend nul te worden. De bestaande
geldomzetter bepaalt de centen en rekengrens. Een geweigerde wijziging laat de
regel en haar historie ongemoeid. Historie bewaart nu ook land en afdeling.

`POST /api/bedrijf/regels/simulatie` rekent maximaal twintig contract- of
uitgavebedragen door via diezelfde selector en de bestaande basiseisen. Hij
gebruikt de bestaande werkruimtepoort, schrijft geen objecten of goedkeuringen,
vermeldt ontbrekende scopegegevens en antwoordt zonder caching. De semantische
regelversie is gebonden aan werkruimte, organisatie waar aanwezig en valuta.
Een meegegeven verouderde versie wordt geweigerd; zonder versie wordt de actuele
stand gelezen. Het is geen nieuwe autorisatiebron.

De bestaande schrijf- en verwijderroutes controleren eveneens een meegegeven
`regelsVersie` vóór elke wijziging. Een verouderde vergelijking krijgt 409 en
verandert geen regel of historie. De versie vergelijkt de semantische stand,
niet het aantal mutaties. Voor compatibiliteit mogen bestaande callers haar nog
weglaten; daarom is dit geen claim dat alle bestaande clients al tegen verloren
updates beschermd zijn. De toekomstige Studio-editor moet de versie verplicht
meesturen en bij conflict opnieuw laten beoordelen, nooit automatisch retryen.

De simulatie beoordeelt nadrukkelijk geen handtekeningen, bestaande goedkeuringen,
bestuursmandaten, tekengrenzen, actuele uitvoeringsbevoegdheid, wisselkoersen of
btw-grondslag. Zij simuleert reeds geregistreerde regels, **nog geen ongepubliceerd
workflowontwerp**. Studio-publicatie, visuele regelbediening en rollback blijven
open; deze API is niet de voltooiing van RTG Studio.

Gerichte HTTP-proeven vergelijken €500/€500,01 en €5.000/€5.000,01, weigeren
verkeerde werkruimte en onvoldoende rechten, controleren ongewijzigde opslag en
vergelijken scope-uitkomsten met echte aangemaakte contracten en hun keuring.
Een uitgave zonder toepasselijke regel houdt haar verplichte basisgoedkeuring.
De oude onveilige omzetting is tijdelijk teruggezet: de negatieve invoerproef
faalde aantoonbaar; de veilige implementatie is hersteld.

Aanvullend op paragraaf 18 is de late-antwoorden-grens nu daadwerkelijk in
Chromium beproefd: een echt serverantwoord wordt vastgehouden terwijl de manager
de keuze wijzigt, daarna vrijgegeven, en mag de nieuwe keuze niet overschrijven.
Een volgende vergelijking werkt normaal en de serverstand blijft ongewijzigd.
Dit kwalificeert die specifieke invoerrace, niet alle sessie- en navigatieraces.
Geen volledige APPWERKT-kwalificatie, externe audit of publicatie uitgevoerd.

De laatste gerichte regressieronde omvat 28 geslaagde tests in vijf bestanden
(regelinvoer, werkregels, bedrijfsuitgaven, gemengde uitgaven en samentekenen),
zonder fouten of skips. De afzonderlijke Chromium-proef met vertraagd antwoord
slaagt eveneens. Drie gewijzigde serverbestanden halen de AST-controle zonder
fouten of waarschuwingen; `git diff --check` meldt geen witruimtefouten.

## 20. Vervolg — bedrijfsregelontwerp vóór opslaan

De beperking uit §19 dat alleen opgeslagen regels gesimuleerd konden worden is
voor één nieuwe of gewijzigde contract-/uitgaveregel opgeheven. De bestaande
simulatieroute accepteert een gesloten `voorstel` met regelvelden en vereist
daarbij een actuele `regelsVersie`. Zij vergelijkt `huidigeProeven` met `proeven`
in een tijdelijke werkruimteprojectie. Er wordt geen regel, historie, contract
of goedkeuring aangemaakt. Een tijdelijke voorstel-id is geen opgeslagen id.

De invoercontrole is uit de bestaande schrijfroute gehaald naar
`server/bedrijf/regel-invoer.js`, zodat opslaan en ontwerpen dezelfde toegestane
soorten, rechten, voorwaarden en geldgrens gebruiken. Dit is geen DSL of tweede
beleidseigenaar. Geërfde objectnamen zijn geen geldige regelsoorten; gevaarlijke
regelidentificaties worden bij zowel ontwerpen als opslaan geweigerd. Bestaande
regels kunnen in een voorstel niet van soort veranderen. Onbekende ids en
uitvoeringsvelden zoals `activeer` worden niet stilzwijgend geaccepteerd.

Een echte HTTP-keten vergelijkt de grens van €500, controleert ongewijzigde
opslag, slaat vervolgens bewust via de bestaande regelroute op en vergelijkt de
keuring van echte contracten met het eerdere voorstel. Ook verouderde versies,
lege eisen, verkeerde soorten, wijziging van bestaande regels en ontbrekende
versies worden getest. Een bevroren bron bewijst dat de projectie ook geen
geneste regelobjecten verandert. Bij defectinjectie met gedeelde regelopslag
falen de twee isolatieproeven; de kopie is daarna hersteld.

Laatste gerichte regressieronde: 33 tests in zes bestanden, allemaal geslaagd,
geen skips. Vier gewijzigde serverbestanden halen de AST-controle zonder fouten
of waarschuwingen. Geen volledige CI- of APPWERKT-kwalificatie uitgevoerd.

**Open:** visuele Studio-bediening, menselijke publicatiebevestiging gekoppeld
aan de daadwerkelijk beoordeelde inhoud, verplichte versiecontrole bij alle
clients, samengestelde workflowontwerpen, rollback, procesuitvoeringshistorie en
de overige UB/NX-pakketten. De gewone beheerroute blijft bevoegd om rechtstreeks
een regel op te slaan; deze increment beweert niet dat elk bestaand beheerpad
verplicht eerst een simulatie doorloopt. Geen productstatus verhoogd of release
uitgevoerd.

## 21. Vervolg — inhoudgebonden publicatie via bestaande commandoplannen

Bedrijfsregelvoorstellen kunnen nu via de bestaande routes
`/api/bedrijf/handeling/plan` en `/api/bedrijf/handeling/doe` worden voorbereid
en uitgevoerd. Geen tweede bevestigingsregister: hetzelfde handelplan, dezelfde
eenmalige code, houdbaarheid en actiebon worden gebruikt. `regel.zet` is een
expliciete handeling met het recht `werkruimte`; er is geen generieke uitvoering
van modelcode. De planroute accepteert uitsluitend de bekende regelvelden,
vereist een actuele regelversie en persoonlijk werkruimtebeheer. Het gedeelde
lokale beheertoken mag deze publicatie niet voorbereiden.

Het plan bewaart de gecontroleerde inhoud; het antwoord toont samenvatting en
volledige regeldetails. Bij uitvoering worden alleen die opgeslagen velden
gebruikt, nooit nieuw meegestuurde drempels, eisen of actornamen. Rechten en
regelversie worden opnieuw gecontroleerd. De bestaande regeldomeineigenaar
schrijft de regel en haar historie; de commandoketen voegt actiebon en journaal
toe en bewaart de uitkomst. Een gewijzigd beleid maakt het plan ongeldig en
levert een mislukte actiebon, geen stilzwijgende nieuwe beoordeling.

Daarbij is een bestaande uitzondering gesloten: het gedeelde beheertoken kon
een persoonlijk plan van een ander uitvoeren. De negatieve HTTP-proef toonde
eerst 200 waar 403 nodig was, en slaagt na verwijdering van die uitzondering.
Een ander lid en beheer mogen het persoonlijke plan nu niet overnemen.

Gerichte ketenproeven dekken ongewijzigde regels na voorbereiden, inhoudsinjectie
bij uitvoeren, correcte actor, eenmaligheid, gewijzigde regelstand en ingetrokken
beheerrecht. De regressieronde met handelingen, regels, invoer, voorstellen,
uitgaven en samentekenen telt 43 geslaagde tests zonder skips. Vijf gewijzigde
serverbestanden halen de AST-controle zonder fouten of waarschuwingen.

**Open grenzen:** de bevestigingscode bewijst bezit van een geheim binnen een
persoonlijke sessie, niet onafhankelijk dat fysiek een mens heeft geklikt.
Visuele Studio-bediening, geschikte step-up/authenticator-bevestiging en een
volledige crash-/herstartproef voor regel plus actiebon blijven open. De gewone
bevoegde beheerroute blijft bestaan; niet iedere regelwijziging is daarmee al
verplicht aan deze voorstelketen gekoppeld. Geen nieuwe productstatus, volledige
platformkwalificatie of publicatie uitgevoerd.

## 22. Vervolg — commandoplan en regelpublicatie bij opslaguitval

De harde herstartproef vond twee concrete gebreken. In JSON-modus kon een
bevestigd plan verdwijnen doordat de gewone save nog niet had geschreven.
Na aansluiting op `kern.bijeen` met duurzame commit wees foutinjectie vervolgens
uit dat een geweigerde opslag de regel nog wel in RAM liet staan. Alleen een
foutstatus teruggeven was dus onvoldoende.

De bestaande plan- en uitvoerroutes gebruiken nu een commandospecifieke
antwoordbuffer rond dezelfde opslagbundel. Poort, plan, uitvoering en actiebon
worden binnen die bundel berekend; HTTP-bevestiging volgt pas na de commit.
Response-events en headers blijven bij de echte HTTP-response, zodat onder
andere tenantmetingen niet worden omzeild. Bij mislukking worden de eigen
gewijzigde werkruimtevelden hersteld; een veld dat ondertussen anders is
gewijzigd wordt niet overschreven. Ook een fout in de schrijver herstelt haar
mutaties vóór de commit-finally. De duurzaamheidsaanroeper staat met de reden
op de bestaande controlelijst in `scripts/check.js` regel 47.

De nieuwe echte serverproef gebruikt afzonderlijke JSON- en SQLite-datamappen
en een sterk vertraagde gewone save. Zij doodt de server met SIGKILL na het
bevestigde plan en opnieuw na uitvoering. Tussendoor worden `schrijf-verloren`
en `schrijf-faalt` geïnjecteerd: geen succesantwoord, geen achtergebleven regel
in RAM, daarna dezelfde bevestiging opnieuw aanbieden na herstart. Uiteindelijk
moeten precies één regel en één passende geslaagde actiebon bestaan en moet een
herhaling 404 geven. De twee bedoelde opslaguitzonderingen zijn smal, routegebonden
als verwacht geregistreerd; alle overige serverfouten blijven de proef afkeuren.

De laatste ronde met commit-adapter, harde herstelproef, werkhandelingen en
werkregels slaagt: 32 tests, geen fouten of skips. De twee gewijzigde
serverbestanden halen de AST-controle zonder fouten of waarschuwingen.

**Reikwijdte:** procesherstarts en de genoemde opslagfoutpunten op lokale JSON
en SQLite. Geen bewijs voor PostgreSQL-multiwriterconcurrentie, elke mogelijke
crash tussen filesystem-syscalls, stroomverlies of failover. Conflicterende
gelijktijdige wijzigingen vragen verdere kwalificatie; het bewaren van een
andermans gewijzigd veld is geen bewijs dat iedere overlap automatisch herstelt.
Visuele Studio-bediening, step-up-bevestiging en de overige UB/NX-pakketten
blijven open. Geen volledige CI, APPWERKT-statusverhoging of publicatie.

## 23. Vervolg — regelbediening in de bestaande werkapp

De organisatiestand in `/apps/werk.html` biedt nu een editor voor contract- en
uitgaveregels. De gebruiker leest de huidige stand, kiest proefbedragen,
vergelijkt de bestaande en voorgestelde eisen, bereidt een persoonlijk plan
voor en bevestigt daarna afzonderlijk. Dit gebruikt de bestaande simulatie,
commandoketen en regeldomeineigenaar; geen tweede regelopslag of aparte app.
De valuta komt uit de werkruimte. Gewijzigde formulierinvoer verwerpt de
eerdere vergelijking en bevestiging. Verlate antwoorden worden gecontroleerd
op sessie en aanvraagvolgorde; onzeker opslaan wordt niet automatisch herhaald.

De echte Chromium-proef logt persoonlijk in, opent instellingen via Edge,
vergelijkt zonder opslag, wijzigt invoer, bereidt voor en slaat precies één
regel op. Daarna wijzigt een andere beheerder het beleid terwijl het tweede
plan zichtbaar is: de oude bevestiging krijgt 409 en overschrijft niets.
Samen met de bestaande HTTP-regelproeven slagen 20 tests zonder skips. Na de
formuliercorrectie slaagt de browserproef opnieuw. De screenshot is bekeken;
labels en invoer staan nu onder elkaar met de bestaande componentklassen.

**Open grenzen:** dit is beperkte visuele regelbediening, niet een complete
Studio. Goedkeuringsrechten gebruiken nog technische namen. Mobiele en
screenreaderkwalificatie, de verlate-antwoordenproef bij sessiewisseling,
step-up-bevestiging en alle overige uitvoeringspakketten blijven open. De
bestaande vaste header kan bij een lange element-screenshot over inhoud vallen;
dit is geen volledige visuele kwalificatie. Geen volledige CI of publicatie.

## 24. Vervolg — sessiewisseling tijdens regelbeheer

Nieuwe gerichte proeven toonden vier falende races in de bestaande WorkOS-kern:
een laat 403-antwoord logde een nieuwe sessie uit (ook na uitloggen en opnieuw
inloggen met dezelfde credentials); een late accountbootstrap overschreef een
nieuw gekozen werkruimte of nam gegevens over van het vorige RTG-account.

De bestaande sessie-eigenaar telt nu iedere bewaar-/wisovergang. Een 403 mag
alleen de sessie uitloggen die het verzoek heeft gestart. Accountbootstrap
controleert zowel deze generatie als het gebruikte RTG-accounttoken vóór zij
een werkruimte overneemt. Consumenten kunnen zich op sessiewisselingen
abonneren en weer afmelden. De regel-editor wist direct alle oude invoer,
vergelijkingen en bevestigingen; late antwoorden moeten ook bij identieke
credentials bij dezelfde sessiegeneratie horen.

De Chromium-proef houdt een werkelijk simulatieantwoord tegen, logt uit en
opnieuw in met dezelfde credentials en geeft het antwoord daarna vrij: de
editor blijft leeg, er ontstaat geen bevestigingsknop en opnieuw laden werkt.
De gezamenlijke ronde met sessieraces, Spatial-handoff, navigatie en deze
browserproef slaagt met 11 tests zonder skips. De twee gewijzigde clientmodules
halen de AST-controle zonder fouten of waarschuwingen; diffcontrole is schoon.

**Grenzen:** dit kwalificeert de genoemde WorkOS-overgangen, niet alle
asynchrone schermen of accountwisselingen tussen browsertabs. Andere
API-consumenten ontvangen hun antwoord nog steeds en moeten eigen verlate
rendering controleren. Er is geen nieuwe autorisatiebron, geen gewijzigde
servertoegang en geen volledige privacy- of productkwalificatie. Overige
UB/NX-pakketten blijven open; geen release of publicatie uitgevoerd.

## 25. Vervolg — gecontroleerd historisch herstel van regels

De bestaande voorstelprojectie accepteert nu een herstelkeuze: regel, soort
en index in de eigen serverhistorie. Meegestuurde vervangende regelwaarden zijn
bij zo'n keuze verboden. De server leest en valideert de historische inhoud,
vergelijkt via dezelfde simulatie en bewaart de canonieke waarden in hetzelfde
persoonlijke commandoplan. De samenvatting noemt expliciet de historieversie.
Uitvoering blijft onder de actuele rechten- en versiecontrole en de bestaande
duurzame commandobundel vallen. Er is geen nieuwe herstelbackend.

De werkapp biedt deze keuze bij een bestaande contract- of uitgaveregel. Zij
toont de gekozen waarden als alleen-lezen en vraagt opnieuw vergelijking,
voorbereiding en bevestiging. Herstellen schrijft een nieuwe wijziging met
dezelfde regelidentiteit, terwijl de vorige toestand aan de historie wordt
toegevoegd. Oude historie zonder volledige land-/afdelingsinformatie wordt
geweigerd; ontbrekende scope is geen toestemming om de regel te verbreden.

De gerichte ronde telt 34 geslaagde tests zonder skips: normale handelingen,
regelhandhaving, projectie en echte browserbediening. De aanvullende HTTP-proef
toont een gewijzigd effect voor een proefcontract, geen mutatie bij preview of
voorbereiden, correcte drempel/rechten/scope na bevestiging, behoud van de
tussentoestand en weigering van een dubbele bevestiging. Een daadwerkelijk
getekend actief contract blijft onveranderd bij terugzetten. Vier gewijzigde
modules halen de AST-controle zonder fouten of waarschuwingen.

**Grenzen:** dit herstelt één bestaande contract-/uitgaveregel, niet verwijderde
regels, volledige workflows, financiële transacties of historische besluiten.
Legacy-historie zonder volledige scope vraagt een nieuw beoordeeld ontwerp.
Step-up, PostgreSQL-multiwriterkwalificatie, brede toegankelijkheidsproeven en
de overige UB/NX-pakketten blijven open. Geen volledige CI, APPWERKT-verhoging
of publicatie uitgevoerd.

## 26. Vervolg — samengesteld bedrijfsprofiel per vestiging

Concern composeert nu in zijn bestaande vestigingsbeeld de profielen van de
gekoppelde operating units. Iedere activiteit verwijst naar haar zaakcodes en
iedere zaak naar de bestaande werkvormenprojectie. De profielversie bindt
entiteit, vestiging, land, sluitingsstand en bronprofielen. Volgorde van de
koppelingen verandert de versie niet. Ontbrekende zaken zijn zichtbaar als
ontbrekende bronnen, niet als een stil geslaagde inrichting.

Het bestaande Concern-scherm toont de afgeleide activiteiten per vestiging
met expliciete vermelding dat dit geen extra rechten verleent. Geen kopie van
klanten, kamers, menu's, voertuigen, personeel of grootboek; geen nieuwe
activatieschakelaar. Verplaatsen van een restaurant naar een andere vestiging
verandert beide projecties, terwijl de bestaande restaurantadministratie blijft.

Bij de aansluiting bleek dat `vestigingUnit` nog een zaak kon koppelen na
sluiting. De bestaande domeineigenaar weigert dit nu met 409. Een mutatieproef
verwijdert precies die poort in geheugen en ziet dezelfde sluitingsassertie
falen. Sluiten behoudt de oude zaakverwijzingen en de zaken zelf.

De kern-/HTTP-ronde slaagt met 23 tests; de twee bestaande Chromium-schermproeven
slagen inclusief zichtbare activiteitlabels uit het serverantwoord. De vijf
profielproeven (met de nader toegevoegde mutatieproef) slagen afzonderlijk.
De HTTP-keten koppelt een zaak via een echte managerrelatie, vergelijkt met
dezelfde leveranciersbron, weigert een ander account en weigert herkoppelen
na sluiting. De twee servermodules halen de AST-controle zonder bevindingen.

**Grenzen:** het samengestelde hotel/restaurant/vervoer-profiel over twee
vestigingen is op kernniveau beproefd; de echte HTTP-/browserketen koppelt één
bestaande zaak. Dit is nog geen volledige hospitality-activatie, dagelijkse
rolwerktafel of gezamenlijke financiële kwalificatie. Vergunningen, persoonlijke
rechten en operationele geschiktheid blijven bij hun bestaande eigenaren.
Geen volledige CI, productstatusverhoging of publicatie.

## 27. Vervolg — bestaande activiteiten bedienen vanuit Concern

Het bestaande Concern-scherm kan nu per open vestiging een bestaande zaak
kiezen, bevestigen en koppelen, of een koppeling na bevestiging losmaken.
Annuleren schrijft niets. De keuzelijst komt uit de actuele actieve
managerrelaties van het ingelogde account, niet uit een browserlijst of een
nieuwe bevoegdhedenopslag. Reeds elders gekoppelde zaken worden niet aangeboden;
de keuzelijst onthult daarbij geen namen van andere vestigingen. De bestaande
domeineigenaar levert de vrije zaakmetadata. De nieuwe domeinfunctie is expliciet
aan de Concern-grens toegevoegd, zonder die grens uit te schakelen.

De UI stuurt de gelezen profielversie mee. De bestaande koppel-/losmaakroutes
weigeren een mismatch met 409 en rekenen bij koppelen het actuele beheerrecht
opnieuw. De versievoorwaarde blijft voor legacy-aanroepers optioneel; dit is
geen universele wijziging van het schrijfcontract. Bij een onzekere fout wordt
niet automatisch herhaald, maar kan de gebruiker de vestigingen opnieuw lezen.
Losmaken is nadrukkelijk geen stopzetting van de zaak, haar personeel of haar
lopende verplichtingen; de bediening vermeldt die grens.

Twaalf gerichte kern-, route- en browserproeven slagen. De browser annuleert een
losmaakvoorstel zonder effect, bevestigt losmaken, ziet de zaak weer beschikbaar,
bereidt koppelen zonder schrijven voor en bevestigt daarna de koppeling. Een
aanvullende ronde met de vier Concern-routetests en acht domeingrenstests slaagt:
de oorspronkelijke managersuitnodiging wordt echt ingetrokken, de keuze
verdwijnt en een eerder getoonde keuze krijgt bij uitvoering 403. De drie
gewijzigde JS-modules halen de AST-controle zonder bevindingen.

**Grenzen:** dit bedient bestaande zaken; een nieuw restaurant oprichten,
vergunningen controleren, operationele processen activeren en functies/roosters
aanpassen zijn nog afzonderlijke bestaande domeinketens. Geen atomair
multi-vestigingsverplaatsingsproces of algemene crashkwalificatie geleverd.
Geen volledige CI, APPWERKT-statusverhoging of publicatie.

## 28. Vervolg — ondernemingscontext op het Concern-scherm

Een nieuwe echte browserproef hield het antwoord van onderneming Alfa tegen,
koos daarna Bravo en gaf Alfa pas vrij nadat Bravo zichtbaar was. De proef
faalde: de keuzelijst stond op Bravo maar de titel en inhoud werden Alfa.
Het scherm bindt een laadronde nu aan een generatie, controleert die na iedere
gegevensronde en verwijdert oude bediening direct bij een nieuwe laadronde.
De ondernemingskiezer krijgt één handler; verversen stapelt geen extra
aanvragen meer op dezelfde keuze.

Concern controleert daarnaast vóór aanvragen en na antwoorden of het account
nog bij dit document hoort. Bij een waargenomen accountwissel worden titel,
keuzes en inhoud gewist en moet het scherm opnieuw worden geopend. Dit werkt
samen met de bestaande gedeelde schil die bij een account-storage-event herlaadt.

De uitgebreide proef gebruikt twee echte tabs met gedeelde opslag, verwijdert
het accounttoken terwijl een werkelijk serverantwoord is vastgehouden en laat
daarna dat oude antwoord vrij. De uitgelogde pagina krijgt geen zaakbediening
terug. De eerste versie van deze extra proef was ongeldig: haar init-script
plaatste bij iedere herlaad zelf het verwijderde token terug. De proef gebruikt
nu een eenmalige browseropslagfixture en bevestigt dat het token verwijderd
blijft. Geen productfout of bewijsclaim afgeleid uit die onjuiste testopzet.

De contextproef en de twee bestaande Concern-browserproeven slaagden samen:
3 tests, 0 mislukt en 0 overgeslagen, op de lokale Node 26-testserver.

**Grenzen:** dit kwalificeert de genoemde lees-/weergaveraces op het bestaande
Concern-scherm. Geen serverbrede sessie-intrekking, twee-apparatenkwalificatie,
algemene bescherming van alle asynchrone mutatieknoppen of volledige privacy-
kwalificatie. Overige UB/NX-pakketten blijven open; geen release of publicatie.

## 29. Vervolg — impactvoorstel voor bestaande vestigingsactiviteiten

De bestaande Concern-eigenaar vergelijkt nu het huidige vestigingsprofiel met
een voorstel om een bestaande zaak te koppelen of los te maken. Dezelfde
bedrijfsprofielsamensteller berekent activiteiten en mogelijke capabilities;
dezelfde koppelpoort controleert of de zaak beschikbaar is en de gebruiker
beheerder is. De vergelijking schrijft niets. Ook een herhaald koppelverzoek
controleert het beheerrecht opnieuw voordat het een geslaagde uitkomst geeft.

Het scherm toont toegevoegde/verwijderde activiteiten, aantallen mogelijke
functies en de niet beoordeelde gevolgen (personeel, verplichtingen,
vergunningen, rechten en operationele inrichting). Bevestigen stuurt zowel
de huidige profielversie als de voorgestelde profielversie mee. De route
berekent opnieuw: een gewijzigde bronzaak die nog niet gekoppeld is, kan zo
geen ongemerkt veranderd voorstel worden. Oude API-clients zonder voorstelversie
blijven compatibel; dit is geen verplichte voorstelpoort voor alle clients.
Een wijziging van keuze, account of scherm verwerpt een laat previewantwoord.

**Lokaal bewijs:** 8 kern-/vestigingsproeven plus 15 HTTP-, browser- en
domeingrensproeven geslaagd, geen mislukkingen of overslagen. Daaronder een
echte serverpreview zonder koppeling, verkeerde voorstelversie (409),
vreemde eigenaar (404), ingetrokken beheerrecht (403), bevestigen en annuleren
in Chromium. De kernproef wijzigt een ongekoppelde bronzaak en bewijst dat
de voorgestelde versie verandert terwijl de huidige vestigingsversie gelijk
blijft. AST-scan van de drie gewijzigde modules: geen bevindingen.

**Nog open:** dit is een impactprojectie, geen volledige operationele
activering, personeelsmigratie, vergunningentoets of duurzaam verhuisproces.
Geen crash-/multiwriterkwalificatie voor deze koppeling en geen volledige
CI, APPWERKT-statusverhoging of productiepublicatie.

## 30. Vervolg — WorkOS-startscherm bij contextwisselingen

De actuele PersonalOS-kern (`server/kern/personalos/index.js`) stelt nog een
privécompositie samen uit het account en de Authority-catalogus. Zakelijke
werkruimte- en zaaksessies worden via de bestaande accountbrug geopend en
hebben afzonderlijke actuele domeinpoorten. Een bedrijfsprofiel toevoegen aan
de privécompositie zou die scheiding niet oplossen. De zakelijke compositie
en de vier pilotrollen uit §4–5 blijven daarom open werk.

Bij onderzoek van deze aansluiting bleek het bestaande WorkOS-startscherm
late start- en directieantwoorden onvoorwaardelijk te verwerken. Twee nieuwe
proeven waren rood: Alfa overschreef Bravo na een sessiewisseling en een oude
verversing overschreef de nieuwste binnen dezelfde sessie. De bestaande
sessiegeneratie wordt nu ook hier gebruikt. Elke laadronde heeft een eigen
nummer; wisselen of opnieuw laden wist de dashboardvelden, en alleen de
actuele ronde mag inhoud of foutmeldingen publiceren. Netwerkafwijzingen
worden afgehandeld zonder oude bedrijfsgegevens te laten staan.

**Bewijs:** 11 gerichte sessie-/startschermproeven geslaagd plus 2 echte
Chromium-proeven (nieuwe twee-werkruimtenproef en bestaande regelbeheerketen).
De browser houdt een werkelijk Alfa-serverantwoord vast, opent Bravo en geeft
Alfa daarna vrij. Bravo blijft zichtbaar; uitloggen wist alle acht start- en
directievelden. AST-scan van `public/apps/werk/start.js`: geen bevindingen.

**Grens:** dit kwalificeert de genoemde dashboardvelden en laadketens, niet
alle WorkOS-modules, twee apparaten, merk-/praktijkpanelen, de volledige
aanmeldbediening of zakelijke PersonalOS. Geen nieuwe rechtenbron, geen
claim van volledige tenantisolatie, geen release of publicatie.

## 31. Vervolg — van WorkOS-briefing naar echte handelingen

De tien snelle acties waren niet bedienbaar: het startscherm toonde alleen
tekstlabels. De nieuwe dunne navigatieadapter leest de bestaande
`RTGWerkActies.HANDELINGEN`, opent het bestaande modulepaneel en zet de focus
op het bijbehorende veld. Kennis zoeken, contracten lezen en onboarding
gebruiken hun bestaande leesingang. Geen tweede formulier- of actieregister,
geen uitvoering op basis van een willekeurige URL en geen mutatie bij openen.

De serververwijzingen zijn inhoudelijk gecorrigeerd: de niet-bestaande
incidentroute wordt de bestaande issuehandeling; de niet-bestaande verloflijst
wordt niet als gerealiseerd behouden maar vervangen door eerlijk benoemde
onboardinginzage. Contracten verwijzen naar de echte contractenlijst en
apparaat uitgeven naar uitgeven, niet naar een nieuw apparaat vastleggen.
Een volledige verlofbeoordelingsketen is hiermee nadrukkelijk niet geleverd.

Een Chromium-proef opent alle tien ingangen, controleert paneel en
toetsenbordfocus, bewaakt dat navigatie geen schrijfactie doet en maakt daarna
via het bestaande taakformulier daadwerkelijk één taak. De serverlijst
bevestigt die taak. De bestaande twee-werkruimtenproef blijft onderdeel van
dezelfde keten.

De regressieronde vond bovendien dat §30 de zojuist door de accountbrug
bevestigde identiteit bij eerste opening weer leegmaakte. Een verversing
binnen dezelfde sessie bewaart nu alleen die identiteitskop; een
sessiewisseling wist nog steeds alle acht velden. De eigenaarproef die eerst
rood was slaagt opnieuw, zonder de contextproef te versoepelen.

**Bewijs:** 12 gerichte contract-/sessie-/startschermproeven en 4
Chromium-ketens geslaagd. De contractproef leest de echte serveracties en
formulieren, weigert onbekende/externe ingangen en controleert leesrechten
en een beperkte projectrol. AST-scan van de drie aangepaste JS-modules:
geen bevindingen, ook na de identiteitskopcorrectie.

**Open:** zakelijke PersonalOS, bedrijfsspecifieke taken en alle overige
productketens blijven afzonderlijk af te bouwen. Tien werkende ingangen zijn
geen bewijs van tien complete bedrijfsprocessen. Geen volledige CI,
APPWERKT-statusverhoging of productiepublicatie.

## 32. Vervolg — levensduur van WorkOS-modulepanelen

De bestaande modulelezer en uitgavenmodule gebruiken nu één kleine
paneelbinding: laadronde plus de reeds bestaande sessiegeneratie. Wisselen
van module verwijdert oude lijsten en formulieren; wisselen van sessie wist
ook de zoekterm. Alleen antwoorden die nog bij die binding horen mogen hun
lijst, toelichting of foutmelding invullen. Het is geen nieuwe rechten- of
gegevenslaag en er is geen gedeelde cache.

De bestaande formulierbediening controleert dezelfde binding vóór verzenden
en na het antwoord. Een verwijderde formulierknop kan geen actie meer
starten en een oude succesrespons kan het nieuwe paneel niet verversen.
Een reeds verzonden mutatie wordt niet als geannuleerd voorgesteld: haar
serververwerking behoudt de oorspronkelijke context en domeinregels.

**Bewijs:** 15 gerichte module-/actie-/sessie-/startschermproeven en 5 echte
Chromium-ketens geslaagd. De uitgebreide browserproef houdt een werkelijk
takenantwoord vast, opent contracten en geeft de taken daarna vrij: de
contractweergave blijft intact. Een ingevuld contractformulier verdwijnt
bij de wissel naar Bravo. De bestaande taak-, weigering-, accountbrug- en
regelbeheerketens slagen eveneens. AST-scan van de vier aangepaste
modulebestanden: geen bevindingen; `git diff --check` schoon.

**Grenzen:** deze uitvoering omvat de lijsten in `werk/modules.js`, de
uitgavenmodule en de generieke actieformulieren. Losse praktijk-, personeels-
en andere uitbreidingspanelen vragen hun eigen integrale contextproef. Dit
is geen voltooiing van zakelijke PersonalOS, geen volledige isolatieaudit
en geen productievrijgave.

## 33. Vervolg — bestaande Concern-profielen zichtbaar in WorkOS

WorkOS leest de bedrijfsstructuur nu via de al bestaande
`werkruimte.entiteitId`-koppeling. De nieuwe leesroute
`/api/bedrijf/bedrijfsprofiel` controleert onafhankelijk het actuele
RTG-account, het persoonlijke werkruimtelidmaatschap met beheerrecht en
het actuele eigendom van de gekoppelde Concern-entiteit. Een gedeelde
beheersleutel, een ander account met iemands lid-token en een andere beheerder
zijn geen vervanging voor die drie voorwaarden. De client kiest geen entiteit.

De route projecteert actieve vestigingen met de bestaande Concern-
bedrijfsprofielsamensteller. Zij schrijft niets, kopieert geen administratie,
verleent geen rechten en gebruikt `private, no-store`. De twee benodigde
Concern-lezers zijn expliciet in de domeingrens van `bedrijf` gedeclareerd;
de eerste integratieproef werd door die ontbrekende declaratie rood en de
grens is niet omzeild. In de bestaande WorkOS-instellingen kan de eigenaar
de activiteiten opvragen en door naar Concern. Sessiewisseling wist dit paneel.

**Bewijs:** 16 gerichte proeven geslaagd: 7 Concern-profielproeven, 8
domeingrensproeven en één volledige HTTP-/Chromium-keten. De keten maakt
echte accounts en werkruimtelidmaatschappen, koppelt een bestaande zaak aan
een vestiging en leest exact hetzelfde profiel terug in WorkOS. Getoetst:
geen account (401), verkeerde accountbinding (403), andere beheerder (404),
gedeelde sleutel (403), genegeerde client-entiteitskeuze, gesloten vestiging,
losgekoppelde entiteit en ingetrokken beheerrol (403). Het scherm toont de
echte activiteitlabels en wist ze bij uitloggen. AST-scan: geen bevindingen.

**Grens:** deze eerste zakelijke leesnaad is eigenaargebonden. Ze verleent
medewerkers nog geen vestigingsscope en personaliseert hun werktafel nog niet.
De rolgebonden hotel-/restaurant-/transferwerkdag en zakelijke PersonalOS
blijven open. Geen volledige CI, productkwalificatie of publicatie.

## 34. Vervolg — vestigingsgebonden beheerinzage

De leesnaad uit §33 is uitgebreid voor gedelegeerd beheer, zonder een nieuw
recht te introduceren. WorkOS blijft een persoonlijk gekoppeld lidmaatschap
met `werkruimte` eisen. Voor een niet-eigenaar beslist daarnaast de bestaande
Concern-`scopeMag` per actieve vestiging of dezelfde persoon daar actueel
`werkruimte` heeft, uitsluitend binnen de gekoppelde entiteit. Alleen daarna
wordt het bedrijfsprofiel van die vestiging samengesteld en teruggegeven.
De lezer is expliciet gedeclareerd in de bestaande domeingrens.

De echte HTTP-keten nodigt een tweede account uit in de rol directie voor
Amsterdam, naast Rotterdam. Het account ziet uitsluitend Amsterdam en geen
Rotterdam-naam. Een scopewijziging maakt uitsluitend Rotterdam zichtbaar;
een afdelingsscope geeft geen inzage in de hele vestiging. Een rol zonder
beheerrecht en een verstreken dienstverband leveren opnieuw 404. Een nieuwe
directierol bij een andere werkgever, ook met die entiteit in het verzoek,
verandert dat niet: de gekoppelde werkruimte bepaalt de broncontext.

**Bewijs:** uitgebreide HTTP-/Chromium-keten plus 8 domeingrensproeven
geslaagd. De keten is na toevoeging van de andere-werkgevertegenproef opnieuw
geslaagd. De browsersectie toont de eigenaarweergave; de gedelegeerde scopes
zijn via de echte HTTP-route beproefd. AST-scan van de route: geen bevindingen.

**Grens:** dit is vestigingsgebonden beheerinzage, geen algemeen inzagerecht
voor iedere medewerker. Receptie, housekeeping en chauffeurs krijgen hun
taakgegevens pas via de desbetreffende operationele domeinpoorten. De volledige
rolgebonden werkdag en PersonalOS-compositie blijven open. Geen statusverhoging
of publicatie.

## 35. Vervolg — afgewezen dienstverbandwijziging verandert geen toegang

De bestaande Concern-schrijver wijzigde rol, afdeling, leidinggevende en scope
voordat hij de aangevraagde vestiging controleerde. Bij een onbekende of vreemde
vestiging bleef die gedeeltelijke wijziging in de levende bronrij staan, ondanks
het foutantwoord. De schrijver bouwt nu eerst een wijzigingsset en past die pas
toe nadat alle bestaande invoercontroles slagen. Ook een gesloten vestiging wordt,
net als bij aanmaken, geweigerd. De bronrij en de bestaande scopepoort blijven
de eigenaar; er is geen tweede rechtenmodel toegevoegd.

**Bewijs:** drie gerichte tegenproeven waren rood vóór de reparatie. De vier
schrijvertests slagen nu, inclusief behoud van de bronrij en het ontbreken van
een schrijfaanvraag bij afwijzing. De echte WorkOS-keten probeert een promotie
naar directie met entiteitsbrede scope en een onbekende vestiging: de mutatie
krijgt 404 en de daaropvolgende profielinzage blijft eveneens geweigerd.
Samen met Concern- en vestigingsregressies: 25 gerichte tests geslaagd.

**Grens:** dit bewijst validatie vóór mutatie, niet herstel na opslagfalen of
crashbestendigheid van alle personeelsmutaties. Volledige CI, APPWERKT en het
gehele ontwikkelprogramma zijn hiermee niet afgerond; geen publicatie.

## 36. Vervolg — bestaande dagwerkbronnen daadwerkelijk zichtbaar

De WorkOS-startregistratie leverde uitgaven, onboarding en nieuws al vanuit
hun eigen domeinen, maar het scherm renderde die drie bronnen niet. De
werktafel toont nu het aantal uitgaven dat op goedkeuring wacht, open
onboarding/rollen/aanmeldingen en de toegestane nieuwsberichten. Rechten en
berekeningen blijven bij de bestaande bronnen; er zijn geen nieuwe KPI's,
datakopieën of afgeleide bevoegdheden geïntroduceerd.

Een uitzondering uit een startbron wordt niet meer als een geldig gegevensblok
doorgegeven (dat leverde bijvoorbeeld ontbrekende aantallen op). Het blok wordt
expliciet onbeschikbaar gemeld zonder interne foutdetails. Een ontbrekende bron
blijft onderscheiden van een echte nul. Geregistreerde bronnen waarvoor de
gebruiker geen recht heeft worden niet uitgevoerd en verschijnen ook niet als
ontbrekende functie. De lokaal berekende waarschuwingen worden niet langer
tegelijk als ontbrekend gemeld.

**Bewijs:** 12 gerichte tests geslaagd, waarvan vier echte browserketens.
De uitgebreide werktafelketen maakt via de echte routes een uitgave en
nieuwsbericht aan en vergelijkt de getoonde informatie met de domeinuitvoer.
Nieuwsinhoud wordt niet als script uitgevoerd. Bestaande tien actie-ingangen,
taakopslag, contextwissel en uitloggen blijven beproefd. Unitproeven onderscheiden
uitval, herstel, ontbrekende bron, nul en rechtenweigering. AST-scan van de twee
runtimebestanden: nul bevindingen.

**Grens:** de drie persoonlijke aansluitingen die zelf een fout als null
afhandelen blijven 'ontbreekt' melden; deze wijziging bewijst geen volledige
bronobservability. Dit is bruikbare bestaande daginformatie, nog niet de
volledige PersonalOS-compositie of operationele hospitalitywerkdag. Geen
APPWERKT-statusverhoging, volledige CI of publicatie.

## 37. Vervolg — van werkdagoverzicht naar bestaande module

Elf zakelijke startblokken hebben nu een expliciete Bekijk-knop: taken,
projecten, besluiten/goedkeuringen, verkoop, service, bouw, IT, contracten,
uitgaven, onboarding en nieuws. Ze openen de bestaande module of het bestaande
personeelspaneel via de al aanwezige startactieadapter. Een overzichtsklik
verstuurt geen mutatie. De module vraagt haar gegevens opnieuw op via haar
bestaande domeinpoort; het startblok is geen autorisatiebewijs.

Leesingangen hebben een expliciete interne routelijst, wissen een oude
zoekfilter en richten de toetsenbordfocus op de modulekeuze of zoekbalk.
De bestaande sessie-/laadrondecontrole geldt ook voor deze knoppen. De knop
heeft een zichtbare naam; geen onbenoemd klikvlak of nieuwe stijllaag.

**Bewijs:** zeven gerichte unit-/schermcontracttests en vier echte browserketens
geslaagd. De uitgebreide keten opent alle elf overzichtsingangen plus de tien
bestaande snelle acties, controleert paneel en focus, opent Nieuws met Enter,
vindt het echte nieuwsbericht zonder oude zoekfilter en constateert geen
mutatie tijdens navigatie. Daarna maakt dezelfde keten nog steeds een echte
taak aan en controleert contextwissel/uitloggen. AST-scan: nul bevindingen in
de twee gewijzigde runtimebestanden.

**Grens:** dit zijn module-ingangen, geen objectgebonden detailroutes. Persoonlijke
agenda, berichten en documenten en het samengestelde cijferbeeld zijn hiermee
niet opnieuw genavigeerd of geautoriseerd. Volledige sectorwerktafels en
zakelijke PersonalOS blijven open. Geen volledige kwalificatie of publicatie.

## 38. Vervolg — inlogantwoord blijft bij zijn eigen werksessie

De gedeelde API beschermde een nieuwe werksessie al tegen een oude 403, maar
de inlogcallback wiste daarna alsnog onvoorwaardelijk de sessie bij een fout.
De API geeft nu een actualiteitscontrole mee die zowel de oorspronkelijke
aanvraag als de sessieversie bij verwerking bindt. Een eigen sleutelweigering
blijft uitlegbaar nadat de API de ongeldige sessie heeft gewist; een nieuwere
sessie of uitloggen maakt het oude antwoord onbruikbaar.

Inloggen opent de werktafel alleen na een actueel HTTP 200-antwoord met
`ok: true`. Een leeg antwoord of actuele netwerkfout sluit de poging met een
zichtbare melding. Oude successen, fouten en netwerkafwijzingen veranderen
geen nieuwere sessie of schermstand. Dit voegt geen autorisatie toe: de
bestaande serverpoort blijft beslissen.

**Bewijs:** tien gerichte tests met de echte kern- en inlogscriptcode slagen
voor vertraagde 200/403, uitloggen, herinloggen, lege antwoorden en netwerkfout.
Vier bestaande echte browserketens slagen daarnaast, inclusief verkeerde
sleutel, normale login, accountbrug, taakaanmaak en contextwissel. De expliciet
vertraagde inlogantwoorden zijn in de scriptproef gestuurd, niet in de browser.
AST-scan van beide runtimebestanden: nul bevindingen.

**Grens:** deze verbetering kwalificeert de inlogcallback, niet automatisch
iedere asynchrone consument in WorkOS of alle andere werelden. Het volledige
programma en de productvrijgave blijven open; niets gepubliceerd.

## 39. Vervolg — werksessie over meerdere tabbladen

De WorkOS-kern sluit nu zijn lokale sessie wanneer een andere tab de gedeelde
werksessie of het RTG-account wijzigt. De bestaande sessieversie laat
consumenten hun gegevens wissen en vertraagde antwoorden verwerpen. De oude
tab verwijdert nadrukkelijk niet de nieuw opgeslagen sessie van de andere tab.
Focus en iedere API-aanroep controleren de opslag eveneens. Bij een gemiste
wijziging vertrekt die aanvraag niet; de gesloten tab blijft geblokkeerd tot
opnieuw een sessie wordt geopend, ook wanneer een oud verzoek credentials in
zijn eigen lijf heeft.

**Bewijs:** dertien gerichte kern-/inlogproeven geslaagd, inclusief accountwissel,
gemist storage-event, niet-verstuurde mutatie en behoud van nieuwe opslag.
Vier echte browserketens slagen. De uitgebreide keten gebruikt twee tabbladen
in dezelfde browsercontext, houdt een echt startantwoord tegen, verandert de
sessie in de tweede tab en bewijst dat de eerste tab dicht en leeg blijft na
vrijgave van het oude antwoord. De nieuwe opslag blijft behouden. AST-scan:
nul bevindingen.

**Grens:** dit is lokale browsercontextisolatie, geen server-side intrekking
van tokens op andere apparaten en geen volledige kwalificatie van alle
WorkOS-panelen. De bestaande serverrechten blijven noodzakelijk. Geen
productstatusverhoging, volledige CI of publicatie.

## 40. Vervolg — echte agendabron en zakelijke compositiegrens

De actuele PersonalOS-kern componeert nog een privécontext uit de accountsessie.
De Experience-contextlijst geeft voor Work één `Mijn werk`-context met lege
bindings; de projectie leest de persoonlijke `kantoorwereld.werkdag`. Dat is
geen organisatie-/vestigingscontext. Een Concern-profiel aan die privécompositie
hangen zou de ontbrekende contextautorisatie niet oplossen. UB-02 blijft daarom
vóór UB-04 staan: de bestaande zakelijke sessie moet eerst in de Experience-
contextketen worden bewezen, zonder een tweede activatie- of rechtenroute.

Bij de bronaansluiting bleek WorkOS de persoonlijke agenda met de ruwe
accountkey te lezen, terwijl de agenda de canonieke `agendaLidSleutel` gebruikt.
Dat gaf een lege lijst waar echte afspraken bestonden. WorkOS gebruikt nu voor
zowel lijst als telling dezelfde bestaande helper als de agendaroutes en de
kantoorwereld. Geen nieuwe agenda, opslag of sleutelregel.

**Bewijs:** de echte account-/WorkOS-keten maakt voor twee afzonderlijk
gekoppelde leden verschillende afspraken. Ieder krijgt zijn eigen titel en
telling; de notitie-inhoud wordt niet meegegeven. Het beheer-token krijgt geen
persoonlijk agendablok. Chromium toont de echte afspraak van het ingelogde lid,
niet die van het andere lid of de notitie-inhoud. Samen met de bestaande
werkgrensproeven: 17 tests geslaagd. AST-scan: nul bevindingen.

**Grens:** deze proef gebruikt de bestaande lokale lidkoppeling en vervangt
geen productie-/PostgreSQL-identiteitskwalificatie. Het bedrijfsprofiel is nog
niet aan PersonalOS toegevoegd en de zakelijke Experience-context blijft
afbouwwerk. Geen volledige CI, productstatusverhoging of publicatie.

## 41. Vervolg — Experience-cachegrens inclusief herhaalde opdrachten

De centrale beveiligingsheaderlaag geeft alle `/api/experience`-antwoorden en
`/api/living-world/view` nu `Cache-Control: private, no-store`. De regel staat
vóór authenticatie en idempotentie. De eerdere routegebonden netwerkregel is
verwijderd: cachebescherming heeft hier één eigenaar.

Een eerste implementatie in de routes zelf bleek onvoldoende. De echte
concurrente dubbele brokeropdracht leverde één beschermd antwoord en één
herhaalantwoord zonder cacheheader. Dat herhaalantwoord passeerde de route
niet. De centrale plaatsing sluit precies dat aangetoonde gat zonder de
idempotentie- of uitvoeringsregels te veranderen.

**Bewijs:** 17 gerichte HTTP-/kernproeven geslaagd. HTTP toetst afwijzing zonder
account op acht ingangen, bootstrap en projecties in vier werelden, vreemde
contexten, preview, uitvoering plus concurrente herhaling en bewijslezing.
De dubbele opdracht levert nog steeds één domeinlijst en één bewijsrecord.
AST-scan van de twee gewijzigde runtimebestanden: nul bevindingen.

**Zakelijke vervolgrens:** de bestaande WorkOS-productiepoort ververst tenants
en werkruimtes uit de autoritatieve requestbaseline. Experience krijgt die
zakelijke baseline nog niet. Een zakelijke context mag daarom niet worden
gebouwd door alleen de huidige in-memory werkruimtes te lezen of door generieke
privé-actiebevoegdheden over te nemen. Baseline, actueel persoonlijk
lidmaatschap, rolvenster, tenantstand en Concern-scope moeten dezelfde lees-
en actiecontext begrenzen voordat de zakelijke compositie wordt vrijgegeven.
Deze headerreparatie implementeert die context nog niet. Geen volledige CI,
productstatusverhoging of publicatie.

## 42. Vervolg — zakelijke contextbeschrijving uit de bestaande werkpoort

Het WorkOS-startantwoord bevat voor een persoonlijk gekoppeld lid nu een
contextbeschrijving. De bestaande Experience-contextconstructor is daarvoor
hergebruikt: actor, werkruimte en lidmaatschap bepalen samen een stabiele
context-id. Een naamswijziging verandert die identiteit niet. Actuele rollen,
rechten en alleen-lezenmodus bepalen een afzonderlijke `authorityRevision`,
met expliciete bron `workos.roles`. Tokens en de ruwe accountkey gaan niet mee.
Een gedeeld beheertoken of ongekoppeld lid krijgt geen persoonlijke beschrijving.

De beschrijving wordt pas na `werkPoort` samengesteld uit diens resultaat,
niet uit clientvelden voor actor of context. In productie blijft dezelfde
bestaande autoritatieve WorkOS-requestpoort vóór deze route staan. Er is geen
nieuwe activatieroute, accountopslag, contextregister of rechtenadministratie.

**Bewijs:** 17 gerichte context-/Experience-/startproeven plus vijf echte
HTTP-/browserketens geslaagd. De echte WorkOS-keten toont verschillende
contexten voor twee gekoppelde leden, negeert verzonnen contextvelden, geeft
geen persoonlijke context aan het beheertoken en verandert de revisie na een
echte rolwijziging terwijl de context-id gelijk blijft. De algemene
Experience-projectieroute weigert deze nog niet geactiveerde zakelijke id.
De twee nieuwe kernproeven zijn na de expliciete bronvermelding opnieuw groen.

**Grens:** `authorizationClaim:false`, `brokerEnabled:false` en een lege
`authorityScope` zijn opzettelijk. Dit is een brongebonden contextbeschrijving,
nog geen zakelijke Experience-projectie of PersonalOS-compositie. De revisie
dekt WorkOS-rollen, niet alle Concern-/tenant-/vestigingsvoorwaarden. De
zakelijke brokerintegratie en productie-/PostgreSQL-ketenkwalificatie blijven
open; geen productstatusverhoging of publicatie.

## 43. Vervolg — eenduidige productie-identiteit vóór contextcompositie

De productiepoort koos bij meerdere lidrecords met dezelfde accountkey het
eerste record. Daarmee kon de objectvolgorde bepalen welke rollen en status
golden. Een gerichte proef toonde daadwerkelijk 200 waar 403 vereist was.
De bestaande poort weigert nu een dubbel accountgebonden lidmaatschap, ook als
één record uit dienst is. Er komt geen tweede rechten- of identiteitssysteem bij.

De nieuwe ketenproef verbindt de echte productie-identiteit, werkruimtedeuren,
rollenberekening en startassembler. Zij controleert verse collecties per
verzoek, vervallen rolvensters, intrekking, tenantafsluiting, een dubbele tenant,
vreemde actor, oude bearer, dubbele lidrecords in beide volgordes en opslaguitval
na eerdere toegang. De context blijft bij dezelfde actor en hetzelfde
lidmaatschap; de revisie verandert wanneer rollen vervallen. Uitval geeft geen
oude context terug. De opslagadapter is hierbij een gecontroleerde fixture,
geen PostgreSQL-installatie.

De bestaande credential-registerproef ontdekte tevens twee nog niet opgenomen
routes uit eerdere bouwstappen: bedrijfsprofiel en regelsimulatie. Beide zijn
na controle van hun bestaande werkpoort aan dezelfde credential-deur toegevoegd.
Geen nieuwe route, uitzondering of vrijgaveclaim.

**Bewijs:** 17 gerichte component-/register-/domeingrensproeven en 11 bestaande
sleutel-/HTTP-/browserproeven geslaagd. Daaronder de echte bedrijfsprofielketen
en sleutelrotatie/intrekking. De dubbele-lidproef is eerst rood waargenomen en
na de reparatie groen. Geen volledige CI of productie-/PostgreSQL-keuring.

**Vervolg:** zakelijke Experience-projecties blijven dicht totdat ook de
Concern-/vestigingsscope en de toegestane zakelijke acties dezelfde actuele
baseline gebruiken. De beschrijving uit §42 is nog geen actieve brokercontext.

## 44. Vervolg — zakelijke bronselectie zonder persoonlijke nevenlezingen

De bestaande `POST /api/bedrijf/start` accepteert nu `beeld: "werkruimte"`.
De standaard blijft het persoonlijke werkstartbeeld. Er is geen nieuwe route,
catalogus, opslag of tweede assembler. De module die een startbron registreert
legt met het vierde argument de broncontext vast: `werkruimte` of `persoonlijk`.
Ontbrekende classificatie wordt `onbekend`, niet stilzwijgend zakelijk.

Alle vijftien bestaande bronnen zijn bij hun eigenaar geclassificeerd: twaalf
werkruimtebronnen en de drie persoonlijke aansluitingen agenda, RTMAIL en
bestanden/Office. Het zakelijke beeld filtert vóór de bronaanroep: persoonlijke
gegevens worden niet eerst gelezen en daarna weggefilterd. Ongeclassificeerde
bronnen worden daar niet uitgevoerd en krijgen een expliciete ontbrekend-status.
Verboden bronnen blijven geheel buiten het antwoord. De bestaande werkpoort,
actuele rolrechten, snelle acties en waarschuwingen blijven eigenaar van hun
besluiten. `bronContext` maakt de gebruikte bronclassificatie controleerbaar.

**Bewijs:** twaalf gerichte kern-/scriptproeven en twee echte HTTP-/browserketens
slagen. Een spy-proef bewijst nul aanroepen van persoonlijke, onbekende en
verboden bronnen in het zakelijke beeld. De echte accountketen behoudt alle
twaalf zakelijke blokken, laat geen agenda-/mail-/documentblok of privé-afspraak
meereizen en controleert de persoonlijke bronlabels. Het bestaande werkstart-
scherm, snelle acties, echte taakmutatie en vertraagde contextwissels blijven
groen. AST-scan over dertien gewijzigde runtimebestanden: nul bevindingen.

**Grens:** dit is de zakelijke bronselectie binnen WorkOS, niet de activatie van
een Concern-vestigingscontext in Experience. De persoonlijke werktafel is niet
automatisch naar deze selectie omgezet. Werkruimtebronnen dragen de bestaande
WorkOS-rechten; hiermee wordt geen aanvullende Concern-scope geclaimd. De
algemene Experience-broker blijft deze zakelijke context weigeren tot diens
afzonderlijke integratie bewezen is. Geen volledige CI of productievrijgave.

## 45. Vervolg — zakelijke leesprojectie via de bestaande Experience-route

`POST /api/experience/projection` kan nu met `world: "work"` en een expliciete
`werkruimte` het eigen zakelijke beeld lezen. Een optionele `contextId` moet
overeenkomen met de server-afgeleide context. Clientvelden voor `workspaceView`
worden niet doorgestuurd. De adapter vereist een actief persoonlijk account en
het eigen gekoppelde werkruimtelidmaatschap; een gedeeld beheertoken is daarvoor
niet voldoende.

In productie hergebruikt de adapter `productie-identiteit.laadContext` met de
verse tenant-/werkruimtebaseline en daarna `werkPoort`. Buiten productie blijft
de bestaande lokale lid-tokenstroom gelden, met de extra accountbinding. Er is
geen nieuwe contextactivatieroute of database. De bestaande startassembler is
uit de routecallback gehaald zodat beide routes exact dezelfde bronselectie
en rolfiltering gebruiken. De domeingrens en het credential-register noemen
deze afhankelijkheid expliciet.

De bestaande Experience-formatter levert context, herkomst, versheid,
ontbrekende bronnen en een snapshotHash over het zakelijke blokkenbeeld. De
autoriteitsrevisie telt mee in die hash. Persoonlijke attention-state wordt niet
gelezen. De projectie bevat nog geen afzonderlijke taak-/contractobjecten en
verleent geen brokerrechten: `brokerEnabled:false` en de lege authorityScope
blijven behouden. Bootstrap, resume, network en acties zijn hiermee niet als
zakelijke keten geactiveerd. Concern-vestigingen worden niet meegelezen en
WorkOS-werkruimterechten worden niet als Concern-rechten gepresenteerd.

**Bewijs:** dertig gerichte component-/register-/domeingrensproeven plus vijf
echte HTTP-/browserproeven geslaagd. De zakelijke keten vergelijkt het beeld
met de bestaande startbron, sluit privéafspraken en client-geïnjecteerde inhoud
uit, weigert een andere actor, beheer-token, verkeerde wereld en vreemde
context, en verwerkt een daadwerkelijke rolwijziging zonder oude HR- of
contractblokken. De bestaande projectleider houdt volgens het rollenregister
wel het cijferrecht; een aanvankelijk onjuiste testverwachting is daarop
gecorrigeerd, niet het rechtenbeleid. De productieadapterproef toont verse
collecties en onmiddellijke weigering na tenantintrekking met een gecontroleerde
opslagadapter, niet met PostgreSQL. AST-scan: nul bevindingen.

**Open:** zakelijke objectverwijzingen, bevestigde acties met herautorisatie,
herstelpunten, samenstelling in PersonalOS, Concern-scope en volledige
productie-/PostgreSQL-ketenkwalificatie. Dit is een werkende zakelijke
leesintegratie, niet de voltooiing van het volledige Experience-programma.

## 46. Vervolg — echte zakelijke objectreferenties

De zakelijke Experience-projectie projecteert nu de objecten die de bestaande
WorkOS-startbronnen daadwerkelijk leveren: taken, projecten, verkoopkansen en
nieuwsartikelen. De kleine adapter leest uitsluitend dat geautoriseerde beeld,
doet geen extra query en bewaart geen objecten. Aggregate tellingen worden niet
als fictieve objecten opgevoerd. Ontbrekende bronidentiteit wordt niet geraden.

De referentie bindt werkruimte, objectsoort en exacte bron-id. Hernoemen verandert
de referentie niet; dezelfde bron-id in een andere werkruimte of objectsoort is
een ander object. Hashing vindt vóór normalisatie plaats, zodat verschillende
bron-id's zoals `A/B` en `a-b` niet samenvallen. WorkOS-taken hebben expliciet
domein `work` en worden niet als persoonlijke Notes-taken gepresenteerd.
De bronselectie blijft begrensd door de bestaande WorkOS-blokken; dit is geen
onbeperkte objectcatalogus. Zonder bewezen objectroute blijft `deepLink:null`.

De zakelijke formatter leest nu ook geen persoonlijke neigingen meer voor de
volgorde. Zij behoudt de bronvolgorde en vermeldt dat. Attention blijft leeg en
brokerrechten blijven uit. Dit houdt de privécontext gescheiden tot de zakelijke
voorkeuren- en actieketen bewust worden aangesloten.

**Bewijs:** zeventien kern-/contractproeven en vijf echte HTTP-/browserproeven
geslaagd. De echte keten maakt een taak in WorkOS, ziet dezelfde stabiele
referentie bij herhaalde projectie en geen omschrijving, ziet haar niet in de
bronselectie van een ander lid, rondt haar via de bestaande domeinroute af en
ziet haar daarna verdwijnen zonder tweede opslag. De pure proeven dekken alle
vier objectsoorten, werkruimte-isolatie, hernoemen, normalisatiebotsingen,
ontbrekende identiteit, bronclassificatie en nul persoonlijke bronaanroepen.
AST-scan over beide runtimebestanden: nul bevindingen.

**Open:** objectdeeplinks en detaillezing met herautorisatie, zakelijke acties,
resume en PersonalOS blijven afbouwwerk. Geen volledige CI, publicatie of
statusverhoging van het programma.

## 47. Vervolg — zakelijke objectlinks openen bestaande dossiers

De vier zakelijke objectsoorten dragen nu een link naar het bestaande
WorkOS-scherm, met expliciete werkruimte en een strikt begrensd dossierfragment.
Het scherm gebruikt `POST /api/bedrijf/dossier`: dezelfde actuele werkpoort,
hetzelfde werkregister en dezelfde kennisartikelzeef als voorheen. De link
verleent geen rechten. Een afgeronde taak kan nog als bestaand dossier worden
geopend; verdwijnen uit de startselectie betekent niet dat het domeinobject is
verwijderd.

De bestaande modulevlakken tonen titel, feiten, tijdlijn en de bestaande
beperkingsuitleg. Alle waarden worden als tekst of ge-escapete tekst weergegeven.
Er is geen nieuwe stijl- of opslaglaag. De modulebinding wist oude gegevens en
verwerpt antwoorden na paneel-, hash- of sessiewisseling. Verversen toetst de
actuele toegang opnieuw; een weigering laat geen oude feiten achter.

Een eerste browserproef liep vast op de algemene verversknop: die bleef na het
scrollen niet zichtbaar. Het dossier kreeg daarom een eigen knop in het
bestaande modulepaneel. De herhaalde echte proef opent een gegenereerde taaklink,
toont de pas in het dossier beschikbare omschrijving, controleert focus op de
titel, trekt projectrechten in, ververst naar een leeg geweigerd dossier en
herstelt de rechten voor een nieuwe geslaagde lezing.

**Bewijs:** veertien gerichte script-/referentieproeven geslaagd. De uitgebreide
echte dossier-/bedrijfsprofielketen is na bovenstaande bedieningsreparatie groen;
de bestaande werkstart-/actie-/contextwisselketen was eveneens groen. De
scriptproeven weigeren onbekende soorten, ongeldige encodering, controlekarakters
en te lange ids en controleren late antwoorden. AST-scan van de bronadapter:
nul bevindingen. Dit is geen menselijke toegankelijkheidskwalificatie of
volledige CI.

**Open:** de zakelijke brokerhandelingen en PersonalOS-compositie blijven
afbouwwerk. De dossierweergave levert nog geen interactieve samenhangkaart of
mutatieformulieren; die worden niet als voltooid gepresenteerd. Geen publicatie
of verhoging van de productstatus.

## 48. Vervolg — actuele bevestiging vóór zakelijke brokerintegratie

De bestaande WorkOS-commandoketen bezit al plannen, eenmalige bevestiging,
herautorisatie, opslagbundels en actiebonnen. De algemene Experience-broker
bezit een andere preview-/uitvoeringscyclus. Die cycli blind om elkaar heen
zetten zou twee voornemens en twee finalisaties introduceren. De volgende
integratie moet daarom de bestaande domeinuitvoerder hergebruiken met expliciete
commitgrenzen, niet de HTTP-planroute als generieke nieuwe AI-tool presenteren.

In de bestaande browserbevestiging ontbrak bovendien de opdracht-/sessiebinding.
Een laat plan- of zoekantwoord kon een nieuwe opdracht overschrijven, en een
oude knopclosure kon na een wissel nog een uitvoering proberen. De commandobalk
bindt nu plan, zoekopdracht, bevestigingsknop en uitvoeringsantwoord aan dezelfde
opdrachtronde en sessierevisie. Een nieuwe opdracht of sessie maakt de oude
ongeldig. De knop controleert ook of zij nog verbonden en niet al gebruikt is.

Planning die faalt wordt niet meer ongemerkt een zoekopdracht. Na een onzekere
uitvoeringsuitkomst staat er expliciet dat de actiebonnen gecontroleerd moeten
worden; er volgt geen automatische herhaling of nieuw plan. Dit kan een reeds
door de server uitgevoerde handeling niet terugdraaien en claimt dat ook niet.

**Bewijs:** zeven gerichte commandocontext-/commitproeven en negen echte
HTTP-/browserproeven geslaagd. De browserproef is daarna uitgebreid met een
vastgehouden echt planantwoord: een nieuw plan verschijnt eerst, het oude komt
later aan en mag de nieuwe bevestiging niet vervangen. Ook die herhaling is
groen. De bestaande keten bewijst nog steeds geen taak vóór de menselijke knop,
wel de echte taak en actiebon erna, en actuele rechten bij uitvoering. Geen
volledige CI of nieuwe zakelijke Experience-intentie vrijgegeven.

## 49. Vervolg — onzeker uitvoeringsantwoord controleren zonder herhaling

Een nieuwe actiebon legt het oorspronkelijke planId vast, zonder de
bevestigingscode. De bestaande bonnenroute kan daarmee een specifieke eigen
uitvoering terugvinden. Er is geen tweede uitvoeringsregister en geen nieuwe
mutatieroute. Lezen maakt ook geen lege bonnenla aan.

De bonnenroute toonde voorheen alle werkruimtebonnen aan ieder actief lid.
Nu bepalen eigendom en actuele rechten de zichtbare bonnen en aantallen.
Werkruimtebeheer kan de bevoegde algemene lijst lezen; de gerichte
herstelvraag blijft aan de maker gebonden. Rechten komen uit het actuele
handelingenregister, niet uit een ooit opgeslagen recht op de bon. Onbekende
handelingen worden niet getoond. De capabilitylijst volgt eveneens de huidige
rechten.

Na een onzekere uitkomst biedt de bestaande commandobalk een expliciete knop
`Controleer uitvoering`. Die leest alleen de bon voor dit plan. Zowel knop als
antwoord blijven aan de opdracht en sessie gebonden. Een gevonden bon toont
haar echte succes- of foutuitkomst. Een ontbrekende, oude, niet-toegankelijke
of al opgeschoonde bon is **onbekend**, nooit bewijs dat niets gebeurde. Geen
automatische herhaling, nieuw plan of verborgen uitvoeringsverzoek.

**Bewijs:** twaalf gerichte script-/bonnen-/commitproeven en tien echte
HTTP-/browserproeven geslaagd. In de browser commit de echte server de taak;
alleen het antwoord wordt vervangen door een fout. De herstelknop vindt de
actiebon, het aantal uitvoeringsverzoeken blijft één en de taak bestaat precies
één keer. HTTP-proeven toetsen daarnaast ander lid, ingetrokken recht en twee
herhaalde lezingen zonder domeinmutatie. Oude bonnen worden niet achteraf aan
plannen gekoppeld.

**Open:** geen crash-/herstart- of PostgreSQL-kwalificatie, geen gegarandeerde
oneindige bewaartermijn, geen automatische heruitvoering. Zakelijke
Experience-brokerintegratie en platformbrede eindkwalificatie blijven open.
Geen release of productstatusverhoging.

## 50. Vervolg — begrensde zakelijke domeinuitvoering

De bestaande `handeling-uitvoering` is behouden als domeineigenaar voor de
commandotaken, tickets en regelpublicatie. Zij controleert nu zelf het gesloten
werkwoordregister, de actor, expliciete werkruimtebinding, actuele meegegeven
rechten en alleen-lezenstatus voordat zij een opslagbak aanraakt. Geërfde
objectnamen zijn geen werkwoorden. Taken en tickets accepteren uitsluitend een
niet-lege titel van maximaal 120 tekens zonder controlekarakters; regels blijven
bij de bestaande versie- en beleidscontrole van de regeluitvoerder.

Een aangetoonde afwijking in de commandoketen is gesloten: een combinatie van
projectleider en auditor leverde zowel projectrecht als alleen-lezenstatus op,
maar planning en uitvoering negeerden die laatste. Beide HTTP-stappen weigeren
nu alleen-lezen; ook een eerder gemaakt plan kan daarmee niet schrijven.
De bonnenlijst blijft bevoegd leesbaar en biedt geen uitvoerbare capabilities
in die context.

Nieuwe plannen bewaren hun werkruimtecode. Een oud plan zonder binding wordt
niet automatisch opgewaardeerd: uitvoering weigert het en vraagt een nieuw te
beoordelen plan. Er is geen migratie van bevestigingsrechten of extra opslag.

**Bewijs:** twaalf gerichte uitvoerder-/bonnen-/commitproeven slagen. Dertien
echte HTTP-, browser- en JSON/SQLite-herstartproeven slagen na de bindingwijziging.
Daaronder vallen ingetrokken en gecombineerde rollen, verloren antwoord na
taakcommit, mislukte duurzame opslag en een harde herstart na regelpublicatie
zonder dubbel effect. De twee opslagfouten in de herstartproef zijn bewust
geïnjecteerd; zij mogen geen succesantwoord opleveren.

**Grens:** de domeinadapter is geen accountpoort en maakt zelf geen commit of
actiebon. De aanroeper blijft verantwoordelijk voor een verse autoritatieve
werkcontext, menselijke bevestiging en één atomaire afronding. Er is nog geen
zakelijke Experience-mutatie vrijgegeven. Deze proeven kwalificeren niet alle
andere WorkOS-mutaties, PostgreSQL, of het volledige platform.

## 51. Vervolg — gelijktijdige uitvoering in de bestaande Experience-broker

De broker herlas preview en idemregistratie binnen `bijeen`, maar noemde dat
ten onrechte een schrijverslot. `bijeen` bundelt opslag; een await in een
domeinadapter laat ondertussen een tweede uitvoering toe. Een gerichte proef
hield de eerste agenda-adapter vast en bood dezelfde actie nogmaals aan. Die
proef faalde vóór de reparatie: de tweede aanvraag kon de uitvoerder bereiken.

Een proceslokale bewaking in de bestaande broker bindt lopende uitvoering aan
actor, preview en idempotentiesleutel. Een gelijktijdig verzoek met dezelfde
sleutel wacht op afronding en herleest daarna het bestaande duurzame resultaat.
Een andere sleutel voor dezelfde lopende preview krijgt `ACTION_IN_PROGRESS`.
Een andere actor of onafhankelijke opdracht wordt niet geblokkeerd. Ook een
uitzondering geeft de bewaking vrij; er is geen extra resultaatcache of
opslagregister.

De eerste reparatie weigerde ook gelijktijdige herhalingen met dezelfde sleutel.
De bestaande netwerkproef wees terecht op dat regressiegedrag. Dat is vervangen
door bovenstaande wacht-/herleesroute, met behoud van hetzelfde replaybewijs.

**Bewijs:** 32 gerichte broker-, netwerk-, evidence- en gelijktijdigheidsproeven
slagen, plus zeven echte HTTP-proeven. De nieuwe proeven toetsen een vastgehouden
adapter, dezelfde en verschillende previews, verschillende sleutels, drie
gelijktijdige verzoeken, onafhankelijke actors en vrijgave na een uitzondering.
De echte netwerkroute schrijft bij dubbele POST één domeinlijst en één bewijs.

**Grens:** dit is geen cluster- of databasegrendel, en geen generieke rollback
van domeinmutaties. Meerdere processen en een fout tussen domeinschrijving en
bewijsafronding vragen nog eigen duurzame kwalificatie voordat nieuwe zakelijke
intenties worden geopend. De bestaande agenda hergebruikt haar bronreferentie;
dat bewijs mag niet automatisch op andere domeinen worden overgedragen. Geen
nieuwe zakelijke bevoegdheid, release of productstatusverhoging.

## 52. Vervolg — duurzame voorstellen en behoud van de commitbelofte

De Experience-facade vroeg alleen of er al een opslagbundel openstond. Daardoor
kon een niet-duurzame buitenbundel de beloofde duurzame uitvoering degraderen.
Een proef met de echte `db/bijeen`-implementatie mat één gewone write en nul
duurzame commits; een geïnjecteerde fout in de duurzame schrijver werd niet
eens bereikt. De facade vraagt nu expliciet `inBundel({ duurzaam: true })`.
Een al duurzame bundel blijft één gezamenlijke commit; anders opent de bestaande
bundelaar de benodigde duurzame grens.

Daarnaast gaf de preview-HTTP-route een voorstel terug voordat de gewone
write-behind-opslag het had bewaard. Een echte JSON-proef ontving het voorstel,
stopte het proces met SIGKILL en kreeg na herstart `PREVIEW_NOT_FOUND`. De route
gebruikt nu `previewVastleggen`: dezelfde brokerpreview, omsloten door dezelfde
duurzame commitfunctie. Een opslagfout levert geen bevestigbaar voorstelantwoord
op. Er is geen nieuwe route, opslag of tweede planner; de synchrone interne
previewfunctie blijft beschikbaar voor bestaande interne samenstelling.

**Bewijs:** 35 gerichte proeven en negen echte HTTP-/herstartproeven slagen.
De echte herstartketen draait afzonderlijk op JSON en SQLite, met uitgestelde
gewone saves: voorstel ontvangen, harde stop, uitvoeren, harde stop, dezelfde
actie opvragen. De afspraak bestaat precies één keer, het evidence-id blijft
gelijk en de bewijsketen valideert. De tests van de bundelgrens gebruiken de
echte bundelaar met gecontroleerde schrijvers; zij zijn geen schijfbenchmark.

**Open:** PostgreSQL-/meerproceskwalificatie, generiek herstel bij een fout
tussen domeinmutatie en bewijsafronding, en de zakelijke brokerintenties blijven
afbouwwerk. Deze herstartproef bewijst normale duurzame ontvangst en afronding,
niet alle crashpunten ertussen. Geen release of verhoging van de productstatus.

## 53. Vervolg — geen vals replay-succes na een verloren commit

Een echte foutinjectie vond nog een andere grens: na `schrijf-verloren` gaf de
eerste Experience-uitvoering 500, maar een herhaling in hetzelfde proces gaf
200 met `replay: true`. De domeinwijziging en het berekende bewijs stonden nog
in RAM; de vroege replayroute sloeg de duurzame commit volledig over.

Beide replaypaden herbevestigen nu via de bestaande opslag en duurzame
brokercommit. Er wordt geen domeinhandler opnieuw aangeroepen en geen nieuwe
bewijsregel gemaakt. De idempotentieregistratie en haar fingerprint worden
opnieuw gelezen. Zolang de opslag weigert, levert ook de replay geen succes
op. Herstelt de opslag, dan kan dezelfde aanwezige stand worden bevestigd;
na een procesherstart wordt de werkelijk bewaarde stand gebruikt.

**Bewijs:** 36 gerichte proeven (waarvan de nieuwe zes duurzaamheidstoetsen
apart herhaald) en zeven echte HTTP-/herstartproeven slagen. De foutinjectie
gaf vóór de reparatie bij poging twee aantoonbaar een vals 200. Nu krijgen beide
pogingen een fout; na harde herstart zonder storing wordt precies één afspraak
gemaakt. Een proef met de echte bundelaar en gecontroleerde schrijver laat
ook herstel zonder herstart zien: drie opslagpogingen, één domeinaanroep,
één evidence-regel. De bestaande netwerkreplay en JSON/SQLite-herstartketens
blijven groen.

**Open:** dit is herbevestiging, geen generieke rollback of isolatie van
onbevestigde RAM-mutaties voor andere lezers. De bestaande `save`-grens kan
meer actuele toestand meenemen dan deze ene actie. Domeineigenaarschap,
isolatie en de atomaire databasepoort moeten daarom nog worden aangesloten en
bewezen voordat nieuwe zakelijke brokeracties op deze garantie mogen leunen.
De prestatiekosten van herbevestiging zijn nog niet gekwalificeerd. Geen nieuwe
productie-intentie, vrijgave of productstatusverhoging.

## 54. Vervolg — voorbereide bewijsafronding bij de bestaande eigenaar

De Experience-opslag berekent haar volledige afronding nu in een pure
domeinfunctie vóór zij de bronstand wijzigt. De functie levert bewijs,
antwoordkopie en idempotentieontvangst; alleen de bestaande opslageigenaar past
die samen toe en roept save aan. Ook een ontbrekende ketenkop wordt tijdens de
berekening alleen afgeleid, niet alvast teruggeschreven.

Een verbruikte preview, vreemde actor, andere fingerprint of reeds gebruikte
idempotentiesleutel krijgt geen tweede afronding. Runtime-inhoud mag de
bewijsmetadata zoals actor, hash, keten of tijdstip niet overschrijven.
Antwoord en opgeslagen ontvangst hebben afzonderlijke kopieën. Dit maakt de
afronding bruikbaar binnen een geïsoleerde databasewerkkopie zonder een tweede
bewijsmodel of register te introduceren.

**Bewijs:** 38 gerichte proeven en zes echte HTTP-/herstartproeven slagen.
De nieuwe voorbereidingsproeven injecteren fouten in willekeur, klok, hashing
en serialisatie en vergelijken de volledige bronstand vóór en na. De bestaande
opslag past een geldige afronding één keer toe; een tweede aanroep schrijft
geen extra evidence of save. JSON/SQLite-herstart, verloren-commit-herhaling
en de echte attention-/agendaketen blijven groen.

**Open:** voorbereiden zonder mutatie is nog geen atomaire domeintransactie.
De aansluiting van de databasepoort en de bescherming van domeinwijzigingen
tijdens een mislukte afronding blijven vereist. Geen nieuwe zakelijke intentie
of verhoging van de productstatus.

## 55. Vervolg — attention pas wijzigen na volledige bewijsvoorbereiding

Een nieuwe foutinjectie toonde dat de attention-adapter nog vóór de afronding
`ACKNOWLEDGED` opsloeg. Bij een fout in de bewijsvoorbereiding bleef daardoor
een gezien-markering zonder uitvoeringsbewijs achter. De adapter bereidt nu
uitsluitend het antwoord voor. De bestaande Experience-eigenaar controleert
het attention-id tegen de preview en past de beperkte attention-toestand pas
samen met het voorbereide bewijs en de ontvangst toe, gevolgd door één save.
De ongebruikte afzonderlijke attention-schrijver is verwijderd.

**Bewijs:** 40 gerichte proeven en zes echte HTTP-/herstartproeven slagen.
De nieuwe foutproef was eerst rood: de volledige Experience-stand veranderde
ondanks een mislukte bewijsvoorbereiding. Nu blijven toestand en save-teller
gelijk; herstel maakt één bewijs en gebruikt één save. Een verkeerde
attention-binding wordt geweigerd zonder mutatie. Wereld en actor komen van
de eigenaar; projectietekst wordt niet in de attention-opslag gekopieerd.

**Open:** dit sluit een voorbereidende mutatielek, niet de volledige
database-isolatie. De collectiepoort heeft SQLite/PostgreSQL-transacties, maar
de JSON-variant gebruikt gewone save en de SQLite-duurzaamheidsgrens moet
expliciet worden behouden. Daarom is de broker nog niet blind op die poort
omgezet. Opslagfouten ná toepassing vragen nog geïsoleerde uitvoering en
herstel; ook de zakelijke brokerintegratie blijft open. Geen vrijgaveclaim.

## 56. Vervolg — expliciete duurzaamheid in de bestaande SQLite-collectiepoort

De collectiepoort accepteert nu een expliciete duurzaamheidsoptie. Op SQLite
gebruikt die dezelfde bestaande FULL-helper als de duurzame schrijver: het
beleid staat vóór BEGIN op FULL, de bestaande meervoudige transactie voert het
werk uit en de oorspronkelijke instelling wordt hersteld. Een netto-noop
vereist de bestaande FULL-WAL-barrière; ontbrekende of weigerende bevestiging
levert geen succes. Gewone collectieacties behouden hun bestaande gedrag.
De generieke poort geeft de optie door. Op JSON, geheugen en PostgreSQL wordt
deze nieuwe expliciete eis voorlopig vóór uitvoering geweigerd, zodat zij niet
ongemerkt op een zwakkere garantie terugvalt. Hun bestaande poort zonder deze
optie is ongewijzigd.

**Bewijs:** de nieuwe FULL-proef was eerst rood (NORMAL in de callback).
40 gerichte opslagproeven slagen, inclusief echte WAL-checkpoint, hersteld
beleid na callbackfout, weigering bij ontbrekende bevestiging en bestaande
meerproces-/herstartproeven. Zes Experience-HTTP-/herstartproeven blijven groen.
De brede check is niet groen: zij meldt onder meer routepoortherkenning bij
handeling/bonnen, schermtestconventies, mediaregistratie en achterlopende
gegenereerde registers. De ontbrekende registratie van de eerder toegevoegde
duurzaamheidstest is met reden toegevoegd; de overige meldingen zijn geen
gesloten bewijs.

**Open:** de broker gebruikt de nieuwe optie nog niet. JSON-durability,
PostgreSQL-beleid, foutinjectie op de nieuwe aanroepgrens en geïsoleerde
Experience-uitvoering moeten worden aangesloten en gekwalificeerd. Dit bewijst
de concrete SQLite-mechaniek, niet een productiegarantie bij werkelijke
hardware-uitval of volledige business-atomiciteit. Geen productstatuswijziging.

## 57. Vervolg — JSON-collectiecommit met expliciete bevestiging en herstel

De bestaande collectiepoort gebruikt op expliciet verzoek nu de bestaande
duurzame JSON-schrijver. De vereiste snapshot geeft een bevestiging terug na
volledige write, file-fsync, rename en directory-fsync. Er wordt geen
transactieteller verzonnen: `stand` blijft null. Een netto-noop bevestigt ook
opnieuw de opslag in plaats van alleen een RAM-ontvangst terug te geven.

Bij fouten vóór rename worden gewijzigde collecties teruggezet, inclusief
oorspronkelijke referenties en eerder ontbrekende collecties. De bestaande
bestandsprimitive onderscheidt nu een ontbrekende directorybevestiging ná
rename: de snapshot kan dan al zichtbaar zijn. Die complete toestand blijft
in RAM beschikbaar voor herbevestiging; terugzetten zou een latere save juist
opgeslagen werk laten verwijderen. Het verzoek krijgt geen succes. Dit is
expliciete onzekerheid met herstel, geen claim dat iedere schrijffout rollback
betekent.

**Bewijs:** 50 opslagproeven en zes Experience-HTTP-/herstartproeven slagen.
Een echte JSON-kindprocesproef stopt met SIGKILL direct na commit, leest de
snapshot in een nieuw proces, injecteert verloren en falende writes, vergelijkt
RAM en schijf, en herhaalt dezelfde ontvangst zonder duplicatie. Ook een echte
directory-open-fout na rename plus herbevestiging en harde herstart is getest.
De bestaande korte-write-, directory-fsync-, geldbeleid- en SQLite-proeven
blijven groen. De nieuwe bevestigingscontrole is afzonderlijk herhaald.

**Open:** JSON blijft een éénproces-snapshotmotor en kan andere pending
collecties meenemen. Dit is geen gedeelde database-isolatie of productieadvies
voor JSON. PostgreSQL weigert de nieuwe expliciete duurzaamheidsoptie nog tot
zijn contract is aangesloten. De broker moet nog op geïsoleerde werkkopieën
worden aangesloten. Brede repositorykwalificatie blijft open (§56).

## 58. Vervolg — expliciete PostgreSQL-durability door dezelfde collectiepoort

De expliciete duurzaamheidsoptie bereikt nu via de bestaande opslagrij,
verzoekpoort en auditoverdracht de PostgreSQL-collectietransactie. Daar wordt
binnen BEGIN `synchronous_commit=on` ingesteld en worden synchronous_commit,
fsync en full_page_writes gecontroleerd vóór locks, lezen of uitvoeren.
Ontbrekende garanties weigeren de actie. De gewone aanroep zonder de optie
houdt haar bestaande contract.

Een duurzame herhaling schrijft bestaande rijen opnieuw met een nieuwe
versie. Alleen een leestransactie zou immers een eerder asynchroon opgeslagen
ontvangst kunnen teruggeven zonder de WAL daarvan te bevestigen. De eigen
synchrone commit bevestigt nu ook dat voorafgaande WAL-prefix. Dit is een
bewuste extra schrijflast; geen prestatieverbeteringsclaim. Audit en
domeinwijziging blijven in dezelfde bestaande transactie.

**Bewijs:** 22 gerichte opslagproeven, negen PostgreSQL-testresultaten (één
hoofdtest met acht subtests) en 40 Experience-regressieproeven slagen.
De echte lokale PostgreSQL-proef gebruikt een eigen tijdelijke database en
zet de sessie eerst bewust op asynchronous commit. De geobserveerde instelling
binnen de transactie is on; een herhaling verhoogt de rijversie zonder de
inhoud te veranderen. Een triggerfout op de audit rolt ook de domeinwijziging
terug. De eerste aansluitpoging faalde op een ontbrekende lokale testrol;
dezelfde proef is vervolgens met de bestaande lokale rol uitgevoerd.

**Open:** dit bewijst geen hardwarestoringen, failover of configuratie van
productiereplica's. Brokerbedrading op geïsoleerde werkkopieën, fault-injection
op de nieuwe aanroepgrens, prestatiekosten en de brede eindkwalificatie blijven
open. De bestaande productstatussen zijn niet verhoogd.

## 59. Vervolg — attention via geïsoleerde Experience-transactie

De serverbedrading levert de bestaande collectiepoort nu aan Experience.
`attention.acknowledge` en haar herbevestiging gebruiken expliciet duurzame
uitvoering op één geïsoleerde `experiencePlatform`-werkkopie. De broker
herleest preview, idempotentie, context en bevoegdheid binnen die grens en
behoudt de bestaande menselijke bevestiging. Status, bewijs, previewverbruik
en ontvangst worden gezamenlijk toegepast. Er is geen tweede actieprotocol.

De opslageigenaar bindt de werkkopie aan de uitvoeringscontext. De callback
moet synchroon zijn; een voortzetting die later alsnog opslag probeert te
gebruiken ontmoet een gesloten context en valt niet terug op de gewone
database. Saves binnen de callback worden aan de collectiepoort overgelaten.
Shadowbewijs wordt pas na de bevestigde commit geobserveerd.

**Bewijs:** 44 gerichte Experience-proeven slagen. De nieuwe foutproef gebruikt
de echte JSON-collectiepoort met een gecontroleerde schrijver: een mislukte
commit laat de volledige stand en gewone save-teller intact, herstel geeft één
bewijs en replay dezelfde ontvangst. Ook ontsnapping uit een gesloten context
is getest. De echte JSON/SQLite-herstartketens omvatten nu attention: na
SIGKILL staan gezien-status en één bewijs nog vast en replay behoudt hetzelfde
bewijs-id. De bestaande HTTP-keten en agenda-herstart blijven onderdeel van de
zes ketenproeven.

**Open:** deze aansluiting geldt voor de intern bezeten attention-actie.
Agenda, netwerk en andere domeinacties blijven op hun bestaande commitpad;
zij mogen niet zonder hun eigenaar naar deze ene-collectiegrens worden
overgezet. De volledige PostgreSQL-HTTP-keten, meerproces-brokerherhaling,
foutinjectie en prestatiekwalificatie vragen nog eigen bewijs. Geen zakelijke
brokerintentie of productstatusverhoging.

## 60. Vervolg — PostgreSQL-brokerketen en zuivere WorkOS-projecties

Een nieuwe PostgreSQL-proef voert dezelfde attention in twee echte
workerprocessen uit. De proef houdt de databasegrendel vast tot beide
processen aantoonbaar wachten, laat hen daarna doorgaan en controleert één
uitvoering plus één replay. Een derde, vers proces krijgt hetzelfde bewijs-id;
de opnieuw ingelezen actor-keten bevat één bewijs en lekt niet naar een andere
actor. De vaste domeinbron in deze proef is een fixture, geen HTTP-bewijs.

De aanvullende echte HTTP-proef registreert een lid, maakt een agenda-item,
opent WorkOS, bevestigt attention en stopt de server hard. Na herstart blijven
de gezien-status en dezelfde ontvangst staan. Die proef vond eerst een echte
500: bootstrap maakte onbedoeld `experiencePlatform`, `officeDocs`, `bestanden`
en `neigingen` aan zonder save. De bestaande eigenaren hebben nu gescheiden
leeswegen. Experience en Office lezen zonder scheppen; voorkeurlezing maakt
geen actorlijst; de bestandenprojectie maakt geen bord en veegt geen
prullenbak. De gewone bestandenfunctie behoudt haar bestaande opruimgedrag,
en quotum blijft via dezelfde berekening ook versies meetellen.

**Bewijs:** de twee PostgreSQL-ketenproeven slagen; 88 gerichte en
domeinregressieproeven slagen eveneens. De eerste workerfixture behandelde een
lege database verkeerd; die testfout en de verbindingsafsluiting zijn hersteld.
De tijdelijke achtergebleven testdatabase is verwijderd. De proef staat in de
bestaande PostgreSQL-toetslijst, niet in een nieuw bewijsregister.

**Open:** PostgreSQL-opstart meldt nog pasOvergangen-schrijfpogingen vóór de
opslagpoort klaar is; dat is geen gesloten betrouwbaarheidspunt. Bewijs voor
crash midden in brokercommit, provideracties, zakelijke brokerintegratie,
prestaties en platformbrede kwalificatie blijft vereist. Deze ronde kwalificeert
geen andere intenties of productie-uitrol.

## 61. Vervolg — opstartvolgorde en echte commitcrashes

De vroege pasgeschiedenisfouten uit §60 kwamen uit de demo-personeelsvoorbereiding.
Alleen wachten tot beide PostgreSQL-bronnen gestart waren bleek onvoldoende:
de seed doet gewone saves die de runtime-schrijfpoort weer sluiten. De seed
loopt daarom nu binnen de bestaande pre-ready fase, na de accountspiegel.
De opslagstart laat daarna de bestaande collectiecommitrij uitlopen voordat
de migratiepoort sluit. Geen tijdelijke vrijstelling van de runtimepoort.
De lokale seedvolgorde blijft behouden; productie zaait geen demopapieren.
Een mislukte accountstart houdt de voorbereiding tegen totdat de bestaande
herkansing slaagt.

De echte PG-HTTP-proef controleert nu tevens dat de seed-pasgeschiedenis
werkelijk in PostgreSQL staat, een harde herstart overleeft en daarbij niet
verdubbelt. De eerdere meldingen van mislukte pasgeschiedenisschrijfacties
verschijnen in deze proef niet meer. Tijdelijke ready-503 tijdens laden blijft
verwacht gedrag.

Daarnaast beëindigen twee nieuwe proeven een echt brokerworkerproces met
SIGKILL op de SQL-commitgrens. Vóór COMMIT, na de SQL-mutaties, blijft de oude
stand intact en kan dezelfde opdracht eenmaal worden uitgevoerd. Ná COMMIT,
maar vóór publicatie/antwoord, vindt een verse worker de ontvangst terug en
herhaalt hetzelfde bewijs-id. Beide eindigen met één attention-effect en één
geldige bewijsketen. De injectie bestaat uitsluitend in de testworker; er is
geen nieuwe productie-crashknop. De domeinbron blijft een fixture: dit is
proces-/databasebewijs, geen provider- of browserbewijs.

**Bewijs:** vier echte PG-proeven slagen (race, HTTP/herstart en twee
commitcrashes); negentien aanvullende opstart-, pasbron-, write-health- en
JSON/SQLite-herstartproeven slagen. De eerste crashfixture miste het schema;
na expliciete initialisatie zijn beide crashgrenzen daadwerkelijk bereikt.

**Open:** accountaanmaak en pasgeschiedenis zijn hiermee niet één atomaire
transactie geworden. Gedeeltelijk mislukte demo-accountvoorbereiding en
spiegelherstel zijn geen bewezen productieherstelgarantie. Andere
brokerintenties, provideracties, zakelijke integratie, beschikbaarheids- en
prestatiekwalificatie en de brede open eindcontrole blijven onderdeel van de
afbouw. Geen productstatusverhoging en geen uitrol.

## 62. Vervolg — zakelijke commando's bij onzekere snapshotbevestiging

Voor aansluiting op de zakelijke broker is de bestaande WorkOS-uitvoeringsroute
opnieuw onderzocht. Haar herstelcode draaide RAM ook terug wanneer de
JSON-snapshot al zichtbaar was, maar directory-fsync niet bevestigd kon worden.
Daarmee kon hetzelfde plan in RAM opnieuw uitvoerbaar worden, terwijl taak en
actiebon al op schijf stonden. De nieuwe gerichte proef faalde eerst op precies
dit verschil.

`handeling-commit` behoudt nu de gezamenlijke stand wanneer de bestaande
opslaglaag expliciet `snapshotZichtbaar: true` meldt. De fout gaat nog steeds
naar de foutafhandeling; er wordt geen succesantwoord gegeven. Andere fouten
blijven de eigen wijzigingen herstellen, zonder tussentijdse veranderingen
van anderen te overschrijven.

Een echte JSON-bestandsproef voert de bestaande plan-, uitvoerings- en
bonroutes uit, met een gecontroleerde werkpoort. Directory-open faalt ná
rename. Taak, verbruikt plan en bon blijven samen in RAM en bestand; herhaling
van hetzelfde plan geeft 404 en maakt geen tweede taak. Een nieuw proces leest
na SIGKILL dezelfde stand. Dit is bewijs voor procesherstart en consistentie,
geen bewijs voor stroomuitval zonder geslaagde directory-fsync. Het is geen
nieuwe herbevestigingsroute en geen bewijs van zakelijke brokerintegratie.

**Bewijs:** veertien gerichte uitvoerings-, bon-, commit- en snapshotproeven
slagen. De opslagfout blijft zichtbaar; er is geen onterechte 200 ingevoerd.
Daarnaast slagen alle tien bestaande HTTP-commandoketenproeven, inclusief
ingetrokken rechten, alleen-lezen en boninzage na een verloren antwoord.

De vervolgcontrole vond daarnaast dat twee contractafwijzingen te laat kwamen:
een handler zonder antwoord of met een Promise kon zijn synchrone mutatie via
de `finally` van de opslagbundel vastleggen, waarna alleen RAM werd hersteld.
Beide nieuwe regressies faalden eerst. De controles vallen nu binnen dezelfde
herstelgrens als een schrijversfout, vóór de opslagbundel sluit. Achttien
gerichte proeven slagen, inclusief echte JSON- en SQLite-bestanden die na
SIGKILL en herladen geen afgewezen taak bevatten. Dit bewijst de synchrone
mutatieprefix; het biedt geen sandbox voor willekeurige late asynchrone code.
De huidige productiehandlers blijven synchroon.

**Open:** de zakelijke context blijft beschrijvend en de zakelijke broker is
nog niet geactiveerd. De daadwerkelijke aansluiting moet actuele werkrechten,
domeinmutatie en ontvangst onder één uitvoeringsgrens verenigen; het stapelen
van twee plan-/bevestigingsketens is geen oplossing.

## 63. Vervolg — zakelijke commando-inventaris in Experience

De bestaande WorkOS-handelingstabel levert nu één gedeelde inventaris voor
boninzage, werkstart en de zakelijke Experience-projectie. De assembler
filtert op de actuele werkrechten en alleen-lezen voordat hij de beschrijving
doorgeeft. Experience neemt de beschrijving over, inclusief domeineigenaar,
vereiste bevestiging en een werkruimtegebonden ingang naar de bestaande app.
Er is geen tweede actieregister of nieuwe uitvoerder aangemaakt.

Deze inventaris is vindbaarheid, geen uitvoeringsbevoegdheid. De zakelijke
context houdt haar lege authorityScope en brokerEnabled blijft false. Een
verdwenen recht verwijdert het commando; tenantintrekking verwijdert het hele
beeld. De beschrijving maakt geen plan en leest geen persoonlijke bronnen.
Acties maken deel uit van de projectiehash en worden als kopie uitgegeven.

**Bewijs:** 37 gerichte proeven slagen, inclusief de bestaande productiepoort
met verse opslagfixture, rolverloop en tenantintrekking. De opslagfixture is
geen nieuwe PostgreSQL- of HTTP-proef. De browserconsument en de gezamenlijke
zakelijke uitvoerings-/bewijsgrens blijven nog aan te sluiten; deze stap
kwalificeert geen nieuwe Edge-uitvoering of productiestatus.

## 64. Vervolg — bestaande WorkOS-bediening aangesloten

Het WorkOS-startscherm toont nu de geautoriseerde commando-inventaris uit §63.
Een taak- of ticketkeuze vult uitsluitend de bestaande Rahul-invoer en opent
haar bediening; pas de eigen verzendactie vraagt een voorstel en pas de
bevestigingsknop voert het uit. De regelkeuze leidt naar het bestaande
beoordelingsscherm en legt zelf niets vast. Geen tweede bevestigingsdialoog,
nieuwe stijlregels of alternatieve mutatieroute.

De renderer gebruikt tekstnodes, een gesloten lijst ondersteunde bedieningen
en één knop per actie. Onbekende acties krijgen geen fictieve bediening. Oude
knoppen vervallen bij verversen, loskoppelen van de DOM, sessiewisseling of een
verouderde bron. Een nieuwe keuze maakt ook een oude commandobevestiging
ongeldig. Ontbrekende inventaris leidt niet tot veronderstelde rechten.

**Bewijs:** dertien gerichte browsercode-/contextproeven slagen. De echte
commandobalk-browsertest slaagt eveneens: zichtbare taakknop, geopende
Rahul-bediening, ingevulde opdracht en expliciet nog-niet-uitgevoerd; de
bestaande rolverschillen en wederzijdse Edge-laagsluiting blijven getest.
De gerichte proeven bewijzen dat kiezen geen plan-/uitvoeringsverzoek verstuurt.

**Open:** dit is de bestaande WorkOS-consument van dezelfde inventaris, niet
de algemene Experience-client die een zakelijke brokeractie uitvoert. Die
gezamenlijke uitvoeringsgrens, overige bedrijfshandelingen, brede visuele
kwalificatie en platformbrede eindcontrole blijven open. Geen uitrol.

## 65. Vervolg — één zakelijke identiteitscontrole voor de commitwerkkopie

De bestaande productie-identiteit heeft nu één interne synchrone
contextbinding. De gewone requestweg blijft eerst haar baseline verversen en
gebruikt daarna diezelfde binding. Een interne collectie-ingang kan de binding
toepassen op de complete `tenants`-/`werkruimtes`-werkkopie van een gezamenlijke
commit, zonder opnieuw buiten die commit te lezen of op de lokale cache terug
te vallen. Dit is voorbereiding van de zakelijke uitvoeringsgrens, geen tweede
identiteits- of rollenengine.

De interne ingang werkt met een afzonderlijk gebonden verzoek; hij verandert
niet de context van het oorspronkelijke verzoek. Ontbrekende collecties,
legacy tokens, vreemde accounts, gesloten tenants, uitdiensttreding en dubbel
lidmaatschap bereiken de callback niet. De bestaande identiteitscontrole
blijft eigenaar van al die beslissingen.

**Bewijs:** drie nieuwe gerichte werkkopieproeven, vijf productiecontextproeven,
twee credential-registerproeven en tien bestaande werkruimtesleutelproeven
slagen; die laatste groep omvat een echte HTTP-rotatie-/intrekkingsketen.
De nieuwe proeven laten cachetoegang en een tweede opslaglezing hard falen.

**Open:** `metCollectieContext` opent zelf geen transactie en vergrendelt niets.
De toekomstige aanroeper moet de bestaande typed collectiecommit bezitten en
de actuele rollen, domeinmutatie en ontvangst daarbinnen verbinden. De gewone
request-CAS blijft ongewijzigd; zakelijke brokeractivering blijft uit totdat
de volledige gezamenlijke keten bewezen is.

## 66. Vervolg — één domeinafronding voor werkhandelingen

De bestaande commandoroute gebruikt nu `handeling-afronding.js` voor de
synchrone domeinuitvoering, het verbruiken van haar plan, de actiebon en het
journaal. De bestaande commitlaag blijft eigenaar van opslaan, herstel en het
pas na commit versturen van het antwoord. Een aangemaakte bon is op zichzelf
geen bewijs dat de opslag geslaagd is. Geen nieuwe mutatieroute of opslag.

De afronding accepteert uitsluitend het oorspronkelijke planobject uit de
betreffende werkruimte, gebonden aan de actuele actor en rechten. Een vervangen
of al verbruikt plan, andere werkruimte en alleen-lezen worden zonder mutatie
geweigerd. Een inhoudelijk afgewezen domeinhandeling houdt haar bestaande
mislukte bon; andere plannen blijven staan en de bonnenlijst blijft begrensd.
Een ontbrekende of asynchrone uitslag breekt de afronding af. Dat annuleert geen
al gestarte asynchrone code: de domeinuitvoerders moeten synchroon blijven.

**Bewijs:** dertig gerichte proeven slagen: vijf nieuwe afrondingsproeven, zes
uitvoerdersproeven, zes commitproeven, drie echte opslag-/herstartproeven en
tien bestaande HTTP-commandoproeven. Gerichte diffcontrole slaagt.

**Open:** de zakelijke Experience-broker is nog niet geactiveerd. De
gezamenlijke commit moet ook de bestaande quota- en rollencontrole op de
juiste actuele bron aansluiten; die mogen niet worden overgeslagen om de
adapter passend te maken. Brede kwalificatie en productie-uitrol blijven open.

## 67. Vervolg — bestaande quota- en rollenpoort op de commitwerkkopie

De contracteigenaar gebruikt één telregel voor gewone verzoeken en voor een
tenant in een vergrendelde werkkopie. De tweede ingang leest geen cache en
roept geen write-behind-save aan: haar aanroeper moet de teller samen met de
zakelijke actie committen. Uurwisseling, grenzen en geweigerde verzoeken
houden dezelfde betekenis. Expliciet geen tenant blijft buiten contract;
een ontbrekende werkkopie is niet hetzelfde als geen tenant.

De interne identiteitsbinding markeert haar afzonderlijke verzoekcontext als
werkkopie. De bestaande WorkOS-deur gebruikt dan de reeds gebonden tenant en
de gedeelde contractregel. Een ontbrekende quota-engine of verkeerde
werkruimtebinding wordt geweigerd. De gewone requestweg houdt haar bestaande
register en write-behind. De rollenpoort is niet gedupliceerd: zij rekent op
het lid uit dezelfde werkkopie opnieuw de geldige rollen en alleen-lezen uit.

**Bewijs:** 27 gerichte proeven slagen: vijf nieuwe quota-/poortproeven, drie
collectiecontextproeven, vijf productiecontextproeven, negen bestaande
contractproeven (met HTTP-keten) en vijf domeinafrondingsproeven. De nieuwe
keten bewijst dat één toegelaten taak wordt uitgevoerd en de tweede door het
quotum wordt tegengehouden; cachelezing en write-behind laten de proef falen.
Gerichte diffcontrole slaagt.

**Open:** dit bewijst de synchrone componentketen, niet de gezamenlijke
duurzame commit of een geactiveerde zakelijke broker. Concurrente processen,
crashherstel, bevestigingsbinding en replay van die volledige zakelijke keten
moeten nog worden aangesloten en getest. Geen productstatusverhoging of uitrol.

## 68. Vervolg — gezamenlijke zakelijke opslagbewerking

De interne `experience-commit`-factory bundelt de bestaande identiteit,
WorkOS-poort en quota in de bestaande typed collectiecommit voor `tenants`
en `werkruimtes`. Zij ontvangt die opslagfunctie expliciet; routers krijgen
geen algemene opslagbevoegdheid erbij. Resultaten verlaten de factory pas na
duurzame commit. De callback moet synchroon zijn en uitsluitend de gebonden
werkruimte gebruiken; bevestigingscontrole blijft een verantwoordelijkheid
van de nog aan te sluiten broker/domeinadapter.

**Bewijs:** vijftien gerichte proeven slagen. Twee daarvan gebruiken echte
JSON-/SQLite-opslag en een hard gestopt kindproces: een fout na taakuitvoering
herstelt beide collecties, een ontbrekende callbackuitkomst verbruikt geen
quotum, en na succesvolle uitvoering en herstart bestaan precies één taak,
actiebon en journaalregel met de juiste teller. Een tweede verzoek boven de
grens bereikt de uitvoerder niet en bewaart de weigering. De eerste proefrun
vond onvolledige planmetadata in de testfixture; die is aangevuld conform de
bestaande planvorm, niet door de typed opslagcontrole te verzwakken.

**Open:** dit is nog een interne factory, geen gemonteerde HTTP- of brokerroute.
PostgreSQL-meerprocesgedrag, crashpunten rond SQL-COMMIT, bevestiging en replay
van de gehele zakelijke keten blijven te bewijzen. De callback mag geen
externe effecten of mutaties buiten deze twee collecties uitvoeren. Geen
productiestatus of uitrol.

## 69. Vervolg — zakelijke PostgreSQL-meerprocesproef

Twee nieuwe proeven gebruiken afzonderlijke Node-processen en een eigen echte
PostgreSQL-database. Beide processen staan aantoonbaar tegelijk te wachten op
dezelfde tenantgrendel voordat ze worden losgelaten. Ze gebruiken de interne
zakelijke commit, bestaande identiteit, rollen, quota en domeinafronding.
Een nieuwe opslaginstantie leest na afloop de gezamenlijk vastgelegde staat.

Bij quotum één wordt precies één taak uitgevoerd en het tweede verzoek
geweigerd; teller, weigering, bon, journaal en planverbruik kloppen samen.
Bij ruim quotum bereiken beide verzoeken de afronding maar is het plan voor
het tweede proces al verbruikt: ook dan bestaan slechts één taak en één bon.
Die tweede uitslag is nog een afwijzing, geen brokerreplay. De testhelper
controleert geen gebruikersbevestiging en is daarom geen publieke routeproef.

**Bewijs:** beide PostgreSQL-proeven slagen. Ze zijn toegevoegd aan de bestaande
PostgreSQL-toetslijst; de expliciete duurzaamheidsaanroepen hebben hun
onderbouwde vermelding in de bestaande controle. De lokale database was vanuit
de sandbox niet bereikbaar; de echte proeven zijn met toestemming buiten die
grens gedraaid. De afzonderlijke testdatabases zijn door de fixture opgeruimd.
Gerichte diffcontrole slaagt; dit is geen volledige huiscontrole.

**Open:** zakelijke SQL-crashpunten, bevestigingsbinding, correcte replay en
productiebedrading blijven te bouwen. De twee proeven bewijzen serialisatie,
niet de voltooiing van de zakelijke Experience-broker of het RTG Next-programma.

## 70. Vervolg — zakelijke crashgrens rond SQL-COMMIT

De PostgreSQL-worker kan nu uitsluitend in de test een echte SIGKILL uitvoeren
direct vóór of direct ná de echte SQL-COMMIT. Beide proeven controleren dat de
aanroeper geen resultaat heeft ontvangen, openen een nieuwe opslaginstantie en
lezen de daadwerkelijk vastgelegde toestand.

Vóór commit blijven beide collecties volledig gelijk aan de beginstand en kan
het nog geldige plan eenmaal worden uitgevoerd. Ná commit bestaan de taak,
actiebon, journaalregel en verbruikte quotumeenheid samen. Een herhaald verzoek
heropent het plan niet en verandert de bestaande bon niet. Dat verzoek telt
wel als nieuw quotumverzoek: dit is expliciet nog geen idempotente brokerreplay.

**Bewijs:** vier echte PostgreSQL-proeven slagen, de twee concurrentieproeven
uit §69 plus beide nieuwe crashproeven. Er is niet alleen een fout gegooid of
een rollback nagebootst: het kindproces sterft op de SQL-grens. De nieuwe
proeven staan in de bestaande PostgreSQL-toetslijst en duurzaamheidscontrole.
De fixture ruimt haar eigen testdatabases op; gerichte diffcontrole slaagt.

**Open:** gebruikersbevestiging en replay van dezelfde zakelijke ontvangst,
productiebedrading en volledige kwalificatie blijven noodzakelijk. Deze
opslagproeven gebruiken vooraf ingerichte plannen en maken dus geen aanspraak
op bewezen publieke plan-/bevestigingsbediening. Geen uitrol of statusverhoging.

## 71. Vervolg — één gedeelde menselijke bevestigingscontrole

De bestaande WorkOS-uitvoeringsroute gebruikt `handeling-bevestiging` voor de
bevestigingsbeslissing. Dezelfde domeinregel is daarmee beschikbaar voor de
zakelijke adapter, zonder de HTTP-route intern aan te roepen of een tweede
bevestigingsmodel te bouwen. De controle muteert niets; de commitbezitter
verbruikt ongeldige plannen uitsluitend wanneer dat expliciet wordt gevraagd.

De controle bindt het oorspronkelijke opgeslagen plan aan de actuele actor,
werkruimte, rechten en alleen-lezenstatus. Zij accepteert alleen de echte
bevestigingstekst, vergelijkt via de bestaande veilige vergelijker en weigert
onbekende/geërfde werkwoorden. Verlopen, onleesbare en toekomstige plantijden
geven geen blijvend uitvoerrecht. De bestaande route bewaart haar eenmalige
uitvoering, actiebon en commitgrens.

**Bewijs:** 23 gerichte proeven slagen: vijf nieuwe bevestigingsproeven, tien
bestaande echte HTTP-commandoproeven, vijf domeinafrondingsproeven en drie
opslag-/herstartproeven. De nieuwe beslisproeven bewijzen ook dat de controle
zelf niets verbruikt of schrijft. Gerichte diffcontrole slaagt.

**Open:** de zakelijke typed-commitadapter moet deze controle nog combineren
met de bestaande brokerpreview/ontvangst, zonder twee bevestigingen of
parallelle planopslag. De PostgreSQL-proeven uit §69–70 bewijzen nog steeds
alleen de interne opslagketen. Productiebedrading en brede kwalificatie blijven
open; geen uitrol of productstatusverhoging.

## 72. Vervolg — volledige gedeelde opdrachtgrens

De bestaande HTTP-commandoroute gebruikt nu `handeling-opdracht` als ene
domeiningang voor planopzoeking, bevestiging, expliciet planverbruik,
uitvoering en actiebon. Opslag en toegang blijven bij de aanroeper. Er is geen
nieuw planregister of intern HTTP-verzoek toegevoegd. Ongeldige plan-id's
worden geweigerd voordat een plan wordt opgezocht.

De PostgreSQL-worker gebruikt nu dezelfde opdrachtgrens in plaats van direct
de afronding aan te roepen. De concurrentie- en crashproeven hebben actuele
plannen met expliciete bevestigingscodes. Een extra echte databaseproef
weigert ontbrekende bevestiging, opent een nieuwe opslaginstantie, controleert
dat plan en lege taak-/bonnenopslag intact zijn en voert daarna met de juiste
code precies eenmaal uit.

**Bewijs:** vijf PostgreSQL-proeven en achttien gerichte HTTP-, bevestigings-
en opslagproeven slagen. De ruim-quotumrace geeft nu via de gedeelde
opdrachtgrens 404 voor het verbruikte plan; zij geeft nog geen replay.
Gerichte diffcontrole slaagt. Deze stap versterkt de interne ketenproeven
uit §69–70; er is nog geen zakelijke broker-HTTP-route geactiveerd.

**Open:** één zakelijke brokerpreview met deze domeiningang verbinden, de
bijbehorende ontvangst en replay samen committen, de zakelijke context veilig
activeren en de volledige gebruikersketen kwalificeren. Geen uitrol.

## 73. Vervolg — zakelijke mutatie en Experience-ontvangst in één commit

De interne zakelijke commit kan nu de bestaande Experience-opslageigenaar
meekrijgen. Dan omvat dezelfde typed duurzame transactie `tenants`,
`werkruimtes` en `experiencePlatform`; de bestaande `metWortel`-isolatie bindt
preview, bewijs en ontvangst aan die werkkopie. Zonder die eigenaar blijft de
twee-collectievariant werken. Er is geen tweede bewijs- of ontvangstregister.

**Bewijs:** 22 gerichte proeven slagen: achttien bestaande Experience-proeven
en vier echte JSON-/SQLite-opslagproeven, met en zonder Experience-ontvangst.
Bij een fout na domeinuitvoering én bij een fout na Experience-afronding worden
alle betrokken wijzigingen teruggedraaid. Na een geslaagde commit en SIGKILL
leest een nieuw proces één taak, bon en journaalregel en, waar aangesloten,
één overeenkomstige ontvangst en integere bewijsketen. Gerichte diffcontrole
slaagt. De proef construeert zelf de preview; zij bewijst geen brokerbediening.

**Open:** PostgreSQL-kwalificatie van de drie-collectieketen, de echte zakelijke
brokerpreview, actuele autorisatie bij replay en productiebedrading blijven
noodzakelijk. De callback moet een mislukte bewijsafronding laten afbreken,
niet een domeinmutatie zonder ontvangst als resultaat accepteren. Geen uitrol.

## 74. Vervolg — drie-collectiegrens op PostgreSQL bewezen

De bestaande zakelijke PostgreSQL-worker draait nu zowel met twee collecties
als met de Experience-opslageigenaar erbij. In de tweede variant legt dezelfde
transactie tenantquotum, opdracht/actiebon/journaal en Experience-ontvangst met
bewijsketen vast. De preview is expliciete testdata, geen nieuw productregister.

**Bewijs:** alle negen echte PostgreSQL-proeven slagen: vier races (krap/ruim
quotum, met/zonder ontvangst), vier SIGKILL-proeven (vóór/ná SQL-COMMIT,
met/zonder ontvangst) en de ontbrekende-bevestigingsproef. De races wachten
op de eerste gedeelde collectiegrendel; met Experience is dat de
`experiencePlatform`-grendel. Na crash of race opent de proef een nieuwe
opslaginstantie en controleert één taak, bon en journaalregel en waar van
toepassing precies één overeenkomende ontvangst met integere bewijsketen.
Vóór commit blijft de volledige beginstand intact. Gerichte diffcontrole slaagt.

**Open:** de testworker gebruikt de echte domeinopdracht en opslageigenaar,
maar niet de publieke zakelijke broker. Een herhaald verbruikt plan wordt nog
geweigerd; autorisatie en dezelfde ontvangst bij brokerreplay, previewbinding
en productiebedrading blijven te bouwen. Geen volledige kwalificatie of uitrol.

## 75. Vervolg — gedeelde zakelijke voorstelopbouw

De bestaande WorkOS-planroute gebruikt nu `handeling-voorstel` voor de
deterministische interpretatie, rechtencontrole, planvorm en bevestigingscode.
Dezelfde ingang kan binnen de zakelijke brokercommit worden aangeroepen;
zij schrijft uitsluitend het bestaande voornemen in de gebonden werkruimte,
niet een taak, ticket of tweede planregister. De aanroeper blijft eigenaar van
opslag en de actuele toegangscontext. Regelvoorstellen blijven bij hun
bestaande domeinvoorbereider, inclusief versies en bevoegdheden.

**Bewijs:** 43 gerichte proeven slagen: drie nieuwe voorstelketenproeven, tien
bestaande commandoproeven, vijf regelprojectieproeven, drie opslagproeven,
twintig bedrijfsregelproeven en twee echte regelpublicatie-herstartproeven.
Taken en tickets blijven afwezig tot geldige bevestiging; clientnamen en
lid-id's vervangen de serveractor niet. Rechtenintrekking tussen voorstel en
uitvoering wordt geweigerd. De opzettelijke opslagfouten in de herstelproeven
leveren fouten op in plaats van vals succes. Gerichte diffcontrole slaagt.

**Open:** de broker moet deze voorstelopbouw in dezelfde drie-collectiecommit
verbinden aan zijn preview en geautoriseerde replay. Dit activeert nog geen
zakelijke intent of publieke route. Geen uitrol of productstatusverhoging.

## 76. Vervolg — zakelijke runtime-adapter bij de bestaande brokerlaag

De interne `action-workos`-adapter gebruikt de bestaande WorkOS-commandoruntime
voor voorstel en uitvoering. De domeineigenaar geeft die twee functies nu
expliciet terug; de HTTP-routes gebruiken precies dezelfde instanties. De
adapter heeft geen eigen opslag of commit en voert geen HTTP-request uit.

De adapter vraagt een door de WorkOS-poort gebonden werkcontext, dezelfde
actor, werkruimte en lidbinding en de specifieke zakelijke bevoegdheid. Het
voorgestelde domeinplan krijgt een inhoudsvingerafdruk; gewijzigde velden,
actor, handeling of samenvatting passen niet meer bij de eerdere preview.
De bestaande opdrachtgrens controleert vervolgens opnieuw rechten en code.
Het resultaat verwijst naar het WorkOS-object en zijn bestaande actiebon.

**Bewijs:** achttien gerichte proeven slagen: vijf adapterproeven, drie
voorstelketenproeven en tien bestaande HTTP-commandoproeven. De adapter
weigert privécontexten, vreemde bindingen, ontbrekende scopes, gewijzigde
plannen, ingetrokken rechten, alleen-lezen en vervalste bevestigingscodes.
Gerichte diffcontrole slaagt.

**Open:** dit is nog geen geregistreerde publieke brokerintentie. De eerste
adapter ondersteunt de bestaande tekstcommando's voor taak en ticket; de
gestructureerde bedrijfsregelbediening blijft bij haar bestaande ingang.
Serverafgeleide contextbinding binnen de drie-collectiecommit, brokerpreview,
bevestiging, replay en productiebedrading blijven te verbinden en toetsen.
De adapter zelf vervangt nooit de menselijke bevestiging door de broker.

## 77. Vervolg — tijdelijke servergebonden zakelijke context

De bestaande contextmodule heeft een interne synchrone werkruimtebinding.
Na de WorkOS-poort kan de commitbezitter de actuele medewerker en werkruimte
voor precies haar callback binden. De context behoudt de bestaande zakelijke
context-id en krijgt alleen de zakelijke commandoscope wanneer de bestaande
commando-inventaris een handeling toestaat. Alleen-lezen geeft geen
schrijfbevoegdheid. De binding vervangt niet de account-, tenant- of rollenpoort.

Binnen die binding zijn andere gebruikers en privéwerelden niet selecteerbaar.
Na afloop is de gewone persoonlijke context terug, zonder zakelijke
actiemacht. Geneste scopes worden geweigerd; asynchrone voortzettingen zien een
gesloten context in plaats van een nog bruikbare werkruimte. De publieke
zakelijke projectiebeschrijving blijft onveranderd zonder brokeractivering.

**Bewijs:** dertig gerichte proeven slagen: vier nieuwe scopeproeven, vijf
adapterproeven, drie inventarisproeven en achttien bestaande Experience-proeven.
De echte adapter kan een servergebonden plan buiten de scope niet uitvoeren;
binnen een nieuwe geldige scope gebruikt hij dezelfde context-id en de
bestaande domeinopdracht. Gerichte diffcontrole slaagt.

**Open:** deze interne binding moet nog in de gezamenlijke productiecommit
worden gemonteerd met brokerpreview, bevestiging en geautoriseerde replay.
Er is geen publieke contextactivering of uitrol verricht.

## 78. Vervolg — één zakelijke brokerpreview, bevestiging en ontvangst

De bestaande broker heeft nu een interne zakelijke intentie en synchrone
ingangen binnen de gebonden werkruimte. De normale preview-, bevestigings- en
idempotentieregels blijven eigenaar; er is geen tweede broker of bevestiging.
Een gedeelde afrondingsfunctie maakt de ontvangst en het bewijs voor alle
adapters. Ontbreekt de zakelijke ontvangst na domeinsucces, dan volgt een harde
fout zodat de omvattende commit ook het domeineffect moet terugdraaien.

Zakelijke replay controleert de huidige medewerker, werkruimte en rechten
voordat de eerdere ontvangst zichtbaar wordt. De intentie blijft verborgen in
het publieke register. Privécontexten krijgen geen zakelijke actiemacht.

**Bewijs:** 27 gerichte proeven slagen: vijf nieuwe brokerketenproeven, vier
scopeproeven en achttien bestaande Experience-proeven. Zij bewijzen ook
planwijzigingsweigering, sleutelconflicten, ontbrekende menselijke bevestiging
en geweigerde replay na rechtenintrekking of contextwisseling.

## 79. Vervolg — interne kernelmontage en echte PostgreSQL-brokerketen

De Experience-kern monteert de zakelijke ingang via de bestaande WorkOS-eigenaar.
Die bindt onder de collectiegrendel opnieuw identiteit, actuele rollen en quotum.
Preview en uitvoering gebruiken dezelfde drie-collectiepoort voor tenants,
werkruimtes en Experience. De callback blijft synchroon en gebruikt uitsluitend
de gebonden werkkopie; de nieuwe proeven laten cachegebruik daar hard falen.
Een brokerweigering behoudt haar foutstatus in plaats van HTTP-succes te worden.

De nieuwe PostgreSQL-proeven gebruiken de echte Experience-kern, broker,
WorkOS-commandoruntime en opslagpoort. Geen handmatig samengestelde preview of
ontvangst vervangt de te bewijzen keten. Twee afzonderlijke processen wachten
aantoonbaar op dezelfde grendel en bevestigen daarna dezelfde preview: één
uitvoering en één replay, met dezelfde ontvangst. SIGKILL vlak vóór COMMIT
laat de volledige oude stand staan; SIGKILL vlak erna laat de definitieve
ontvangst via geautoriseerde replay terugkomen, zonder een tweede taak of bon.
Een geïnjecteerde fout na brokerafronding rolt alle drie de collecties terug.

**Bewijs:** 19 PostgreSQL-proeven slagen: zes nieuwe zakelijke brokerproeven,
negen eerdere werkcontextproeven en vier bestaande Experience-race-/herstelproeven.
Ook actuele rechtenintrekking en quota worden na herstart afgedwongen. De
bestaande API-requestlimiet telt preview, uitvoering en replay als verzoeken;
een uitgeput quotum geeft dus 429, zonder een eerdere ontvangst prijs te geven.
Dit wijzigt de bestaande limietsemantiek niet.

Daarnaast slagen 44 regressieproeven voor brokerbewijs, afronding,
uitvoeringsloten, intentlevensduur, handelingmeting en collectiecontext.
Gerichte diffcontrole slaagt; dit maakt de volledige repositorycontrole
of het hele afbouwprogramma niet automatisch groen.

De volledige `scripts/check.js`-ronde eindigt met 25 open problemen, onder
andere modulematen, websitedemo-/mediapoorten, routeherkenning en achterlopende
registers. De nieuwe PostgreSQL-proef staat wel in de verplichte draaier en de
duurzaamheidsuitzonderingen zijn verklaard. APPWERKT meldt daarnaast 912
vervallen bewijzen, inclusief alle 114 huidige 8/8-rijen. Deze meting is geen
reden om registers blind opnieuw groen te stempelen; herkwalificatie blijft
onderdeel van het programma.

**Open:** de ingang is intern gemonteerd, niet publiek gerouteerd of uitgerold.
De volledige nieuwe brokerketen moet nog op JSON/SQLite worden gekwalificeerd;
de eerdere drie-collectieproeven daar bewijzen niet automatisch deze montage.
Operationele metingen en schaduwbewijs moeten ná de echte buitencommit worden
aangesloten, niet voortijdig daarbinnen. Publieke bediening, andere zakelijke
handelingen en de overige onderdelen van het programma blijven open. Geen
productstatusverhoging, volledige Deep Green-claim of uitrol.

## 80. Vervolg — volledige zakelijke brokerketen op JSON en SQLite

De PostgreSQL-opstelling en de lokale opslagproeven gebruiken nu dezelfde
echte Experience-kernelmontage, WorkOS-runtime en productie-identiteitspoort.
De opslagdriver verschilt; de brokerpreview of ontvangst wordt nergens in de
nieuwe proeven handmatig vervangen. Cachelezingen binnen de zakelijke callback
blijven verboden en veroorzaken een fout in de opstelling.

Per opslagvorm draaien vijf afzonderlijke processen: preview vastleggen en
hard stoppen; preview herladen, ontbrekende bevestiging weigeren en een fout
na brokerafronding injecteren, daarna onmiddellijk hard stoppen; de teruggerolde
schijfstand controleren en uitvoeren; de ontvangst na harde herstart herhalen
en rechten intrekken; vervolgens ook de opgeslagen intrekking na herstart
controleren. De terugrol wordt dus gecontroleerd voordat een latere succesvolle
commit eventuele halve writes kan verhullen. Taak, actiebon en bewijsketen
blijven enkelvoudig en onderling gekoppeld; replay geeft dezelfde ontvangst.

**Bewijs:** beide nieuwe opslagproeven slagen, evenals de vier eerdere
zakelijke opslagproeven. Met de bestaande broker- en platformproeven slagen
29 gerichte proeven. De zes PostgreSQL-brokerproeven blijven groen na het delen
van de testopstelling. Dit bewijst deze interne keten, niet alle opslagacties
of willekeurige gelijktijdige JSON-processen.

## 81. Vervolg — zakelijke observatie na de echte buitencommit

De zakelijke runtime hergebruikt de bestaande brokerwaarnemers en timer.
De timer omvat het wachten op de opslagpoort; succesmeting en schaduwbewijs
volgen pas nadat de buitencommit daadwerkelijk is teruggekeerd. De beperkte
previewverwijzing wordt binnen de geïsoleerde scope vastgehouden zonder
bevestigingscode, vrije bedoeling of overige planparameters. De uitvoerings-
waarneming gebruikt de bestaande hashing van de idempotencysleutel.

Een commitfout na de brokercallback geeft alleen een foutmeting, nooit een
succeswaarneming. Replay telt als herhaling en maakt geen tweede uitvoerings-
waarneming. Weigeringen blijven weigeringen; defecte schaduwtelemetrie verandert
een bevestigde opslaguitkomst niet. Dit is best-effort operationele telemetrie:
een crash tussen commit en waarneming kan die waarneming missen. De duurzame
ontvangst en het gekoppelde zakelijke bewijs blijven de gezaghebbende bron.

**Bewijs:** zes nieuwe observatieproeven controleren de grens met een
uitgestelde buitencommit, commitfout, replay, rechtenweigering en defecte meters.
Samen met de lokale herstart-, platform- en bestaande brokerbewijsproeven
slagen 28 proeven. De zes echte PostgreSQL-brokerproeven slagen opnieuw met de
nieuwe observatieaansluiting. Gerichte diffcontrole slaagt.

**Open:** publieke routing en bediening ontbreken nog; de zakelijke intentie
blijft intern. Andere domeinhandelingen, alle overige programmapakketten en
de brede repository-/releasekwalificatie zijn daarmee niet afgerond. De
25 open punten en verouderde bewijzen uit §79 zijn niet opnieuw groen verklaard.
Geen productie-uitrol of statusverhoging.

Voor publieke activering moet ook de bestaande algemene bewijslezing worden
begrensd: `/api/experience/evidence` leest nu per persoonlijke actor, zonder
actuele werkruimtepoort. Een geautoriseerde zakelijke replay alleen bewijst
daarom nog niet dat alle leesingangen na rechtenintrekking dicht zijn. De
zakelijke bewijsinzage en de persoonlijke bewijsketen moeten vóór routing
expliciet worden gescheiden of contextueel geautoriseerd, met behoud van
controleerbare ketenintegriteit. De bestaande WorkOS-commandobalk blijft de
bedieningsplek; geen parallel commandoscherm toevoegen.

## 82. Vervolg — persoonlijke en zakelijke bewijsinzage begrensd

De bestaande persoonlijke bewijsingang sluit zakelijke WorkOS-intenties,
runtimes, actiebonnen en commandopolicies nu uit. De selectie gebeurt vóór de
limiet, zodat veel zakelijke regels oudere persoonlijke regels niet wegdrukken.
Een persoonlijke handeling in de wereld WorkOS blijft persoonlijk; alleen de
wereldnaam of een objectdomein is geen bewijs van een bedrijfscontext.

De interne zakelijke bewijslezing gaat door dezelfde actuele identiteit-,
tenant-, rollen- en quotumpoort als de zakelijke broker. Zij selecteert alleen
de eigen actor, werkruimte, medewerker en nog toegestane handeling. Alleen-lezen,
een andere context of ingetrokken rechten levert geen zakelijke inhoud op.
De persoonlijke ingang is geen omweg om die inhoud alsnog op te halen.

De append-only bronketen wordt niet herschreven. Bij een selectie geeft het
antwoord expliciet aan dat de bronketen door de server gecontroleerd is, maar
de selectie geen complete, zelfstandig verifieerbare ketenexport is. Verborgen
inhoud, aantallen en het keteneinde worden niet als metadata meegestuurd.
Het bestaande scherm maakt dat onderscheid in zijn bewijslabel. Een ongeldige
bron levert geen inhoud op, ook niet wanneer een veranderd zakelijk label
anders persoonlijk zou lijken; de interface houdt de controlemelding zichtbaar.

Bij deze verificatie is ook een bestaande integriteitsleemte gesloten: de
berekende laatste hash wordt vergeleken met het opgeslagen actor-keteneinde.
Het verdwijnen van de laatste of alle regels wordt nu afgekeurd wanneer dat
opgeslagen einde nog bestaat. Dit is consistentiecontrole, geen nieuwe claim
van onafhankelijke ondertekening of bescherming tegen volledige opslagvervalsing.

**Bewijs:** zeven nieuwe selectie-/integriteitsproeven slagen. De uitgebreide
JSON/SQLite-herstartproeven bewijzen ook zakelijke inzage vóór en weigering ná
opgeslagen rechtenintrekking. De zes PostgreSQL-brokerproeven bevatten dezelfde
inzagecontrole. Een gecombineerde regressieronde met persoonlijke HTTP-ketens,
harde herstarts, afronding en observatie slaagt voor 47 proeven; na de expliciete
uitzondering voor persoonlijke WorkOS-objecten slagen de 27 betrokken selectie-,
platform- en lokale herstartproeven opnieuw. Gerichte diff- en syntaxcontrole
slagen. Het aangepaste bewijslabel is nog niet visueel in een browser gekeurd.

**Open:** zakelijke preview, uitvoering en bewijslezing zijn nog niet publiek
gerouteerd. De volgende stap blijft integratie in de bestaande routes en
WorkOS-commandobalk, met één bevestiging, expliciete werkruimtekeuze en veilige
herhaling bij een onzekere uitkomst. Geen productie-uitrol of statusverhoging.

## 83. Vervolg — zakelijke keten op de bestaande HTTP-ingangen

De bestaande Experience-routes voor preview, uitvoering en bewijs kiezen bij
een expliciet werkruimteveld de zakelijke kernelmontage. Er zijn geen nieuwe
parallelle API-paden toegevoegd. Een zakelijke preview zonder werkruimte wordt
expliciet geweigerd; een lege of vreemde werkruimte valt niet terug op de
persoonlijke broker. De wereld moet WorkOS zijn wanneer zij is meegegeven.
De algemene bewijsroute zonder werkruimte blijft uitsluitend persoonlijk.

De zakelijke HTTP-ingang vereist de actuele sessieresolver uit de bestaande
auth-middleware. De zakelijke commit gebruikt dezelfde resolver vóór en ná
wachten op de collectiegrendel, naast de bestaande account-, tenant- en
rollencontrole. Een ingetrokken sessie die al op opslag wacht, kan dus niet
alsnog uitvoeren omdat het oorspronkelijke accountobject nog actief lijkt.
De bestaande resolvernaam `documentAuthority` wordt hergebruikt; er is geen
tweede sessieoplosser of nieuw tokenstelsel gebouwd.

Een opslagfout levert een niet-bevestigde uitkomst zonder interne fouttekst op.
Er is geen terugval naar de oude bedrijfsroute. De aanroeper kan dezelfde
eerder bevestigde opdracht met dezelfde idempotencysleutel herhalen. Alle
zakelijke antwoorden verbieden caching.

**Bewijs:** drie nieuwe echte HTTP/PostgreSQL-proeven slagen: volledige
preview/bevestiging/replay/bewijsinzage met toegangsweigeringen; opslagfout en
veilig opnieuw aanbieden; en sessie-intrekking terwijl het HTTP-verzoek
aantoonbaar op de PostgreSQL-grendel wacht. De laatstgenoemde proef behoudt
alleen het quotum van de preview en maakt geen taak, bon of bewijs. De
sessie-uitgifte in deze opstelling is een expliciete fixture: dit is geen
volledige login-/passkeykwalificatie. Samen met de zes bestaande zakelijke
PostgreSQL-proeven slagen negen tests. Vijftien persoonlijke HTTP/herstart- en
werkcontextregressies plus twaalf lokale opslag-/observatieproeven slagen.
Gerichte diffcontrole slaagt.

**Open:** de bestaande WorkOS-commandobalk moet deze route nog kiezen op een
serverafgeleid transportbesluit, met één preview, één bevestiging en dezelfde
sleutel bij handmatig hervatten. Een lokale legacy-omgeving mag herkenbaar
blijven bestaan, maar nooit als automatische uitwijk na een zakelijke fout.
De zakelijke intentie blijft buiten de persoonlijke intentcatalogus. Volledige
productie-login-, browser- en releasekwalificatie en overige domeinuitbreiding
blijven open. Geen uitrol of productstatusverhoging.

## 84. Vervolg — bestaande commandobalk kiest het zakelijke transport

Het startbeeld geeft het transportbesluit uit de servermontage mee: de
productie-identiteit kiest Experience, de expliciete lokale identiteit legacy.
Een ontbrekend of onbekend besluit blokkeert uitvoering. Alleen een actueel,
volledig startantwoord kan dat besluit in de bestaande commandobalk laden.
Een sessiewisseling wist het besluit. Er is geen tweede commandoscherm gebouwd.

De zakelijke balk vraagt eerst een brokerpreview en voert uitsluitend na de
zichtbare bevestiging uit. Eén cryptografisch willekeurige sleutel blijft bij
dezelfde opdracht. Bij een verloren of niet-bevestigd uitvoeringsantwoord kan
de gebruiker handmatig dezelfde opdracht controleren en hervatten; er komt
geen nieuwe sleutel en geen legacy-uitwijk. Een nieuwe opdracht, sessie of
transportkeuze maakt oude bevestigingsknoppen en late resultaten ongeldig.
Alleen expliciet niet-herkende invoer gaat door naar de bestaande zoekfunctie.
Rechtenweigeringen op de zakelijke broker sluiten niet de gehele sessie.

**Bewijs:** 40 gerichte adapter-, commandobalk-, start- en sessieregressies
slagen. De bestaande echte browserproef slaagt zonder skips voor zoeken,
rolafhankelijke resultaten en behoud van de sessie bij rechtenweigering.
Deze browserproef gebruikt de lokale legacy-omgeving; zij bewijst niet de
nieuwe productie-uitvoering. De negen echte zakelijke HTTP/PostgreSQL-proeven
slagen opnieuw. Gerichte diffcontrole slaagt. De nieuwe bediening is daarnaast
met echte clientscripts in een VM getest op preview, dubbele klik, verloren
antwoord, identieke hervatsleutel en contextwisseling.

**Open:** volledige productie-login en zakelijke browserbediening in één
opstelling, paginaherstel na het sluiten van een onzekere opdracht, bredere
domeindekking en releasekwalificatie. De legacy-route blijft een bestaande
domeiningang; dit is geen claim dat alle oudere clients gemigreerd zijn.
Geen uitrol, APPWERKT-bewijsverversing of productstatusverhoging.

## 85. Vervolg — volledige productiebediening en transportcachegrens

Een nieuwe browserproef start de volledige server met `NODE_ENV=production`
en een geïsoleerde PostgreSQL-database. Account en werkruimte worden via echte
API's aangemaakt; de bestaande WorkOS-pagina en scripts worden ongewijzigd
geladen. De proef bevestigt een taak, laat het antwoord pas na succesvolle
serververwerking verloren gaan en hervat met exact dezelfde opdracht. Er
blijven één taak en één Experience-bewijsregel. Na rechtenintrekking via de
echte rollenroute wordt hetzelfde verzoek geweigerd zonder de oude actiebon.

Deze bredere opstelling vond twee fouten die de losse brokerproeven niet
konden vinden:

* De algemene transportcache gaf het eerste antwoord terug voordat de broker
  opnieuw autoriseerde. `/api/experience/intent/execute` staat nu in de
  bestaande gedeelde ontvangst-uitzondering voor alle drie de caches. De
  broker blijft de eigenaar van herhaling; geen tweede hersteladministratie.
* Lezen van een lege werkruimte maakte lege collecties en een indienst-dossier
  aan. De PostgreSQL-opslagpoort blokkeerde dit terecht als onbevestigde
  mutatie. Startbronnen, project-/taaklezing, tenantopzoeking en documentbron
  lezen nu zonder zulke aanmaak. Ook de communicatieleeskant gebruikt de
  bestaande niet-scheppende collectie-ingang. Schrijvers behouden hun eigen
  aanmaak- en opslagweg; de opslagpoort is niet afgezwakt.

**Bewijs:** de nieuwe productie-browserproef slaagt zonder skips, inclusief
controle dat tijdens de paginaflow geen API-5xx voorkomt. Twee extra proeven
bewaken actuele autorisatie door de drie transportcaches, met en zonder
expliciete header. De gezamenlijke communicatie-, transport-, tenant- en
startbronronde slaagt voor 74 tests. Een bredere bedrijfsronde geeft 35 van
36 groen: `bedrijfkern.test.js` verwacht nog de snelle actie `Incident melden`,
terwijl het huidige register `Issue melden` levert. Die afwijking is niet
weggepoetst of als groen geregistreerd. Gerichte diffcontrole slaagt.

**Bewijsgrenzen:** de accountregistratie is echt, maar de login-UI en passkey-
ceremonie worden in deze nieuwe proef niet doorlopen. HTTPS wordt door de
testproxy nagebootst. Mail, media en externe auditankers hebben expliciete
testconfiguraties; live bezorging, S3 en externe verankering worden hiermee
niet bewezen. De productiestartcontroles blijven actief. De proef maakt dus
geen uitspraak over volledige go-live-gereedheid.

**Open:** login-/passkeyintegratie in deze werkflow, herstel over paginasluiting,
verdere leesroutes op lege en gevulde werkruimtes, de genoemde domeintest,
brede releasekwalificatie en het overige programma. Geen uitrol of statusverhoging.

## 86. Vervolg — startbronnen als aantoonbare leesoperatie

De volledige bestaande bedrijfsmontering wordt nu ook rechtstreeks getoetst
met bewaakte werkruimteobjecten. Iedere schrijfpoging vanuit een startbron
wordt vastgelegd en afgekeurd, ook wanneer de startassembler de gegooide fout
zou opvangen. Zowel de lege werkruimte als een project zonder taken blijft
ongewijzigd; de verwachte tellingen en onboardingstand worden wel geleverd.

De indienst-route vraagt bij alleen kijken geen opslag meer. Een menselijke
onboardingstap maakt nog steeds het bestaande dossier aan en bewaart naam,
tijd en notitie. Een aanvullende proef leest vóór en na zo'n stap, controleert
het aantal opslagaanroepen en weigert een dubbele bevestiging. De beschrijving
bij de module maakt nu hetzelfde onderscheid tussen vluchtige stand en dossier.

De in §85 genoemde bedrijfsregressie is onderzocht en gecorrigeerd: de oude
test verwachtte de vervangen incident-ingang en vermeldingen van bronnen
waarvoor de gebruiker geen rechten heeft. Hij controleert nu de concrete
bestaande issue-route, de personeelsrechtenfilter en het ontbreken van zulke
onbevoegde bronvermeldingen. De productiecode is niet teruggezet naar die oude
verwachting; aparte schermingang- en bronweigeringstests bewaken de bedoeling.

**Bewijs:** de brede bedrijfsronde inclusief startacties en de twee gezamenlijke
leesproeven slaagt voor 39 tests. Daarna slaagt de uitgebreide leeszuiverheids-
ronde voor drie tests, inclusief opslaan van een mensenstap. Gerichte diffcontrole
slaagt. Dit is geen volledige toets van alle zakelijke leesroutes of gevulde
domeincombinaties. Paginaherstel, login-/passkeyintegratie en de overige fasen
blijven open; geen productstatusverhoging of uitrol.

## 87. Vervolg — handmatig commandobalkherstel na verversen

De bestaande WorkOS-brokeradapter bewaart vlak vóór een bevestigde uitvoering
een minimale herstelverwijzing in het tabgebonden sessionStorage: versie,
serverafgeleid context-id, preview-id en dezelfde idempotentiesleutel. Er staat
geen opdrachttekst, accounttoken, naam of bedrijfsdossier in die verwijzing.
Zonder beschikbaar herstelgeheugen verstuurt de adapter geen uitvoering.

Na verversen wordt alleen een herstelbediening klaargezet. De Edge opent niet
automatisch en verstuurt ook geen opdracht. Bij het openen van de bestaande
commandobediening blijft een onbesliste opdracht beschikbaar in plaats van
stilzwijgend een nieuwe preview aan te maken. Handmatig hervatten gaat door
dezelfde serverbroker met de oorspronkelijke sleutel en actuele rechten.
Een startverversing of opnieuw openen vervangt geen lopende uitvoeringsknop.

Een bevestigd succes wist de verwijzing; een zakelijke weigering biedt bewust
sluiten aan, met de waarschuwing eerst het dossier te controleren. Een sessie-
of contextwisseling en een beschadigde verwijzing geven geen herstel naar een
ander account of andere werkruimte. De verwijzing verleent zelf geen toegang:
de server blijft preview, identiteit, rechten en ontvangst controleren.

**Bewijs:** 32 gerichte commandobalk-, context-, start- en sessieregressies
slagen. De productie-browserproef met geïsoleerde PostgreSQL gebruikt nu een
echte paginaverversing nadat het antwoord op een gecommitteerde taak verloren
gaat. Daarna volgt handmatig dezelfde uitvoering, één taak, één bewijs en een
weigering na rechtenintrekking. De proef controleert bovendien dat de balk
gesloten blijft en de verwijzing na succes is verwijderd.

**Grenzen:** dit is tabgebonden herstel over verversen, geen cross-device
herstel, geen blijvende wachtrij en geen garantie na sluiten van de browser.
Er is één open verwijzing per tab; contextwisseling bewaart geen historische
wachtrij. De servertermijnen blijven gelden; de client verlengt geen preview
en geeft een verlopen of geweigerde opdracht geen nieuwe sleutel. De login-UI,
externe infrastructuur en brede programma-kwalificatie uit §85 blijven open.
Geen productstatusverhoging of uitrol.

## 88. Vervolg — passkeytoegang gekoppeld aan de zakelijke uitvoering

De productie-browserproef registreert nu een passkey via het bestaande
passkeyscherm, inclusief de vereiste wachtwoordherbevestiging. Daarna wordt
het oorspronkelijke accounttoken uit de browser verwijderd. De gewone app-
ingang verkrijgt via WebAuthn een nieuwe sessie; precies die sessie opent de
werkruimte, bevestigt de opdracht en hervat na het verloren antwoord en de
paginaverversing. Geen geïnjecteerd werkruimtetoken vervangt deze inlog.

Deze bredere keten vond drie werkelijke opslagpoortfouten: de passkeylijst
maakte een lege historie aan, de vakbewijslezing een lege collectie en de
Rahul-profielroute lege geheugen- en zorgcollecties. Lezen van lege profielen
schept die nu niet meer. Een nieuw seintje maakt nog steeds zijn deduplicatie-
geheugen aan en bewaart de melding; herlezen van hetzelfde seintje schrijft
niets. Verwijderen van een passkey bewaart de verwijderhistorie. Indienen van
een vakbewijs en de bestaande concern-/kluisverhuizingen behouden hun eigen
opslagweg. Er is geen extra save aan een lege leesroute toegevoegd en de
PostgreSQL-opslagpoort is niet afgezwakt.

**Bewijs:** de productie-browserketen slaagt zonder API-5xx en bewijst een
nieuwe passkeysessie, één opdracht/bewijs na herstel en weigering na
rechtenintrekking. Daarnaast slagen 23 gerichte profiel-/WebAuthn-proeven en
45 bestaande serverregressies voor passkeys, vakbewijzen, gastzorg en Rahul.
Daaronder blijven de kluisscheiding, menselijke aftekening, toestemmingsgrens,
anti-enumeratie, echte ondertekening en eenmalige seintjes gecontroleerd.

**Grenzen:** het toestel is een virtuele Chromium-authenticator. Fysieke
apparaten, Safari, synchronisatie van passkeys en sleutelverlies zijn hiermee
niet integraal gekwalificeerd. De accountintake en eerste werkruimte worden
nog via echte API's ingericht, niet via de registratieschermen. De externe
mail-, TLS-, media- en ankergrenzen uit §85 blijven bestaan. Dit sluit het
passkey-inlogpunt voor deze ene zakelijke browserketen, niet de volledige
identiteits- of programma-afbouw. Geen productstatusverhoging of uitrol.

## 89. Vervolg — verval is een uitvoeringsgrens, geen verlies van ontvangst

De gedeelde Experience-broker weigert nu ook een onleesbare vervaldatum of
onleesbare brokertijd. Voorheen liet de vergelijking met `NaN` zo'n datum
door. De controle staat zowel vóór uitvoering als bij het herlezen binnen
de commit; een beschadigde termijn levert geen tijdelijke bevoegdheid op.
De bestaande code `PREVIEW_EXPIRED` blijft de gesloten uitkomst.

Een reeds vastgelegde ontvangst is iets anders dan een nog uit te voeren
preview. Handmatig herstel met dezelfde sleutel blijft de bestaande ontvangst
ophalen wanneer de preview verlopen of opgeruimd is. Actuele werkruimterechten
blijven verplicht en er ontstaat geen tweede taak, bon of bewijs. De client
vervangt hiervoor geen sleutel en verlengt geen bevestigingstermijn.

**Bewijs:** acht zakelijke brokertests bewaken onder meer verlopen, ontbrekende
en onleesbare termijnen, een onleesbare klok, herstel na previewopruiming en
weigering na rechtenintrekking. De gezamenlijke persoonlijke/zakelijke
platform- en netwerkronde slaagt voor 38 tests. Tien echte HTTP/PostgreSQL-
proeven slagen, inclusief duurzaam previewverval en herstel na het verwijderen
van de preview. De bestaande commit-, concurrentie- en procesuitvalproeven
blijven daarbij groen. Een aanvullende bewijs-/uitvoeringsronde slaagt voor
67 tests; dat is geen claim van volledige bedrijfs- of releasekwalificatie.

De opslagintegriteit, klokbron en productieconfiguratie blijven afzonderlijke
verantwoordelijkheden; deze weigering herstelt geen beschadigde database en
bewijst geen klokbeveiliging. De overige domeinen, apparaten en externe
vrijgavevoorwaarden blijven open. Geen statusverhoging of uitrol.

## 90. Vervolg — Studio-regels aansluiten op de zakelijke broker

De bestaande interne WorkOS-intentie accepteert nu twee strikt gescheiden
invoervormen: een tekstuele bedoeling óf een regelvoorstel met actuele
regelversie. Gemengde invoer en extra buitenvelden worden geweigerd. De
bestaande regelvoorbereider blijft eigenaar van veldvalidatie, beleidsversie
en persoonlijk beheerrecht; dezelfde domeinschrijver bewaart de regel.
Er is geen algemene uitvoertaal of nieuwe regeladministratie toegevoegd.

Studio behoudt zijn vergelijking en versieherstel. Bij het servergekozen
Experience-transport opent voorbereiden de bestaande Rahul-bevestiging.
Uitvoeren stuurt uitsluitend preview-id, bevestiging en idempotentiesleutel,
niet opnieuw bewerkbare regelinhoud. Het bestaande tabherstel geldt ook voor
dit voorstel. Expliciete lokale legacy-bediening blijft bestaan; ontbrekend
transport wordt niet stilzwijgend als legacy behandeld. De regel-leesroute
maakt bovendien geen lege collectie meer aan.

**Huidige bewijsstand:** 25 gerichte adapter-, broker- en browserlogicaproeven
slagen. De bestaande lokale Studio-browserproef slaagt inclusief versieconflict
en historieherstel. Een eerste afzonderlijke PostgreSQL-regelproef slaagde
voor gezamenlijke rollback, publicatie, herhaling, oude versie en ingetrokken
rechten. Daarna is die proef uitgebreid met de werkelijke drempelselector en
beleidswijziging tussen preview en uitvoering; kwalificatie daarvan is nog
niet afgerond. De nieuwe proef staat in de bestaande PostgreSQL-testlijst.

Een gezamenlijke PostgreSQL-ronde eindigde met vijf geslaagde en zes door
timeout afgebroken proeven. De uitgebreidere productie-browserketen liep al
bij passkeyregistratie in een timeout, vóór Studio. Dit is geen groen bewijs
voor de nieuwe productieketen. Er is gelijktijdige zware lokale browserbelasting
waargenomen, maar die observatie vervangt geen geslaagde hertoets en bewijst
niet op zichzelf de volledige oorzaak. Geen timeouts versoepeld, productstatus
verhoogd of uitrol uitgevoerd. Afzonderlijke hertoetsen blijven vereist.
Ook de daaropvolgende afzonderlijke uitgebreide regelproef eindigde in een
timeout. Het proces is beëindigd; er is geen nog lopende kwalificatieronde.

## 91. Hertoets Studio — versieconflict en volledige schermketen

De afzonderlijke PostgreSQL-proef onderscheidt nu database-inrichting (maximaal
90 seconden) van de bedrijfsworkflow (ongewijzigd maximaal 30 seconden).
Dit wijzigt het testbudget voor inrichting, niet de prestatie-eis voor het
product. Fasediagnostiek legde vervolgens een echte fout bloot: een geweigerde
regelpublicatie zonder resultaatverwijzing zette `undefined` in de actiebon.
De strikte collectiecontrole weigerde dat terecht. De bestaande afronding
legt een ontbrekend resultaat en journaalreferentie nu expliciet als `null`
vast; de opslagcontrole blijft ongewijzigd.

De uitgebreide PostgreSQL-proef slaagt, ook na toevoeging van een expliciete
controle op de mislukte actiebon. Publicatie, gezamenlijke rollback, herhaling,
actuele drempelselectie, tussentijdse beleidswijziging en ingetrokken rechten
zijn geraakt. Een conflict overschrijft geen gewijzigd beleid en maakt geen
succesbewijs. Daarnaast slagen 21 afrondings-/commandoproeven en 16 bestaande
regel-, bon- en commitregressies.

De productie-browserketen bereikte daarna Studio maar zakte terecht op twee
API-500's: service-inzage en het veiligheidsbeeld creëerden lege collecties
zonder opslagbevestiging. Service gebruikt nu zijn bestaande leesingang;
het eigen veiligheidsopslagcontract heeft een expliciete `kijk` naast `tak`.
De betrokken beeldlezers creëren geen dossiers meer. Werkelijke servicezaken,
veiligheidsinstellingen en het bestaande aflopen van rust blijven schrijven
via hun bestaande eigenaar en opslagbevestiging.

Na herstel slaagt de volledige browserproef: echte WebAuthn-schermen met een
virtueel authenticatorapparaat, nieuwe passkeysessie, taakuitvoering met
verloren antwoord, verversen en handmatig herstel zonder duplicaat, Studio-
vergelijking, menselijke bevestiging, regelpublicatie, bewijsinzage en actuele
rechtenintrekking. De proef meet geen API-500's, proxyfouten of paginafouten.
Verder slagen 23 lees-/veiligheidsproeven, acht rust-/grensproeven en twintig
service-/veiligheidsregressies, inclusief het daadwerkelijk verlopen van een
wacht zonder telefoon. De rusttest gebruikt nu het echte opslagcontract in
plaats van een onvolledige mock.

Dit sluit de hier onderzochte keten, niet alle Studio-mogelijkheden of het
gehele programma. Het is lokale kwalificatie van deze gewijzigde checkout,
geen fysieke-apparaat-, externe-mail-, externe-anker- of productiebelasting-
kwalificatie. Er is niets uitgerold en geen productstatus verhoogd.

## 92. Studio-beleid doorzetten naar echte uitgavegoedkeuring

De productie-browserproef stopt niet meer na de gepubliceerde regel. Een
vervolghelper richt via echte API's twee extra accounts en toegelaten
lidmaatschappen in, met bestaande rollen. De eerste regel komt uit het
Studio-scherm; een tweede, boven €5.000 met juridisch recht, uit dezelfde
versiegebonden broker met expliciete bevestiging. Daarna worden vier echte
uitgaven gemaakt: €500, €500,01, €5.000 en €5.000,01.

De proef controleert de berekende eisen en stand via de domeinroutes. Elke
uitgave houdt haar financiële basiseis; boven €5.000 komt juridisch erbij.
De indiener kan zichzelf niet goedkeuren. Een directielid met beide rechten
kan niet beide goedkeuringen leveren; een afzonderlijke jurist sluit de extra
eis. Een persoonlijke tekenlimiet van €5.000 weigert €5.000,01, en de betrokken
goedkeurder mag zijn eigen limiet niet verhogen. Een andere bevoegde beheerder
kan die wijziging wel doen, waarna de bestaande goedkeurroute opnieuw toetst.
De proef gebruikt concrete bestaande rechten: dit bewijst geen exclusieve
CFO- of eigenaarstoewijzing en geen volledige workflowbuilder.

**Betaalgrens:** de eerste uitbreiding verwachtte een domein-409 bij vroegtijdig
betaald noteren, maar de werkelijke productieconfiguratie weigert al eerder
met `betalingen-uit` (503). De centrale betaalstop blijft ongewijzigd. De proef
controleert nu expliciet dat deze stop zowel vóór als na alle goedkeuringen
blijft gelden, en dat `betaald` leeg blijft. Daarmee is productiebetaling nog
niet gekwalificeerd. De afzonderlijke bestaande lokale uitgaveproeven toetsen
wel het administratieve pad zonder deze productiestop, inclusief functiescheiding,
vereist kenmerk en weigering van een tweede notitie. Dat is geen providerbewijs.

Bij de lege beginsituatie bleek de uitgavenlijst nog een lege administratie
aan te maken. De leesroute gebruikt nu de bestaande collectie zonder haar te
scheppen. Een proxy-gebaseerde regressie vangt iedere schrijfpoging af; de
productieketen begint ook met een lege lijst. De uiteindelijke uitgebreide
productie-browserproef slaagt inclusief tekenlimiet. Negen gerichte start- en
uitgaveregressies slagen eveneens. Geen statusverhoging, uitrol of versoepeling
van betaalbeleid; verdere procescompositie en externe kwalificatie blijven open.

## 93. Goedkeuringsinzage zonder verborgen schrijfhandeling

De keuringsroute vond ontbrekende objecten via schrijvende collectiegetters.
Een 404 kon daardoor toch een lege contract-, besluit- of uitgavenadministratie
aanmaken. Beide keuringsroutes zoeken nu rechtstreeks in de bestaande,
domeineigen collectie. Alleen de expliciet geregistreerde soorten zijn geldig;
prototype-eigenschappen zoals `constructor` worden met 400 geweigerd.
De daadwerkelijke goedkeuring blijft op het oorspronkelijke object schrijven.

Ook de uitleg over niet-toepasselijke regels las via een schrijvende getter
en selecteerde altijd contractregels, zelfs voor een uitgave. De route leest
nu zonder aanleg en toont uitsluitend regels van het gevraagde domein, met
de juiste benaming. De financiële basiseis blijft gelden zonder extra beleid.

Drie nieuwe gerichte proeven bewaken afwezige collecties, gesloten soortkeuze
en juiste domeinuitleg. Samen met bestaande uitgave- en regelproeven slagen
28 tests. De PostgreSQL-productie-browserketen vraagt bovendien vóór de eerste
uitgave ontbrekende keuringsobjecten op, en vergelijkt tijdens de vier
drempelketens de keuringsstand met het uitgavenoverzicht. Ook deze keten slaagt.
Dit is bewijs voor deze routes, geen platformbrede voltooiing of livevrijgave.

## 94. Documentbeslissingen binden aan beoordeelde inhoud

Voor langere bedrijfsprocessen blijft Office eigenaar van documentfasen.
Inspectie van die bestaande stap liet zien dat goedkeuren en archiveren wel
een eigenaar en menselijke bevestiging vroegen, maar niet de beoordeelde
documentversie. Een oud venster kon daardoor beslissen over nieuwere inhoud.

Openen en bewaren leveren nu een SHA-256-versie over documentidentiteit,
eigenaar, soort, titel, inhoud, fase, wijzigingstijd en beheerinstellingen.
Goedkeuren en archiveren vereisen die versie (428 bij ontbreken, 409 bij
verschil), naast de bestaande bevoegdheden en menselijke bevestiging.
De inhoudshash onderscheidt ook wijzigingen binnen dezelfde milliseconde.
Een verzoek naar dezelfde gevoelige fase omzeilt deze controles niet.
Dit is een vergelijkingstoken, geen handtekening of bewijs van juridisch
geldige ondertekening.

De bestaande Office-client stuurt de versie mee en neemt het nieuwe token
over na eigen opslag of een geslaagde faseovergang. Het statusvenster neemt
geen versie van ongeziene nieuwe inhoud over; het vraagt opnieuw openen.
Een laat antwoord bij documentwisseling wordt in die vensterroute genegeerd.
De bestaande bronbundel is opnieuw gegenereerd en de bundelcontrole slaagt.
Oude clients zonder versie mogen niet meer goedkeuren of archiveren: zij
moeten de actuele client en documentinhoud laden. Beoordeling aanvragen blijft
de bestaande niet-definitieve stap; dit is geen algemene workflow-engine.

Zestien gerichte document-/versieproeven en zeven HTTP-enterpriseproeven
slagen, inclusief weigering na wijziging en hernieuwde aanbieding zonder
goedkeuringsaudit. De bestaande Office-suite-browserproef slaagt met de
menselijke fasebediening. De identieke-tijdstempeltegenproef is een kernelproef;
de volledige meerproces-/PostgreSQL-keten en een specifieke twee-vensters-
browsertegenproef zijn hiermee nog niet bewezen. Geen productstatusverhoging
of uitrol; de duurzame procescoördinatie blijft een open werkpakket.

## 95. Twee editorvensters en zichtbare versiecontinuïteit

De bestaande Office-browserproef gebruikt nu twee echte editorvensters van
dezelfde eigenaar. Het tweede venster wijzigt en bewaart de inhoud via de UI
en biedt haar opnieuw ter beoordeling aan. Het eerste houdt de oude inhoud
zichtbaar. Goedkeuren geeft daar 409; een controle via de server toont dat er
geen goedkeuringsaudit ontstond. Alleen de status opnieuw opvragen maakt het
oude venster niet bevoegd over de nieuwe inhoud: ook de volgende poging
wordt geweigerd. Daarna wordt de inhoud bewust opnieuw geopend.

De bestaande automatische leeslus nam nieuwe inhoud over zonder het nieuwe
werkstroomtoken. Zij vergelijkt nu de inhoudsversie in plaats van alleen de
tijdstempel en neemt titel, inhoud, fase en versie samen over. Een antwoord
voor een inmiddels verlaten document, of terwijl lokaal nieuw werk ontstond,
wordt genegeerd. De bestaande bescherming bij actieve tekstinvoer blijft.

De browserproef laat vervolgens een tweede inhoudswijziging volledig zichtbaar
automatisch verversen en keurt haar daarna via de normale menselijke knop goed.
De uiteindelijke uitgebreide Office-suite slaagt; twee gerichte versietests en
de bundelcontrole slagen eveneens. Dit bewijst de beschreven tweevensterroute
met één account, niet afzonderlijke gebruikers, meerdere serverprocessen,
PostgreSQL-durability of de volledige procescoördinatie. Geen statusverhoging
of uitrol.

## 96. Herstellen blijft gebonden aan de gelezen geschiedenis

Office-herstel selecteerde een historische versie op lijstnummer. Nieuwe
opslag kan die lijst verschuiven. De bestaande eigenaar verlangt nu een
herstelVersie uit de gelezen geschiedenis, gebonden aan zowel de actuele
documentinhoud als de volledige versielijst. Ontbrekend token geeft 428,
een gewijzigde geschiedenis 409, zonder herstel of auditmutatie. Ongeldige
indexen worden niet meer afgerond of impliciet naar nul omgezet.

Alle vijf bestaande routefamilies geven hetzelfde token door. De client
bindt geschiedenis en herstel aan het geopende document, weigert herstel
bij onbewaarde lokale inhoud en neemt na succes de nieuwe werkstroomVersie
over. Herstel blijft concept, nooit een overgenomen oude goedkeuring.
Oude clients moeten de nieuwe geschiedenis laden voordat zij kunnen herstellen.

Vier gerichte kernelproeven slagen, inclusief een verschoven geschiedenis
met dezelfde actuele inhoud en tijdstempel. De zes HTTP-testsuites slagen
met 60 tests; daarna slaagt de uitgebreide enterprise-suite met acht tests,
inclusief de nieuwe echte HTTP-conflictketen. De Office-browserproef slaagt
met herstel via de UI, zichtbare herstelde inhoud, concept, nieuwe beoordeling
en menselijke goedkeuring. Deze aantallen overlappen en worden niet opgeteld.
Geen bewijs van meerdere serverprocessen, PostgreSQL-durability, juridische
ondertekening of algemene duurzame procescoördinatie. Geen statusverhoging
of uitrol.

## 97. Contractvoorwaarden behouden hun betekenis na goedkeuring

De inventarisatie voor de hiring-/contractketen vond een bestaande
integriteitsbreuk in `bedrijf/contract.js`: voorwaarden konden na een genoteerde
ondertekening worden overschreven terwijl beide verklaringen bleven staan.
De bestaande schrijver weigert nu zulke wijzigingen met 409 en
`CONTRACT_VASTGELEGD`, zonder de oorspronkelijke afspraak, ondertekeningen of
goedkeuringen te wijzigen. Dit geldt vanaf de eerste genoteerde ondertekening,
en ook voor actieve, opgezegde en verlopen legacy-records zonder tekenlijst.
Gewijzigde afspraken vragen een nieuw concept met een eigen id; de bestaande
opzegroute blijft beschikbaar. Dit nieuwe concept vervangt het oude contract
niet automatisch en er is nog geen aanvullende wijzigingsovereenkomstketen.

Bij ongetekende concepten vervallen eerdere goedkeuringen bij gewijzigde
voorwaarden, niet alleen bij een hoger bedrag. Hun registraties blijven staan
met reden en tijdstip; de gebruiker krijgt een expliciete melding. Een
ongewijzigde herhaling behoudt de goedkeuringen. De bestaande regelpoort blijft
de enige eigenaar van de actieve status en van de vereiste goedkeuringsrollen.

Vier gerichte routehandlerproeven slagen. De HTTP-suites voor bedrijfsregels,
besluitgeheugen en historische toestand slagen samen met 34 tests, inclusief
de volledige keten conceptgoedkeuring → andere prestatie bij hetzelfde bedrag
→ tekenen → wachten → twee nieuwe menselijke goedkeuringen → actief.
De bestaande signed-record-wijzigingsproef verwacht nu bewust een weigering
en bewijst dat de oorspronkelijke goedkeuringen bij het oude bedrag blijven.

Dit betreft geregistreerde verklaringen, geen gevalideerde elektronische
handtekening of juridische geldigheidsclaim. Versiebinding bij de eerste
ondertekening, crash-/meerproceskwalificatie en de algemene procescoördinatie
blijven af te bouwen. Geen productstatusverhoging of uitrol.

## 98. De eerste contractverklaring bindt aan gelezen voorwaarden

De bestaande contractenlijst levert nu de volledige geregistreerde voorwaarden
met een inhoudsversie. De tekenroute verlangt die versie: ontbreken geeft 428,
gewijzigde voorwaarden geven 409 `VERSIECONFLICT`, vóór een verklaring, audit
of opslag. De versie omvat alle door de contractschrijver beheerde voorwaarden,
niet de veranderlijke teken-/goedkeuringsadministratie. Beide partijen kunnen
daarom voor dezelfde afspraak verklaringen laten registreren. Iedere nieuwe
registratie bewaart de voorwaardenversie. Opgezegde en verlopen contracten
weigeren ook een verse tekenpoging.

De bestaande WorkOS-handeling leest de voorwaarden, toont ze in een expliciete
bevestigingsdialoog en stuurt uitsluitend die getoonde versie mee. Een verlaten
module/context wordt niet uitgevoerd; na een conflict wordt geen nieuwe versie
stilzwijgend opnieuw bevestigd. Oude API-clients zonder versie moeten eerst de
contractenlijst opnieuw lezen. De lijst maakt geen lege contractcollectie meer
aan. De tekenhandler is langs zijn domeinnaad uit de volle contractmodule
gehaald, niet als tweede tekenengine toegevoegd.

Zes gerichte tests en 28 HTTP-tests slagen. De echte WorkOS-browserproef toont
de oude voorwaarden, wijzigt tijdens de dialoog de bron via HTTP, bewijst de
409 en registreert daarna precies één verklaring bij de nieuw getoonde
voorwaarden. De eerste proef wees een niet-bestaande navigatieknop aan; de
geslaagde proef gebruikt de echte modulekeuze voor Contracten. Geen gemockte
tekenantwoorden. De jurist krijgt verwachte rechtenweigeringen op andere
modules; de contractroute blijft toegankelijk.

Het token is een vergelijking van geregistreerde voorwaarden, geen bewijs van
juridische geldigheid, identiteit van de wederpartij of onveranderlijkheid van
een extern document achter de vindplaats. Browser-/HTTP-bewijs is nog geen
meerproces-/crashkwalificatie. Hiring, duurzame procescoördinatie en gevalideerde
Sign-integratie blijven open. Geen productstatusverhoging of uitrol.

## 99. Instroom meet actuele toegang, niet het aantal opgeslagen rollen

`bedrijf/indienst.js` telde toekomstige en verlopen rollen als een voltooide
instroomstap. De stand en startbrontelling gebruiken nu `rollenVan` van de
bestaande toegangseigenaar. De toelichting noemt geldig-op-dit-moment in plaats
van alleen het aantal registraties. Dagovergangen wijzigen geen instroomdossier;
de stand wordt telkens uit de werkelijke rolvensters bepaald.

De eerste HTTP-tegenproef faalde en legde een diepere oorzaak bloot:
`bedrijf/gebeurtenis.js` nam in de vergelijking van rollen wel `tot`, maar niet
`van` mee. Alleen een startdatum wijzigen kreeg daardoor succes zonder die
wijziging vast te leggen. De bestaande gebeurtenisvergelijking omvat nu beide
grenzen; een gewijzigde startdatum wordt opgeslagen en gejournaliseerd. Een
nieuwe administratieve tijdstempel zonder gewijzigde rol of venster blijft een
no-op. Historische gebeurtenissen worden niet achteraf herschreven.

Zes gerichte tests slagen, inclusief beide inclusieve daggrenzen, de overgang
naar verlopen, intrekking, leeszuiverheid en de startdatumwijziging. Negen
bestaande gebeurtenisproeven slagen. Vijf HTTP-instroomproeven slagen: de
bestaande medewerkerssessie krijgt bij toekomstige/verlopen rollen daadwerkelijk
403 op kennisinzage, en na activering 200. De menselijke instroomstap kan deze
meting niet met een vinkje omzeilen. Geen productstatusverhoging of uitrol.

### Nog open verbindingen van de eerste People-keten

De gecontroleerde bronnen tonen verschillende bestaande eigenaren, niet één
afgeronde hiringworkflow:

| Schakel | Bestaande schrijver | Nog te verbinden bewijs |
|---|---|---|
| Sollicitatie → personeelsuitnodiging | `routes/supplier/werving/sollicitaties.js`, `maakInvite`/`neemAan` | `uitnodiging-na.js` roept de bestaande Concern-brug aan wanneer de zaak aan een entiteit hangt. Een WorkOS-contractreferentie en duurzame afronding van alle vervolgstappen ontbreken nog; zie §103 voor aannameherstel. |
| Concern-uitnodiging → dienstverband | `kern/concern/uitnodiging.js` → `employmentNieuw` | De acceptatie bewaart een employment-id, maar geeft geen WorkOS-contractreferentie mee. |
| Arbeidscontract | `bedrijf/contract.js` + regelpoort | Voorwaarden en verklaringen zijn beschermd; een vrije wederpartijnaam is geen geverifieerde koppeling aan medewerker of employment. |
| Instroomcontrole | `bedrijf/indienst.js` | Meet werkruimtelid, actuele rollen en apparatuur; drie stappen blijven expliciete menselijke verklaringen, geen Learning-/rooster-/payrollbewijzen. |

De volgende procesverbinding moet deze bronreferenties en hun tenant-/entiteit-
scope expliciet dragen en via bestaande domeinacties herstellen. Een groene
instroomkaart is niet voldoende voor een volledig dienstverband of loonrun.
Er is hier geen universele arbeidsovereenkomstplicht toegevoegd aan bestaande
toegang: mandaten, eigenaars en andere rechtmatige werkrelaties blijven hun
eigen toegangsregels volgen.

## 100. Arbeidscontract aan het bestaande werkruimtelid koppelen

De bestaande contractschrijver ondersteunt nu een expliciete `medewerkerId`
voor arbeidscontracten. De koppeling gebruikt uitsluitend een eigen lid van
de huidige werkruimte, nooit een naamvergelijking. Een ontbrekend of vreemd
lid wordt geweigerd; gesloten lidmaatschappen krijgen geen nieuwe koppeling.
Het vastleggen, wijzigen of verwijderen van de koppeling verlangt naast
contractrechten ook personeelsinzage. Ongekoppelde bestaande contracten blijven
bestaan; er wordt geen identiteit uit de vrije wederpartijnaam afgeleid.

De medewerkerreferentie behoort tot de getoonde voorwaardenversie. Een wijziging
maakt een oude tekenkeuze ongeldig en valt onder dezelfde conceptgoedkeurings-
invalidering. Na een eerste verklaring blijft ook deze referentie vaststaan.
Het WorkOS-contractformulier biedt het optionele veld; de instroomroute en
het bestaande personeelsvenster tonen alleen aantallen gekoppelde en als actief
geregistreerde contracten. Geen bedrag, voorwaarden of contracttitel in die
projectie. De koppeling wijzigt geen rol, toelating, employment of loonrecht.

Het personeelsvenster herleest bij openen in plaats van onbeperkt een oude
stand te bewaren. Wisselen of een nieuwe opening wist de vorige weergave;
late antwoorden van een verlaten venster of eerdere sessie worden genegeerd.
Dit is geen claim van directe servergestuurde intrekking van een reeds geopend
venster: de browserproef controleert intrekking bij opnieuw openen.

Elf gerichte tests en 34 HTTP-tests slagen, inclusief twee naamgenoten,
een andere werkruimte, ontbrekende personeelsinzage, verkeerde invoer, wijziging
van de koppeling en weigering van de oude tekenversie. De uitgebreide echte
browserproef maakt een gekoppeld arbeidscontract via het formulier, bewijst het
tekenconflict, toont de beperkte instroomprojectie, ververst na de tweede
verklaring en wist de weergave na ingetrokken HR-rechten. Bundelcontrole slaagt.

Nog niet afgerond: de koppeling naar Concern-employment en sollicitatiebron,
verifieerbare Sign-bewijzen, durable procescoördinatie en productie-/PostgreSQL-
kwalificatie van deze nieuwe keten. Een geregistreerde actieve contractstatus
is geen juridische geldigheidsverklaring. Geen productstatusverhoging of uitrol.

## 101. Concern-dienstverband bij het arbeidscontract herlezen

De optionele `employmentId` verwijst naar de bestaande Concern-bron. Het
dienstverband moet bij de entiteit van de werkruimte én de geverifieerde
identiteit van het gekoppelde lid horen. Een naam alleen, een mandaat, een
vreemde entiteit of een beëindigd dienstverband volstaat niet. De referentie
behoort tot de voorwaardenversie en wordt bij ondertekening opnieuw beoordeeld.

De HTTP/PostgreSQL-proef vond twee fouten: `employmentVind` ontbrak in de
expliciete domeingrens van WorkOS, en de lokale HTTP-tokenstroom kon op een
tweede worker een verouderde Concern-projectie gebruiken. De grens benoemt nu
uitsluitend deze bestaande leesfunctie. Contractwijziging en ondertekening
verversen vóór de werkpoort de requestbasis via de bestaande opslagfunctie;
onleesbare opslag geeft 503 voordat de handeling begint.

`test/werkcontract-concern-http.pg.test.js` gebruikt een eigen lege database,
twee volledige HTTP-servers en een derde proces na herstart. De proef legt een
geldige versiegebonden verklaring vast, weigert een andere persoon of entiteit
en een onbevoegd lid zonder mutatie, en weigert op worker B een eerder gelezen
tekenkeuze nadat worker A het dienstverband heeft beëindigd. Ook de herstart
weigert die keuze; rollen, contract en journaal blijven bij weigeringen gelijk.
Vier PostgreSQL-testresultaten en elf gerichte regressietests slagen.

Bewijsgrens: de HTTP-proef draait in teststand met echte accountauthenticatie
en expliciete bestaande betaalpasfixture, plus de lokale WorkOS-tokens. Zij
kwalificeert geen productie-identiteitscutover, betaling of gehele hiringketen.
Een wijziging die pas tussen bronlezing en commit arriveert is hiermee nog niet
bewezen afgevangen. Sollicitatiebron, Sign-kwalificatie, algemene duurzame
procescoördinatie en de resterende productieproeven blijven open.

## 102. Contractbesluit aan de gelezen bron binden tot de commit

De aanvullende tweewerkertest onderbreekt worker B nadat de route het actieve
dienstverband heeft gecontroleerd, maar voordat zijn echte PostgreSQL-commit
begint. Worker A beëindigt dan het dienstverband via de gewone HTTP-route.
De nulmeting gaf onterecht 200 en sloeg de handtekening toch op.

De request bewaart nu expliciet de beoordeelde Concern-bron. De gewone
requesttransactie neemt de lees- en schrijfsloten samen in vaste volgorde en
vergelijkt de beslisbron vóór enige schrijfactie. Een gewijzigde of verdwenen
bron geeft 409; het hele contractbesluit wordt teruggedraaid. De basis blijft
gedurende de route vast, ook wanneer LISTEN intussen de gedeelde cache bijwerkt.
Gewone verzoeken zonder expliciete beslisbron behouden hun bestaande gedrag.
De vergelijking geldt voor de gehele Concern-collectie: ook een andere
gelijktijdige Concern-wijziging kan daarom een nieuwe beoordeling vragen.

Dezelfde HTTP-proef veroorzaakt daarna een echte SQL-schrijffout. Die geeft
503 zonder handtekening, statuswijziging of contractjournaal. Na herstel tekent
de andere worker dezelfde voorwaarden precies eenmaal; herhaling geeft 409.
De oorspronkelijke worker wordt weer schrijfgezond en de herstartproef blijft
slagen. Zes PostgreSQL-resultaten, 21 requestcontexttests en twaalf bestaande
contracttests slagen zonder skips. De nieuwe contexttest vangt bovendien een
echte bronmutatie. Dit kwalificeert deze contractgrens op PostgreSQL; de overige
proces- en productiegrenzen uit §101 blijven open.

## 103. Een onderbroken aanname vanuit de app hervatten

De sollicitatieroute gaf eerst een eenmalige uitnodiging uit en koppelde pas
daarna het account. Na een onderbreking blokkeerde dezelfde aanname op de reeds
uitgegeven code. Een nieuwe uitnodiging draagt nu de oorspronkelijke
sollicitatie-id en het bijbehorende account. De route leest die bron uit de
opgeslagen sollicitatie; een manager kan geen andere identiteit in het verzoek
meegeven. De bestaande claimmotor hervat dezelfde personeelsplek zonder code
of pincode opnieuw te tonen. De bronreferentie blijft buiten het publieke beeld.

Een mislukte accountkoppeling wordt niet langer als aangenomen gemeld. Na een
geslaagde aanname geeft herhaling dezelfde personeelsplek terug zonder opnieuw
de aannameberichten te versturen. Intrekking, ontslag, een inactief account en
een andere sollicitatie of zaak blijven weigeringen. Een onbekende opdracht
wordt 400, geen impliciete afwijzing; een aangenomen sollicitatie terugzetten
naar afgewezen of uitgenodigd wordt 409.

De HTTP-proeven gebruiken echte accounts en afzonderlijke testopslag op SQLite
en PostgreSQL. Zij onderbreken de personeelsactivatie na de duurzame claim,
controleren de 503 en de ongewijzigde sollicitatiestatus, en hervatten in een
nieuw serverproces. Herhaling, gelijktijdige herstelverzoeken en ontslag worden
eveneens getoetst. De activatiefout wordt door een testfixture geïnjecteerd;
dit is geen bewijs van iedere mogelijke SQL-fout of ieder crashmoment.

Dit betreft nieuwe uitnodigingen met een expliciete sollicitatiebron. Oude
uitnodigingen krijgen geen gegiste bronkoppeling. De Concern-brug bestond al;
de eerdere tabel overschatte wat daar ontbrak. Deze wijziging rondt de volledige
keten naar WorkOS-contract, opleiding, rooster en loon nog niet af en maakt
de vervolgeffecten na personeelsactivatie niet tot één transactie. Geen
schermen, frontendwijzigingen, productstatusverhoging of productie-uitrol.

## 104. Het dienstverband na een onderbroken app-aanname herstellen

Voor nieuwe sollicitatiegebonden aannames bewaart de personeelsclaim vóór
activatie de bron die Concern aanwijst: zaak, account, functie, begindatum,
vestiging en werkgever. De werving bepaalt die werkgever niet zelf. Een bron
zonder werkgever blijft een expliciete bevinding; een latere koppeling of
verplaatsing van de zaak verleent geen toestemming voor een ander dienstverband.

Na teamactivatie verwerkt Concern de bron in een duurzame collectietransactie.
Het dienstverband en de verwijzing naar de personeelsuitnodiging landen samen.
Herhaling zoekt deze verwijzing ook in beëindigde arbeidsrelaties: zij maakt
geen tweede relatie en opent een beëindigde relatie nooit opnieuw. De bestaande
uitkomst reist mee onder `direct.dienstverband`; een technische storing draagt
`herstelbaar: true`, een voltooide herhaling hetzelfde `employment` en
`herhaald: true`. `beeindigd: true` meldt een eerder beëindigde relatie.
De interne bronbinding staat niet in publieke uitnodigings- of personeelsbeelden.

De HTTP-proeven onderbreken de stap na activatie en verliezen een antwoord na
de dienstverbandcommit. Nieuwe serverprocessen herstellen dezelfde aanname op
SQLite en PostgreSQL. De PostgreSQL-proef gebruikt ook twee gelijktijdige
workers en een echte SQL-trigger die de Concern-write weigert: dienstverband
en bronbewijs rollen samen terug, waarna een andere worker de stap afmaakt.
De bron- en bevoegdheidsgrenzen en beëindiging blijven onderdeel van de toets.
De lege lezing van `Mijn werk` maakt daarbij geen employment-collectie meer aan;
zij veranderde eerder gegevens zonder opslagbevestiging op PostgreSQL.

Dit herstelt het dienstverband bij herhalen van de bestaande aannameopdracht;
er is geen automatische achtergrondherstelwerker toegevoegd. Oude claims en
los uitgegeven uitnodigingen worden niet achteraf van een werkgever voorzien.
Teamactivatie, sollicitatiestatus en meldingen vormen nog geen gezamenlijke
transactie; verloren meldingen zijn hiermee niet afgedekt. De resterende keten
naar contract, opleiding, rooster en loon blijft afzonderlijk te kwalificeren.
APPWERKT blijft het opleverregister: deze proeven verhogen geen productstatus.

## 105. Intrekking tijdens dienstverbandherstel respecteren

Tussen de laatste personeelsclaimcontrole en de Concern-commit zat nog een
onderbreekbaar moment. Een andere worker kon de medewerker daar verwijderen
en de uitnodiging intrekken, terwijl de lopende aanname daarna alsnog een
dienstverband vastlegde. De aanname neemt nu `concern` en `staffInvites` samen
onder het bestaande getypeerde collectieslot. Werving controleert haar eigen
bron binnen die transactie; Concern blijft eigenaar van de arbeidsrelatie.
Er komt geen tweede rechtenmodel of opslagverzameling bij.

De toets vereist de oorspronkelijke persoon, personeelsplek, rol en
werkgeverbron, een voltooide geactiveerde claim en een nog geldige toegang.
Zonder broncontrole wordt geen arbeidsrelatie toegevoegd. Een intrekking is
een definitieve weigering met reden, geen technische storing met automatisch
hersteladvies. De bestaande herhaling na opslagfalen of verloren antwoord
blijft werken zolang die bron nog geldig is.

De HTTP-proef bewaart eerst de personeelsplek en pauzeert het aannameherstel
vóór de Concern-commit. Zowel personeelsverwijdering als de route voor het
intrekken van een uitnodiging worden getoetst; op PostgreSQL trekt een tweede
serverproces de claim in. Daarna wordt de eerste aanname vrijgegeven en
moet het arbeidsverleden leeg blijven. De proef controleert ook dat de
personeelsplek uit blijft en een volgende aannamepoging wordt geweigerd.
De testomgeving gebruikt de asynchrone accountspiegel en wacht expliciet tot
beide workers de personeelswijziging zien. De Concern- en claimtransactie
gebruikt echte PostgreSQL; de proef kwalificeert de productie-accountcommit
niet opnieuw.

De volgorde van de databasecommits bepaalt de grens. Een arbeidsrelatie die
al vóór intrekking is vastgelegd, blijft een bestaand feit; teamverwijdering
beëindigt die juridische relatie niet vanzelf. Dat besluit blijft bij de
bestaande Concern-route. Dit bewijst de intrekkingsroute van werving, niet alle
mogelijke accountuitschakelingen of de gehele offboardingketen. De grenzen
van §104 en het opleverregister APPWERKT blijven gelden.

## 106. Personeelsclaim en productie-accountcommit samen bevestigen

De productie-accountlaag houdt wijzigingen eerst in een verzoekgebonden
werkkopie. De eerdere aannameproeven gebruikten de asynchrone testspiegel en
zagen daardoor een werkelijke fout niet: een personeelsclaim en dienstverband
konden al in PostgreSQL staan terwijl de accountactivering pas bij het
HTTP-antwoord werd geweigerd. Herhalen liep daarna vast op de claim.

De uitnodigingsmotor vraagt nu expliciet om de open accountdeelnemers in haar
duurzame collectiecommit mee te nemen. Het bestaande deelnemersprotocol
schrijft de accounts na de collecties en vóór dezelfde COMMIT. Alleen daarna
volgen de lokale caches. Een geweigerde accountwrite draait ook de claim terug;
een onbekende commituitkomst plant accountherstel. Een bevestigde vroege commit
mag binnen hetzelfde verzoek een volgende accountwerkkopie openen. Een open,
lopende of geannuleerde deelnemer kan niet worden vervangen. Concern verwerkt
de arbeidsrelatie pas na de bevestigde personeelsactivatie.

De nieuwe verplichte PostgreSQL-proef draait met `NODE_ENV=production` en leest
de database onafhankelijk van de servercache. Een echte SQL-trigger weigert
activering: er mag geen actieve personeelsplek of arbeidsrelatie achterblijven.
Een koud serverproces herstelt vervolgens dezelfde aanname. Een harde herstart,
herhaling, beëindiging en intrekking behouden de identiteit en besluiten.
Gerichte opslagproeven bewaken daarnaast rollback, publicatie na COMMIT en de
onbekende commituitkomst. De drie oudere Concern-testfixtures gebruiken weer
de werkelijke opslagpoort in plaats van een onvolledige vervanging daarvan.

De proef vervangt authenticatie door een vaste testidentiteit; routerrechten
blijven onderwerp van de bestaande HTTP-proeven. Dit maakt sollicitatiestatus,
dienstverband en meldingen niet tot één transactie, kwalificeert geen externe
loonbetaling en is geen productie-uitrol. De grenzen van §104–105 blijven
gelden. De verplichte PostgreSQL-lijst wordt tegen alle aanwezige PG-proeven
gecontroleerd, zodat een nieuw testbestand niet stil buiten CI kan vallen.
De bestaande registervoorpoort selecteert nu ook de Experience-inventaris;
haar bronafdruk liep eerder achter terwijl de lokale voorbereiding groen was.
Een selectietegenproef bewaakt dat deze controle daadwerkelijk meedraait.

## 107. Een gespreksuitnodiging meldt geen afwijzing

De bestaande route voor een kennismaking zette de sollicitatie correct op
`uitgenodigd`, maar de bezorglaag kende alleen aangenomen of niet-aangenomen.
Daardoor meldde zij een afwijzing via elk ingericht berichtkanaal. De bezorglaag
onderscheidt nu uitnodiging, aanname en afwijzing vóór de kanaalkeuze. Een
onbekende of nog nieuwe status verzint geen afwijzing; de bestaande uitkomst
meldt dat er geen sollicitatiebesluit is bezorgd. Een welkomstvervolg hoort
uitsluitend bij een aanname.

De regressieproef controleert dezelfde betekenis voor het lid, het gezinsprofiel
en de bestaande mailweg, zonder werkelijke berichten te versturen. De oude
implementatie zakt op de uitnodiging en de ontbrekende besluitstatus. De
ontvangers, bevoegdheden en kanaalvoorkeuren blijven bij hun bestaande eigenaren.

## 108. De oorspronkelijke opslagweigering blijft leidend

Twee productieprocessen kunnen dezelfde onderbroken activering hervatten. De
eerste commit wint; de andere krijgt een databaseconflict. Een daaropvolgende
opruimpoging probeerde in het al teruggedraaide verzoek een nieuwe accountstap
te openen en overschreef daarmee de oorspronkelijke fout. De app kreeg zo een
algemene 503 in plaats van de bestaande 409 voor gewijzigde gegevens.

De accountgrens bewaart nu de eerste harde fout. De opruimpoging blijft geweigerd
en kan geen accountwijziging bevestigen. Ook een gebroken auditspoor houdt zijn
oorspronkelijke melding; een opgevangen fout kan geen succesvol antwoord worden.
De productieproef pauzeert één worker vóór zijn activeringscommit, laat een
tweede worker voorgaan en bewijst daarna conflict, veilige herhaling en precies
één personeelsplek en arbeidsrelatie. De overige rollback-, herstart-, beëindigings-
en intrekkingsproeven blijven groen. Dit is geen automatische clientretry en
geen uitbreiding van de bevoegdheden of de juridische arbeidsrelatie.

## 109. Een ingetrokken claim bevestigt geen klaarstaande accountwrite

De productieproef vond een tweede race: de accountactivering stond klaar toen
een andere worker de uitnodiging introk. De claimcontrole retourneerde correct
een weigering, maar die normale return liet de collectiecommit toch de pending
accountwrite bevestigen. Het HTTP-antwoord was 409 terwijl de personeelsplek
in PostgreSQL actief was. Alleen de antwoordstatus testen had dit gemist.

Koppelen, voltooien en activering bevestigen eisen nu een geslaagde claimstap.
Een weigering breekt de bestaande collectietransactie af en annuleert ook haar
accountdeelnemer. De bestaande 409 blijft een verzoekconflict; er wordt geen
algemene opslagstoring van gemaakt. De gewone uitnodigingslezingen houden hun
bestaande uitkomsten. Er is geen nieuwe transactiemotor of toegangseigenaar.

De PostgreSQL-proef laat een tweede productieproces intrekken terwijl de eerste
precies vóór zijn activeringscommit wacht. Zij leest onafhankelijk de database:
geen actieve personeelsplek en geen arbeidsrelatie. Een koude herstart houdt
de toegang dicht en weigert de oude aanname. Gelijktijdig geldig herstel,
SQL-weigering, herstart, beëindiging en de gerichte opslagproeven blijven groen.

## 110. Een complete back-up bevat geen gemengde SQLite-generaties

De herstelproef reproduceerde stil gegevensverlies: een oude lezer hield een
commit in de WAL; tussen het kopiëren van de database en haar WAL deed een
andere verbinding een checkpoint en een nieuwe write. De teruggezette database
was technisch integer, maar bevatte een combinatie die nooit de actuele
toestand was. De `.complete`-marker verhulde het verlies.

De bestaande back-upvoorziening gebruikt nu SQLite's online backup-API.
Accountdatabase, appdatabase en grootboek blijven apart
bezit en worden elk zelfstandig herstelbaar gekopieerd; rowids blijven behouden.
Een kapotte bron laat de vorige dag en tweede kopie intact. Overlappende lokale
aanroepen delen één ronde en verloren leiderschap verhindert publicatie.
Oudere dagsets blijven met hun bestaande WAL gecontroleerd. De integratieproef
vond dat een extra leestransactie rond de asynchrone kopie een synchrone duurzame
checkpoint kon blokkeren. Die extra grendel is verwijderd; SQLite bewaakt de
consistente kopie zelf. Een afzonderlijke regressie bewaakt gelijktijdige
duurzame checkpoint en back-up zonder dat de Promise eerst hoeft af te lopen.

De regressie lokt de oude fout op alle drie databases uit. Een echte app wordt
daarnaast teruggezet op een andere datamap nadat de oorspronkelijke map is
verwijderd: login, documentverwijzing en documentinhoud blijven bruikbaar.
Versleutelde security-rijen behouden hun keten, ook met een geblokkeerd
checkpoint. Dit bewijst geen atomaire snapshot over databases en bestanden
heen, geen PostgreSQL-back-up en geen productie- of offsitevrijgave.

## 111. Contractinvoer en lege contractlezingen vervuilen geen loonbron

De werkgevers- en kantoorroute zetten contracturen met `Number()` om. Tekst
werd daardoor `NaN`, maar de gedeelde contractkeuring liet die waarde door:
vergelijkingen met nul en tachtig weigeren `NaN` niet. Ook toetste de datumgrens
alleen de schrijfwijze, zodat bijvoorbeeld 30 februari als contractdatum werd
opgeslagen. De echte HTTP-proef reproduceert beide fouten op beide routes.

De bestaande contracteigenaar weigert nu niet-eindige uren en kalenderdatums
die niet bestaan, vóórdat hij een versie of opslagopdracht maakt. Dezelfde
datumcontrole geldt voor een peildag. Bestaande schrikkeldagen, deeluren en een
optionele contractomvang blijven bruikbaar. Afgekeurde invoer laat de bestaande
versiegeschiedenis intact. Tarieven, bevoegdheden en goedkeuringsregels wijzigen
niet.

Een lege geschiedenislezing maakte daarnaast zelf een lege contractversie aan;
een volgende nummerlijst toonde daardoor contract 1 zonder vastgelegd contract.
De bestaande opslagdeur van Payroll heeft nu ook een niet-aanmakende lezing.
Contractgeschiedenis, nummers en geldigheid gebruiken die deur; uitsluitend
het vastleggen van een geldige versie maakt de collectie en rij aan. De proef
bewaakt zowel een geheel lege opslag als een bestaande collectie van een ander.

De regressies toetsen de domeintoestand en echte werkgever- en kantoor-API's.
De bestaande samenstel-, loonrun-, route- en dossierproeven blijven onderdeel
van de controle. Dit kwalificeert geen loonbetaling, fiscale jaargang of externe
aangifte en verhoogt geen algemene productstatus.

## 112. De brede backendproef gebruikt expliciete pasfixtures

De Beproeving op `9d2cc949a` strandde op twee verhalen en twee positieve
rolcontroles. De registratie vroeg een RTG-pas aan, maar verleent terecht geen
betaalde pas: het nieuwe account bleef gratis. Daardoor rekende bestellen de
bestaande gasttoeslag, weigerde de rittoegang en stopte het opbouwen van de
websitefixture vóór de positieve controle. De financiële integriteitsproef
slaagde; de rolproef vond geen ongeoorloofde toegang, maar bleef onbeslist voor
die twee routes. Dat is geen volledig geslaagde backendkwalificatie.

Het vaste verhaalaccount en het eigen positieve rolcontroleaccount krijgen nu
uitsluitend in de expliciet aangewezen tijdelijke testdatamap de bestaande
betaalde-pasfixture. De eigen API moet vervolgens de pas én hetzelfde account
bevestigen. De helper weigert standaard- en productiedatamappen. De andere
verhaalaccounts, stormregistraties en geldproefaccounts blijven gratis. De
regressie draait alle zeven verhalen via de echte server, controleert de
gasttoeslag en weigering van gratis rittoegang, en weigert een onbevestigde pas
of bevestiging voor een ander account. De zelfstandige verhalendraaier krijgt
dezelfde expliciete optie `--betaalde-testdatamap=...`.

De workflow bewaart daarnaast de drie benoemde bewijsbestanden onder
`.release/` in zijn runartefact. Voorheen sloeg de upload verborgen bestanden
over, zodat herkomst, meting en oordeel ontbraken bij terughalen van de run.
Een contracttoets bewaakt de export en de beperkte lijst bewijsbestanden.

Dit herstelt de proefopstelling; productieprijzen, registratie, toegangsregels
en prestatienormen veranderen niet. Een lokale betaalde-pasfixture bewijst
geen echte betaling of lidmaatschapsuitgifte. De brede Beproeving en volledige
CI moeten de geconsolideerde kandidaat opnieuw kwalificeren.

## 113. Een botsend Service-zaaknummer overschaduwt geen bestaande hulpvraag

De zaaknummerbron gebruikte slechts drie willekeurige bytes zonder controle
tegen bestaande zaken. Een gecontroleerde herhaling van die bytes gaf twee
verschillende melders hetzelfde nummer. De tweede zaak stond vooraan, waardoor
opzoeken van het eerste nummer bij de tweede melder uitkwam. De ledenroute
weigerde vervolgens terecht de inzage, maar de oorspronkelijke hulpvraag was
langs zijn eigen nummer niet meer bereikbaar.

Nieuwe nummers gebruiken 96 willekeurige bits en worden tegen de actuele
Service-collectie gecontroleerd. Een botsing leidt tot een nieuwe poging; een
vastgelopen bron wordt na een begrensd aantal pogingen geweigerd vóór opslag.
De oude zaak en zijn tijdlijn blijven daarbij intact. Bestaande korte nummers
worden niet hernummerd en blijven via dezelfde lezer bruikbaar. De routes
behandelen nummers als verwijzingen; hun bestaande lengtebegrenzing laat de
nieuwe vorm toe.

De regressies injecteren dezelfde bytes, delen de actuele collectie tussen
twee module-instanties en laten de nummerbron vastlopen. Ze controleren beide
melders, behoud van de vorige zaak, het uitblijven van een opslagopdracht bij
weigering en de leesbaarheid van oude verwijzingen. De bestaande Service-,
meldings- en machtigingsproeven blijven onderdeel van de controle. Deze
nummercontrole is geen nieuwe transactielaag of globale reserveringsdienst.
Het nummerbeleid woont in `service/zaaknummer.js`, zonder eigen opslagdeur;
de zaakeigenaar geeft de actuele collectie mee en blijft de enige schrijver.

## 114. Kantoor rekent een transactiedag eenmaal per overzicht

De geïsoleerde SQLite-storm op `597c6ffcd` verwerkt alle functionele verhalen,
maar overschrijdt de bestaande grens voor de serverlus: 186,7 ms tegenover
97,9 ms. De diagnostische profielrun toont onder andere herhaalde ICU-omzetting
van dezelfde transactietijden in `kantoor/metrics-week.js`. Zeven volledige
dagscans verdringen bij grotere lijsten telkens de begrensde formattercache.

Het kantoor deelt elke order en rit nu eenmaal in de zeven gevraagde
kalenderdagen in. Alleen de huidige aanroep bewaart deze indeling. Daggrenzen
blijven bij de bestaande Amsterdamse tijdzonefunctie; de optelvolgorde en de
groepspoort voor dag- en weekbedragen blijven gelijk. De regressie telt 600
omzettingen voor 600 verschillende tijdstippen, tegenover 4200 vóór herstel,
en controleert wintertijd, zomertijd, ongeldige invoer, voorrang van betaaldatum,
kleine groepen, gewijzigde brondata en de overgang naar een volgende dag.

De volledige CI vond tevens een verouderde opslagfixture in de verlofsaldoproef:
de nagebouwde payroll-opslag kende de zuivere leesfunctie niet. Contracten en
verzuim gebruiken in die proef nu de echte payroll-opslag; de eigen Vrijheid-
collectie blijft bij haar afzonderlijke eigenaar. Er is geen terugval naar
schrijvend lezen toegevoegd aan de productiecode.

Deze gerichte verbetering bewijst nog niet dat de storm de prestatielat haalt.
Daarvoor blijft een nieuwe geïsoleerde meting zonder profiler verplicht.

## 115. Een fysieke WAL-barrière voor een duurzame netto-noop

De storm op `f15cbb880` blijft functioneel groen en meet geen geheugengroei,
maar haalt de prestatielat niet: verzoek-p99 233 ms, serverlus-p99 167,2 ms.
Het afzonderlijke stormprofiel toont lange SQLite-commits en FULL-checkpoints.
Een experiment met achtergrondcheckpoints gaf bij volledige writes geen winst
en is niet in de backend opgenomen.

Een duurzame opdracht die netto niets verandert gebruikte een volledige
checkpoint als opslagbarrière. Een actieve oudere leessnapshot kon die
bevestiging blokkeren. De SQLite-eigenaar schrijft nu een echte metadata-tik
onder dezelfde FULL-synchronisatie. Volgens het bestaande SQLite-WAL-contract
synchroniseert die schrijvende commit ook de eerdere WAL-frames. De oude
lezer mag zijn eigen snapshot houden. De normale checkpoint- en back-uppoorten
blijven hun eigen werk doen; een gedeeltelijke checkpoint blijft een weigering.

De tik wisselt tussen nul en één onder de eigen sleutel `_duurzaam` in de
bestaande meta-tabel. Hij verhoogt geen collectieversie en vereist geen nieuw
bestandsformaat. Reguliere saves houden hun bestaande beleid. Iedere expliciet
duurzame save bevat de fysieke write in dezelfde transactie, ook wanneer een
auditopdracht netto niets verandert. De collectiepoort bevestigt haar noop met
dezelfde barrière. Een genegeerde of geweigerde tik mag geen duurzaamheid
bevestigen; bij een fout rolt de bijbehorende domeinwrite terug.

De regressies gebruiken echte SQLite-verbindingen met actieve oude snapshots,
controleren werkelijk nieuwe WAL-frames, injecteren SQL-weigering en negeren
van de tik, en doden een schrijver met SIGKILL ná bevestiging. De bestaande
FULL-/rollback-/audit-/multiwriterproeven blijven staan. Ook de financiële
crashscenario's, notities, vooraf betalen en back-ups worden opnieuw beproefd.
Procescrash en gecontroleerde synchronisatie zijn geen fysieke stroomuitvalproef.
Een nieuwe geïsoleerde storm blijft nodig voordat prestatiewinst kan gelden.

## 116. Dezelfde opslagtekst voor onveranderlijk V2-bewijs hergebruiken

De fysieke barrière verlaagt de gemeten serverlus-p99 van 167,2 naar 133,7 ms
op `52c74d4e3`. De storm blijft functioneel groen en meet geheugenhelling nul,
maar verzoek-p99 233 ms en serverlus-p99 halen de oorspronkelijke doelen van
144 en 64,8 ms nog niet. Geen meetlat of duurzaamheidsbeleid is verruimd.

De bestaande JSON-cache hergebruikte ledger- en V3-records, terwijl nieuw
V2-blobbewijs al diep bevroren was maar niet voor hergebruik werd aangemeld.
Een grotere gemengde bewijstoestand viel daardoor terug op volledige native
serialisatie. De ledgereigenaar meldt nu ook dat nieuwe record bij de bestaande
onveranderlijkheidscontrole aan. Alleen de opslagtekst wordt hergebruikt;
bewijsinhoud, hashes, bronbetekenis, rechten en opslagformaat blijven gelijk.
Geladen of veranderlijke records krijgen geen automatische cacheverklaring.

De uitgebreide echte-schrijverproef faalt op de vorige bron: de volledige
toestand wordt nogmaals geserialiseerd. Na herstel slagen 91 gerichte proeven
voor cache, native JSON-semantiek, versleutelde SQLite-opslag, FULL-commit,
rollback, herstart, V2/V3, migratie en export. Een synthetische proef met 2000
records en 2000 bewijsverwijzingen maakt exact dezelfde 2,5 MB opslagtekst;
hergebruik verlaagt de lokale mediane omzetting van circa 3 naar 1 ms.
Dat is diagnostiek, geen vervanging van de geïsoleerde prestatietoets.

## 117. Bankinstellingen volledig keuren en hun audit afwachten

Een opdracht met een geldige rente of tariefwaarde en een ongeldig later veld
kon eerder al een deel van de bankregiestand wijzigen. Een latere save kon die
afgewezen deelwijziging alsnog bewaren. De instellingseigenaar keurt nu eerst
alle waarden in een afzonderlijk wijzigingsobject. Pas na volledige goedkeuring
worden bestaande instellingen en de genoemde tarieven aangepast. Afgewezen
invoer maakt ook geen ontbrekende standaardwaarden aan.

De instellingenroute gebruikt nu dezelfde duurzame besluitfunctie als de
andere bankregiehandelingen. Zij wacht op de uitvoeringsaudit en bevestigt pas
na de gezamenlijke opslag; de schermmelding volgt daarna. Rente, walletplafond
en puntenplafond blijven afzonderlijk in de bestaande audittekst staan. De
bestaande autorisatie, bedragen en grenzen veranderen niet. Deze besluitfunctie
belooft bij een auditstoring geen rollback; zij geeft dan geen succes terug.

Vier nieuwe controles falen op de vorige bron. Na herstel slagen alle vijftien
gerichte tests: drie gedeeltelijk ongeldige opdrachten laten niets achter,
een geldige opdracht behoudt niet genoemde tarieven, en instelling plus audit
delen één FULL-commit. Echte HTTP-antwoorden voor instellingen, ledenbank en
noodstop overleven daarna SIGKILL en herstart op JSON en SQLite. Alleen eigen
tijdelijke testdata is gebruikt, zonder externe betaling of productiewijziging.

## 118. Dossierproef volgt de bestaande privacygrens

De volledige appmeting op 597c6ffcd meet 114 ingangen: 113 zijn bewezen en
App-dossier blijft open door één verouderde tekstverwachting. De API geeft
terecht een 404 met "Deze app is niet beschikbaar."; de proef verwacht nog de
interne melding van vóór de distributiepoort. Die poort verbergt ook het bestaan
van private apps. De voltooiproef toetst nu het bestaande openbare antwoord,
inclusief status en de afwezigheid van dossierinhoud. De productiecode verandert
hiervoor niet.

Een aanvullende HTTP-proef publiceert een echte private app en leest eerst het
dossier als eigenaar. Een ander lid ontvangt daarna exact hetzelfde gesloten
antwoord als bij een onbekende app. Alle twintig dossier-, privacy- en
uitnodigingsproeven slagen. De oorspronkelijke controle op beschadigde bundels
blijft intact; de nieuwe fixture volgt pas na die bestaande controleronde.
Een nieuwe volledige appmeting blijft nodig voor een nieuwe platformuitspraak.

## 119. Agentwerk begrenzen en voorbereidingen tussen checkouts coördineren

De bestaande PR-voorbereiding bewaakte één gedeelde Git-map, terwijl meerdere
RTG-taken ook in zelfstandige clones werken. Twee echte fixtureprocessen tonen
dat beide daardoor gelijktijdig controles konden starten. Dezelfde uitvoerder
pakt nu aanvullend een exclusief slot per host en gebruikersaccount. Een
bezette host start geen controles en schrijft geen nieuw meetrapport. Bestaand
groen bewijs wordt na verificatie wel hergebruikt, zonder hostslot.

Het slot blijft staan bij onduidelijk eigenaarschap; leeftijd en een afwezige
ouder bewijzen niet dat alle kindprocessen zijn gestopt. Normale afronding geeft
alleen het eigen slot vrij. Het bestaande afbouwslot voor bronmuterende rondes
blijft verantwoordelijk voor zijn eigen proceslijn; dit voorbereidingsslot
vervangt die bronisolatie niet en omvat geen willekeurig gestarte tests.

De bewijsplanner behandelt wijzigingen aan de PR-ingang, uitvoerder en
slotmodule expliciet als wijzigingen aan de bewijsmachine: volledige CI blijft
vereist. Een regressieproef toonde dat deze ingang eerder in de selectie ontbrak.
De agentinstructies verwijzen gericht naar relevante context, bestaande
eigenaars en bewijsselectie, met begrensd schrijfwerk, oorzaakanalyse vóór een
herhaling en een concrete overdracht. Deze werkafspraken zijn geen technische
afdwinging van ieder model, iedere menselijke handeling of productiebevoegdheid.

## 120. Ondernemerssturing op dagelijks werk en uitgaven

Uitwerking van de opdracht van 12 december 2026: de breedte en diepte van een
ondernemerssuite in WorkOS bouwen. De volledige functiematrix staat in
[de onderzoeksbijlage](workos-ondernemersfuncties-integratieplan.md). Deze
paragraaf is de uitvoeringsstand; de bijlage begint geen tweede programma.
Basis is main `5503f2e80c1612eafea5bdb164fb34cae5af85b4`.

### Wat de ondernemer kan doen

Via **Uw dagelijkse werk → Open ondernemerssturing**, of via de modulekeuze,
opent de ondernemer een overzicht van de opdrachten in de gekozen werkruimte.
Zoeken en filteren werken over alle opdrachten. Totalen volgen dezelfde
selectie, over alle pagina's, en worden afzonderlijk per valuta berekend.

De ondernemer ziet de keten vraag, voorstel, akkoord, planning, uitvoering en
administratieve afronding naast de geregistreerde taken en uren. De briefing
benoemt ontbrekende voorstellen, klantbesluiten, planning, administratieve
afronding, geblokkeerde taken, overschreden deadlines, leveranciersbevestiging
en financiële goedkeuring. De volgorde is naar keuze op belemmering of datum;
de gekozen regel staat erbij. Een bronknop opent de juiste opdracht, ook op
een volgende pagina van het dagelijkse werk.

Negen bestaande werkgebieden zijn vanuit dezelfde omgeving bereikbaar:
projecten en uren, klanten en verkoop, uitgaven, service, contracten, besluiten,
kennis, IT en ontwikkeling. De bestaande organisatiegezondheid levert haar
signalen aan dezelfde briefing. Deze navigatie bouwt geen tweede domeinmotor
en maakt de volledige keten van ieder gebied niet automatisch gekwalificeerd.

### De financiële verbinding

De bestaande uitgavenadministratie kan een uitgave verbinden aan een opdracht
en optioneel aan één bevestigde leveranciersopdracht. De schrijver controleert
werkruimte, klant- en projectrechten, valuta, status, prijs en bronrelatie.
Een leverancierskoppeling dekt in dit increment één volledige prijs in EUR.
Een gedeeltelijke of afwijkende factuur wordt geweigerd met een verklaring;
een andere of ontbrekende taak kan niet via een getypt id worden gekoppeld.

Het kostenbeeld telt dezelfde leveranciersafspraak en gekoppelde uitgave
precies eenmaal. Ingediend, goedgekeurd en betaald genoteerd blijven aparte
standen. De functiescheiding en tekengrenzen blijven in de bestaande
goedkeurings- en betaalroutes. Een uitgave indienen betaalt niets.

Het opdrachtbedrag blijft een afspraak. Ontvangst wordt alleen getoond als de
bestaande betaalwaarheid dezelfde werkruimte, opdracht, valuta en prijs draagt,
bevestigd is en is afgehandeld. Een terugbetaling of controlegeval toont geen
oude bruto-ontvangst. De bestaande providerfixture bewijst de verbinding met
het echte callbackpad; dit is geen bewijs van een betaling bij een live provider.

De ruimte na bekende kosten is uitdrukkelijk geen winst. Niet gekoppelde kosten,
eigen arbeid, overhead en btw-afwikkeling kunnen ontbreken. Een lege kostenbron
is onbekend. Een expliciete nulprijs kan wel nul zijn. Geen EUR-centen bij JPY,
geen omrekening zonder wisselkoersbron en geen bankstand uit een offertelijst.

### Scenario zonder bijwerking

Een ondernemer kan prijs, arbeidsminuten, interne uurkosten, overige kosten
en een inkoopwijziging doorrekenen. De basis zijn de bekende kosten, of een
expliciet ingevulde eigen inkoopaanname. Ook de aanname nul moet worden ingevuld;
de berekening vult geen ontbrekende bron op. De prijs van een geaccepteerde
opdracht blijft behouden.

Een inhoudsvingerafdruk bindt het scenario aan de getoonde gegevens. Nieuwe
uitgaven, gewijzigde leveranciersafspraken, goedkeuringen en betaalstatus
maken die bronversie oud; de ondernemer moet vernieuwen. De berekening schrijft
geen offerte, taak, bedrag of betaalopdracht. Kasdata, personeelsbeschikbaarheid,
fiscale winst en niet ingevoerde kosten staan als niet berekend vermeld.

### Code- en toegangscontract

| Onderdeel | Bestaande eigenaar / nieuwe aansluiting |
|---|---|
| Werk en klanten | `werkruimtes[code].projecten`, `kansen[].praktijk`, `klanten` en `taken` blijven canoniek |
| Uitgaven | `uitgave-indienen.js` schrijft in de bestaande `uitgaven`; `uitgave-project.js` valideert de bronkoppeling |
| Leesbeeld | `ondernemen.js`, `ondernemen-werk.js`, `ondernemen-geld.js`; geen nieuwe collectie |
| Scenario | `ondernemen-scenario.js`; pure berekening, bedrag in kleinste valuta-eenheid |
| HTTP | `POST /api/bedrijf/ondernemen` en `POST /api/bedrijf/ondernemen/scenario` |
| Browser | Bestaande modulehouder in `werk.html`, met sessiegebonden levensduur en centrale ontwerpcomponent |

Lezen vraagt project- en klantrechten. Kosten en betaalgegevens worden alleen
opgehaald met geldrecht; het scenario vraagt dat recht opnieuw. Een externe
mag niet via deze brede lezer binnenkomen. Voor indienen is een persoonlijk
bevoegd account nodig; het gedeelde beheer-token dient geen uitgave in.

Een opdrachtuitgave eist een herhaalsleutel. De actor en genormaliseerde inhoud
worden samen met de uitgave duurzaam vastgelegd. Dezelfde sleutel met dezelfde
inhoud herhaalt dezelfde uitgave, andere inhoud geeft een conflict. Zonder
sleutel blijft de bestaande algemene uitgavenroute een nieuwe indiening.
De ontvangst gaat pas na de duurzame commit terug naar de browser.

De regressieproef vond dat een generieke antwoordcache een oud uitgaveantwoord
na rechtenintrekking kon teruggeven. De drie generieke caches laten deze
domeinroute en de twee lezers nu door naar de actuele toegangscontrole, volgens
het bestaande uitsluitingsregister. De eigen domeinbon blijft verantwoordelijk
voor herhaling. De test bewaakt dit, ook met een expliciete sleutel op een lezing.

Het browserpaneel wist data en concepten bij sessiewissel. Een laat antwoord
uit een vorige werkruimte of module mag geen gegevens terugplaatsen. Een
onbevestigde indiening houdt binnen dezelfde sessie haar sleutel voor een retry.

### Aantoonbare deeloplevering en resterend werk

| Matrix | Wat dit increment toevoegt | Wat nog open is |
|---|---|---|
| A01, A02, X01 | Brongebonden opdrachtbriefing, filters en verklaarde prioritering | Kas, volledige capaciteit en overige domeinbeloften in dezelfde lijst |
| A05, C02, C04 | Prijs-/kosten-/arbeidscenario op bronversie en expliciete aannames | Volledige bedrijfs-, kas- en capaciteitssimulatie |
| B05, B07 | Bekende opdrachtkosten, uitgavenstatus en voorkomen van dubbeltelling | Volledige marge, boekhoudkundige periode, correcties, creditnota en bankreconciliatie |
| E01, E02, E07 | Taken, geschreven uren, blokkades, uitvoerdatum en afspraak naast elkaar | Gekwalificeerde urenfacturatie, meerwerk en echte capaciteitsreservering |
| F01 | Bevestigde leveranciersopdracht naar gecontroleerde uitgave | Deellevering, prijsverschil, retour en volledige inkoopadministratie |
| H04, H05, H06 | Bestaande goedkeuring, duidelijke herkomst, actuele rechten en duurzame retry | Productieproef met meerdere PostgreSQL-workers en opslagfout tijdens gekoppelde indiening |

De eerste volgende financiële aansluiting blijft de canonieke zakelijke
factuurroute, inclusief juiste verkoper/entiteit, belastingbasis, correctie en
debiteur. Het huidige `extern-vastgelegd` blijft een verwijzing en maakt nog
steeds geen factuur. Daarna kunnen vervaldata en een geautoriseerde saldo-
bron de kasvooruitblik voeden. Voor personeelscapaciteit moet eerst de expliciete
relatie tussen werkruimtelid, dienstverband en planner beschikbaar zijn; een
vrije naam op een taak is daarvoor geen identiteitsbewijs.

De overige rijen uit de 73-delige matrix blijven de vervolgscope. Deze
deeloplevering verklaart geen volledige voorraad-, MRP-, payroll-, marketing-,
Odoo-connector- of autonome agentketen gereed. De nieuwe schrijver is nog geen
nieuw Experience-commando en verleent Rahul geen extra uitvoeringsrecht.

Gerichte controle: `ondernemen.test.js`, `ondernemen-http.test.js` en
`ondernemen.e2e.js`, aangevuld met de bestaande uitgaven-, praktijk-, sessie-,
leveranciers-, betaal- en idempotentieproeven. De browserproef gebruikt echte
HTTP-routes op 390 en 1440 pixels. De HTTP-proef controleert gelijktijdige
herhaling, functiescheiding, rechtenintrekking en een harde herstart. Deze lokale
proeven vervangen geen PostgreSQL-productiecutover of expliciet releasebesluit.

## 121. Opdracht, uren, factuur, ontvangstopgave en liquiditeit

De gebruiker heeft op 12 december expliciet gekozen voor **alle 73 onderdelen
bouwen**, niet alleen de bouwopdrachten uitschrijven. Dat blijft de scope van
[de functiematrix](workos-ondernemersfuncties-integratieplan.md). Dit increment
levert de hieronder beschreven werkende ketens; het verklaart de volledige
73-delige opdracht niet voltooid. APPWERKT blijft het enige kwalificatieregister.

### Bedienbare keten in dezelfde werkruimte

Een persoonlijk bevoegd account kan bij een geaccepteerde EUR-opdracht een
factuurvoorbeeld maken, de btw-keuze en betaaltermijn controleren en de
factuur boeken. De verkoper volgt uitsluitend de koppeling werkruimte →
Concern-entiteit → Onderneming → zaak. De entiteits- en ondernemingseigenaar
moeten overeenkomen met het gekoppelde account. Deze eerste aansluiting is
bewust beperkt tot die eigenaar; een financiële rol alleen verleent geen
vertegenwoordiging van een andere juridische entiteit.

Het factuurbedrag moet exact gelijk zijn aan het geaccepteerde opdrachtbedrag.
De gedeelde regelsom levert exclusief-bedrag, btw en inclusief-bedrag. Het
voorbeeld draagt een vingerafdruk van opdracht, klant, verkoper, factuurinvoer
en eventueel gekozen uren. Wijzigt één van die bronnen, dan wordt de bevestiging
geweigerd. De canonieke factuurmotor maakt een open factuur, met een duurzame
verwijzing vanuit de opdracht. Het kiezen van een betaalmethode maakt de
factuur hier niet betaald. Er wordt niets automatisch verstuurd of geïncasseerd.
De PDF is vanuit dezelfde opdracht te downloaden.

### Uren met persoon, beoordeling en correctie

Uren blijven in de bestaande `taak.urenlijst`. De nieuwe bediening registreert
hele minuten, een geldige werkdatum, de ingelogde schrijver, uitgevoerd werk
en expliciete factureerbaarheid. Het maximum van 24 uur geldt over de taken
van dezelfde persoon en dag. Bestaande uren zonder bewezen identiteit blijven
historisch zichtbaar en worden niet automatisch goedgekeurd of toegeschreven.
Een volle lijst wordt geweigerd; oudere uren worden niet meer weggesneden.

Een andere persoon met financieel goedkeuringsrecht beoordeelt de regel.
De schrijver kan corrigeren met een reden; de vorige versie blijft in de
historie en de nieuwe versie moet opnieuw beoordeeld worden. Een afgewezen
regel telt niet mee in de actuele taakuren. De bestaande projectmodule gebruikt
via `/taak/uren` dezelfde schrijver en behoudt haar budgetwaarschuwing.

De ondernemer kan goedgekeurde factureerbare uren bij het factuurvoorbeeld
selecteren. Die regels moeten bij deze opdracht horen, nog vrij zijn en door
een tweede persoon zijn beoordeeld. De factuurboeking en urenverwijzingen gaan
samen in de duurzame commit. Daarna zijn hergebruik en gewone urencorrectie
geblokkeerd. Het afgesproken opdrachtbedrag blijft leidend: deze aansluiting
verandert een vaste prijs niet stilzwijgend in een factuur op nacalculatie.
Correcties van reeds gefactureerde uren vragen nog de creditnota-keten.

### Deelontvangsten en betwisting in de factuurbron

De verkoper kan een handmatig gecontroleerde ontvangstopgave vastleggen met
bedrag, datum, afschriftreferentie en toelichting. Deelontvangsten verminderen
het openstaande bedrag; een betaling boven het restbedrag wordt geweigerd.
Een afschriftreferentie kan op dezelfde factuur niet tweemaal worden gebruikt.
Een herstel voegt een tegenregel toe, zodat de oorspronkelijke opgave leesbaar
blijft. Een betwist bedrag is apart zichtbaar en telt niet mee als verwachte
kasontvangst. Het blijft wel deel van de openstaande vordering.

Deze gegevens worden door `kern/facturatie/afwikkeling.js` op dezelfde factuur
bewaard. Debiteuren en crediteuren lezen hetzelfde restbedrag. De oude binaire
betaald-knop kan een factuur met afwikkelingshistorie niet overschrijven.
Een handmatige opgave wordt nergens gepresenteerd als onafhankelijk bankbewijs
of als bevestiging van de bestaande betaalprovider. Beide herkomsten blijven
onderscheiden. Herinneringen, betaalregelingen, creditnota's en bankreconciliatie
zijn hiermee nog niet gebouwd.

### Dertien weken liquiditeit

De module **Financiën en liquiditeit** leest de bestaande Onderneming-bronnen
voor de gehele gekoppelde zaak; die scope staat expliciet bij de cijfers.
Dertien weken worden uit de volledige postenlijst berekend, ook voorbij de
vijftig schermregels. Achterstallige ontvangsten blijven onzeker. Achterstallige
uitgaven en de bestaande btw-reservering komen éénmaal in de eerste week.
Vervaldatums gebruiken kalenderdagen, zodat een factuur vóór en na de middag
in dezelfde week valt.

Zonder opgegeven beginsaldo verschijnen alleen bewegingen. Een ontbrekend,
verouderd, ongeldig of toekomstig saldo geeft geen actuele kaspositie. Een
persoonlijk bevoegde eigenaar kan een eigen saldo-opgave bevestigen. De
schrijver blijft `ondernemingKasSaldo`; dit is geen bankkoppeling. Een herhaling
is gebonden aan persoon, inhoud, werkruimte en onderneming. De kasweergave
benoemt de niet aangesloten kosten en ontbrekende belastingbron.

### Milieu als afzonderlijke scenariomaat

De bestaande pure prijs-/kostensimulatie kan optioneel een milieuberekening
meenemen. Hoeveelheid, eenheid, meetwijze, meetdatum, bewijsreferentie, factorbron,
factorversie en bereik moeten expliciet zijn. De factor moet in `kg CO2e` per
dezelfde hoeveelheidseenheid staan. Ontbrekende informatie geeft geen nul.
Het resultaat blijft een berekening op de bronopgave van de ondernemer;
RTG kwalificeert de factor daarmee niet. Er komt geen gecombineerde
winst-/duurzaamheidsscore en geen automatische inkoop- of investeringsactie.

### Transactie, rechten en herstel

- Factuur, opdrachtverwijzing, gekoppelde uren en ontvangstbon worden gezamenlijk
  duurzaam opgeslagen. Saldo en uren hebben dezelfde afspraak voor hun eigen bron.
- Alle nieuwe routes vallen buiten de generieke antwoordcaches. Actuele rollen,
  persoon en verkopersbinding worden vóór het teruggeven van een bon getoetst.
- Concern, Onderneming en zaak worden bij financiële mutaties herlezen met een
  bewaakte leesbasis. De lokale HTTP-proef is geen multiworker-PostgreSQL-bewijs.
- De gedeelde praktijkbon bewaart een kopie van het antwoord; latere wijzigingen
  aan een urenregel mogen de oude ontvangst niet achteraf veranderen.
- Het browserpaneel bewaakt sessie en module. Een laat antwoord uit een andere
  werkruimte wordt weggegooid. Downloads volgen dezelfde poort als de factuur.
- De noodzakelijke kernverbindingen staan expliciet in `GRENZEN.json`.
  De cache-uitzonderingen van WerkOS zijn samengebracht in
  `server/lib/antwoordcache-werk.js`, zonder de eerdere uitzonderingen te verliezen.

### Wat dit aan de 73-delige scope toevoegt

| Matrix | Gebouwd in dit increment | Resterende diepte |
|---|---|---|
| B01, C03, E01 | Geaccepteerde opdracht → canonieke open factuur → PDF | Grootboek per entiteit, creditnota, bankverschil en maandafsluiting; volledige canonieke offerte- en meerwerkketen |
| B02 | Dertien weken uit echte open posten, recente saldo-opgave en expliciete onzekerheid | Bankkoppeling, overige verplichtingen en bredere liquiditeitsscenario's |
| B03 | Deelontvangst, tegenboeking, betwist bedrag en één restsaldo voor beide partijen | Betaalregeling, toestemminggebonden herinnering en bankreconciliatie |
| E02, H04 | Persoonlijke uren, tweede beoordelaar, versiecorrectie en één factuurverwijzing | Correctie na facturatie via creditnota en overige facturatievormen |
| H03, H05, H06 | Actuele broncontrole, duurzame herhaling, zichtbare herkomst en herstelhistorie | PostgreSQL-concurrentie en live providerkwalificatie voor deze nieuwe verbindingen |
| X10, A05 | Afzonderlijke milieuberekening met bron, eenheid, factorversie en bereik | Gekwalificeerde factorbronnen en opname in inkoop-/investeringsbesluiten |

A03–A04/A06, B04/B06/B08, C05–C08, D01–D08, E03–E06, F02–F09,
G01–G09 en de overige H/X-verdiepingen zijn niet door dit increment afgebouwd.
Hun bestaande bronmodules en alle nog open acceptatie-uitkomsten in de matrix
blijven vervolgwerk. Ook een route of scherm dat al bestond is geen bewijs dat
zo'n complete keten aan de gevraagde diepte voldoet. Er is geen nieuwe bevoegdheid
voor een agent toegevoegd en er heeft geen productie-uitrol plaatsgevonden.

Gerichte proeven: `ondernemen-factuur.test.js`, `ondernemen-factuur-http.test.js`,
`factuur-afwikkeling.test.js`, `ondernemen-financien.test.js`,
`taak-uren.test.js`, `taak-uren-http.test.js`, `ondernemen-milieu.test.js` en
`ondernemen-financien.e2e.js`, aangevuld met de bestaande ondernemers-,
project-, debiteuren-, crediteuren-, kas-, uitgaven-, praktijk- en
idempotentieproeven. De browserketen op 390 en 1440 pixels omvat schrijven en
beoordelen van uren, factuur, PDF, deelontvangst, debiteur, saldo en sessiewissel.
De scenario-browserproef bedient ook de optionele milieuvelden.

## 122. Budgetbewaking en expliciet akkoord op meerwerk

De uitvoeringsopdracht voor alle 73 onderdelen loopt door. Dit increment verdiept
B04, E01, C03/C04 en H04/H05 op de bestaande project- en kansbronnen. Het is geen
verklaring dat de gehele matrix klaar is.

### Budget, verplichting en verwachting

Het project blijft eigenaar van `budgetCenten`. Ondernemerssturing laat naast
het budget goedgekeurde of betaald genoteerde uitgaven, wachtende uitgaven en
nog niet door een uitgave gedekte leveranciersafspraken zien. Een exact
gekoppelde leveranciersuitgave telt eenmaal in de kostenbasis. Een afwijkend
bedrag of dubbelzinnige koppeling krijgt geen berekend totaal.

Een persoonlijk bevoegd lid bevestigt budget, aanvullende kostenverwachting
en reden via de bestaande duurzame praktijkmutatie. De verwachting betreft
uitsluitend kosten bovenop de getoonde basis. De oorspronkelijke begroting en
alle wijzigingen blijven bij het project bewaard. Een kostenwijziging,
gewijzigde leveranciersafspraak of goedkeuringsstand maakt de verwachting
verouderd; het verwachte totaal wordt dan niet meer als actueel getoond.
Ontbrekende kosten blijven onbekend, ook bij een expliciet nulbudget.

De oude algemene projectschrijver kan een praktijkbudget niet meer buiten
deze controle aanpassen. De nieuwe begrotingsdetails zijn ook op de algemene
projectleesroute afgeschermd voor rollen zonder financiële inzage. De bestaande
projectvoortgang behoudt haar eerdere betekenis; geregistreerde kosten zijn
hier geen complete boekhoudkundige werkelijke kostprijs.

### Voorstel, klantbesluit en historie

Meerwerk begint met een volledig nieuw voorstel en nieuw totaalbedrag bij de
bestaande kans. Het oorspronkelijke akkoord en bedrag veranderen daarbij niet.
Een bevoegd persoon legt daarna expliciet het klantakkoord of de afwijzing
vast, met toelichting. Bij acceptatie blijft de volledige vorige afspraak in
de historie staan. Een ander besluit of planning na het voorstel maakt dat
voorstel verouderd: eerst intrekken, daarna opnieuw voorstellen.

Een open wijzigingsvoorstel verhindert facturatie en het starten van een
betaalverzoek. Een bestaande factuur, betaalopdracht of aangezet betaalverzoek
wordt niet met een nieuw opdrachtbedrag overschreven. Voor die gevallen blijft
een afzonderlijke correctie-/creditketen nodig. Bestaande gastlinks worden bij
een wijziging ingetrokken; deze nieuwe meerwerkroute legt klantakkoord
handmatig vast en verstuurt zelf niets. Kosteloos aanbod blijft kosteloos.

### Bediening en verificatie

Beide functies staan bij de opdracht in Ondernemerssturing, met bronversie,
historie, verklaarde budgetoverschrijding en expliciete bevestiging. De
herhaalsleutel hoort bij de persoon en dezelfde invoer. Rollen worden ook vóór
het herhalen van een ontvangst opnieuw gecontroleerd. De browser bewaakt
module- en sessiewisselingen.

De bestaande universele reset in het zaakstijlblad is onder `rtg.reset`
geplaatst: buiten een laag won hij ten onrechte van de
componentruimte. De overige zaakstijlen blijven beschikbaar; dit is geen
volledige DS-migratie van WorkOS.

Proeven: `praktijk-aanpassing.test.js`, `praktijk-aanpassing-http.test.js` en
`praktijk-aanpassing.e2e.js`, aangevuld met bestaande praktijk-, betaal-,
ondernemers- en factuurproeven. Ze behandelen dubbele ontvangst, harde herstart,
intrekking van rollen, bronwijziging, kostendeduplicatie, klantakkoord,
ongewijzigde oude afspraak en de mobiele bediening. De factuurketen blijft
ook op desktop en mobiel getoetst. Bankreconciliatie, boekhoudkundige afsluiting,
correctiefacturatie en de overige onderdelen van de 73-delige matrix blijven
open waar hun eigen acceptatieketen nog niet bewezen is.

## 123. Afwezigheid en persoonlijke taakoverdracht

Deze uitbreiding werkt A06, X06 en X09 verder uit en sluit aan op G07 en H04/H05.
De opdracht blijft alle 73 onderdelen daadwerkelijk bouwen. Dit is bewijs voor
een werkende taakoverdracht, geen aftekening van de hele matrix of van een
volledige vervanging van de ondernemer.

### Vier weken afwezig: werk en ontbrekende verbindingen

De bestaande WorkOS-module toont per persoon een gekozen periode, standaard
vier weken. Zij leest de canonieke taken, inclusief achterstallig en ongedateerd
werk, en volgt afhankelijke taken ook over meerdere stappen. Later werk,
onzekere naamkoppelingen en werk zonder uitvoerder worden apart geteld. De
tellingen betreffen de volledige selectie; taken en overdrachten hebben pagina's
van 25. Voor onzekere koppelingen en afhankelijkheden staan de eerste 25 met
het volledige aantal erbij. Er wordt geen volledig capaciteitsbeeld gesuggereerd.

Dagelijks werk schrijft bij planning naast de naam een persoons-id als de naam
precies één actief lid aanwijst. Een dubbele naam blijft onzeker. Een bevoegd
persoon kan een oude taak zonder persoons-id expliciet verbinden; er vindt
geen automatische naam-migratie plaats. Nieuwe praktijkprojecten houden de
identiteit van hun eigenaar bij; de bestaande projectwijziging werkt naam en id
samen bij. Planning en wijziging blijven via de bestaande gebeurtenissen lopen.

### Voorstellen, zelf aannemen, controleren en teruggeven

Een persoonlijk lid met personeels-, project- en kennisrechten stelt vervanging
voor bij een open interne taak. Het voorstel verwijst naar één vervanger, een
periode, een actuele versie uit de bestaande kennisbank en een werkinstructie.
De kennis moet de hele periode geldig zijn. Alle benodigde rechten worden
vandaag én voor iedere dag in het venster gecontroleerd; een gat tussen tijdelijke
rollen, alleen-lezen of vertrek blokkeert de aanvaarding. Praktijktaken vragen
ook klantrechten. Rollen worden door overdracht nooit toegekend.

De vervanger aanvaardt vanuit zijn eigen account en legt vast welke proef hij
deed. Hij bevestigt zelf zijn beschikbare inzet en controle van de instructie.
Dat is een persoonlijke verklaring, geen onafhankelijke kwalificatie of
automatische roosterreservering. Aanvaarden zet de bestaande taak direct op
de vervanger, ook bij een later beginnend venster. Een toekomstige automatische
wissel is niet ingebouwd. Andere personen kunnen niet namens hem accepteren.

Een bronafdruk bindt het voorstel aan taak, planning, project, afhankelijkheden
en kennisversie. Wijziging maakt het voorstel ongeldig. Na acceptatie verschijnt
een nieuwe afwijking als controlepunt; de vervanger kan opnieuw bevestigen.
Vervallen kennis en ingetrokken toegang blijven harde belemmeringen. Bewuste
teruggave vraagt actuele toegang van de oorspronkelijke uitvoerder en
overschrijft geen elders gewijzigde uitvoerder. Een gesloten taak kan zijn
overdracht afsluiten zonder opnieuw te worden toegewezen.

### Opslag, grenzen en proeven

Voorstel en historie staan bij de bestaande taak. Iedere historieregel heeft
een eigen rij-id en een verwijzing naar de overdracht: dezelfde rij-id voor
alle stappen verloor oude stappen bij herladen uit de opslag. Een harde
herstartproef heeft dit gevonden en bewaakt nu alle drie de stappen. Rechten
en deelnemers worden ook vóór het teruggeven van een herhaalbon gecontroleerd.
De mutatie en haar bon worden samen duurzaam bevestigd.

Projecteigenaarschap, zichtbare kennis op naam en servicemeldingen blijven als
afzonderlijke verantwoordelijkheden zichtbaar. Verlof, dienstverband,
juridische volmachten, betaalbevoegdheid, vakbekwaamheid en externe accounts
blijven bij hun eigen bronnen. De module trekt geen verlofsaldo af en beslist
niet of iemand vrij mag. Een vertrek maakt een vervanger onbeschikbaar in het
actuele beeld; het wist geen taak of historie. De volledige offboardingketen
en overdracht van deze overige verantwoordelijkheden blijven vervolgwerk.

De bediening staat in WorkOS als **Afwezigheid en overdracht**, bereikbaar vanuit
Ondernemerssturing. `werk-overdracht.test.js`, `werk-overdracht-http.test.js`
en `werk-overdracht.e2e.js` toetsen persoonsambiguïteit, tijdelijke rollen,
bronwijziging, persoonlijke acceptatie, herhaling, herstart, intrekking en de
bediening door twee accounts op 390 en 1440 pixels. Bestaande praktijk-, project-
en gebeurtenisproeven bewaken de gewijzigde schrijvers. Dit vervangt geen
PostgreSQL-productieproef of volledige releasekwalificatie in APPWERKT.

De route-inventaris en afgeleide registers zijn opnieuw gemeten. Voor
aanroepdekking zijn de echte route- en schermjournalen van geslaagde main-run
`48938826764` (bron `5503f2e80c1612eafea5bdb164fb34cae5af85b4`) gecombineerd
met de nieuwe lokale HTTP-proeven voor ondernemen, facturatie, uren en
overdracht. Die unie raakt 5658 van 5658 huidige routes. `DEKKING.json` bewaart
de invoerhashes en meldt nadrukkelijk dat dit geen volledige actuele groene
CI-ronde is. De normen zijn niet aangepast. De nieuwe routes zijn opgenomen
bij de bestaande WorkOS-deur in de credentialinventaris: hun cache-uitzondering dient voor
actuele bron- en rechtencontrole; zij geven geen nieuw toegangsgeheim uit.

De 17 nieuwe testbestanden uit §120–123 zijn daarnaast met concrete
bronmutaties beproefd: een groene nulproef, een werkelijk falende assertie
op de aangebrachte fout en een groene herproef na bronherstel. De fouten raken
onder meer het afgesproken bedrag, emissieberekening, openstaand saldo,
factuurvoorbeeld, de dertiende kasweek, geaccepteerd meerwerk, zelfgoedkeuring
van uren en het persoons-id bij taakoverdracht. `MUTATIES.json` bewaart de
bron- en toetshashes. Dit bewijst gevoeligheid voor deze fouten, geen volledige
functionele dekking of gereedheid van alle 73 onderdelen.

## 124. Creditnota’s, resterende vordering en terugbetaalopgaven

De bestaande WorkOS-factuurketen ondersteunt nu volledige en gedeeltelijke
creditnota’s. Een financieel bevoegde entiteitseigenaar kiest per oorspronkelijke
factuurregel een bedrag inclusief btw en legt de reden vast. Het voorbeeld
toont de resterende vordering en een eventuele terugbetaling. De bevestiging
is gebonden aan de actuele factuur, afwikkelingshistorie, persoon en invoer.
Nieuwe of gewijzigde ontvangsten, geschillen en credits maken een oud
voorbeeld ongeldig. Een actuele verkoperspoort gaat ook vóór een herhaalbon.

De canonieke factuurmotor boekt een afzonderlijk negatief document met een
uniek nummer, de oorspronkelijke partijen en een verwijzing naar het origineel.
De oorspronkelijke factuurregels en bedragen blijven staan. Creditbedragen
kunnen de resterende oorspronkelijke regel niet overschrijden. De btw wordt
cumulatief in hele centen verdeeld: bij meerdere kleine deelcredits neemt een
volledige correctie exact de oorspronkelijke btw terug. De fiscale teller en
herkomst gebruiken de bewaarde verdeling. Niet-sluitende oude regelbronnen
worden geweigerd voordat een nummer wordt uitgegeven.

Een credit is geen uitgevoerde betaling. De oorspronkelijke afwikkeling bewaart
ontvangsten, credits, terugbetaalopgaven en herstel afzonderlijk. Een terug te
betalen saldo verschijnt bij de verkoper als uitgaande post en bij een gekoppelde
zakelijke koper als inkomende post; de creditnota zelf telt niet dubbel mee.
Een oude betaalnotitie blijft een expliciet benoemde beginstand, geen bankbewijs.
Bij een terugbetaalverplichting geeft de ondernemer de afgesproken datum op.
Een uitgevoerde terugbetaling kan daarna worden genoteerd met datum,
afschriftreferentie en reden. Correctie bewaart de oude opgave. Een ontvangst
ongedaan maken terwijl de daarvan afhankelijke terugbetaalopgave nog geldt,
wordt geweigerd. Geen van deze stappen verstuurt een bericht of voert geld uit.

De bediening staat bij **Factuurafwikkeling openen** in Ondernemerssturing.
Creditnota’s zijn daar als PDF te downloaden. De gedeelde PDF-schrijver
ondersteunt nu meerdere pagina’s, zodat alle maximaal zestig factuurregels en
de correctiereden behouden blijven. De eerste en laatste pagina van een
zestigregelig voorbeeld zijn gerenderd en visueel gecontroleerd.

`factuur-creditnota.test.js` beproeft deelcredits, gemengde tarieven,
afrondgrenzen, terugbetaalrichting, correcties, bronbinding en de volledige PDF.
`ondernemen-factuur-http.test.js` beproeft gelijktijdige aanroepen, inhoudsconflict,
herhaling na meerdere harde herstarts, actuele rechten en de kasprojectie.
`ondernemen-financien.e2e.js` doorloopt op 390 en 1440 pixels facturatie,
deelontvangst, creditnota, download en terugbetaalopgave; een laat antwoord uit
een vorige werkruimte wordt geweigerd. Gerichte regressieproeven omvatten
debiteuren, crediteuren, btw-aangifte en fiscale herkomst. Bankreconciliatie,
grootboekafsluiting en productievalidatie blijven afzonderlijke vervolgstappen
van B01; deze uitbreiding verklaart die niet voltooid.

## 125. Betaalopgaven afstemmen met de rekening van de entiteit

WorkOS verbindt de canonieke betaalopgave nu met een bestaande mutatie op de
RTG-rekening van dezelfde Concern-entiteit. De eigenaar wordt opnieuw bepaald
via werkruimte, Concern, Onderneming en zaak; een door de browser opgegeven
rekening, verkoper of actor geeft geen bevoegdheid. De huidige persoonlijke
financiële rechten gelden ook vóór het teruggeven van een herhaalbon.
Ontbreekt een zakelijke RTG-rekening, dan toont het scherm dat de bron ontbreekt.
Deze functie opent geen rekening en zet geen bankproduct aan.

De bank bewaart haar eigen toewijzingen en herstelhistorie op de rekening.
Facturatie blijft eigenaar van factuur, ontvangsten en terugbetaalopgaven.
Eén opgave wordt als geheel gekoppeld; meerdere opgaven mogen samen één
rekeningmutatie verdelen zolang het totaal binnen het mutatiebedrag blijft.
Een tweede actieve koppeling voor dezelfde opgave wordt geweigerd, ook vanuit
een andere opdracht. Bedrag, richting, actuele opgave, rekeningbron, persoon,
toelichting en bestaande reserveringen zijn aan het voorbeeld gebonden.
Koppelen verplaatst geen geld en wijzigt geen factuur- of banksaldo.

Interne overboekingen en incasso’s dragen de betekenis van het RTG-grootboek.
Een uitgaande SEPA-mutatie telt alleen mee met precies één passende,
afgewikkelde betaalopdracht, afgeronde interne afwikkeling en zonder
terugboeking. Ingediend, onbekend, mislukt, teruggeboekt of een afwijkend bedrag
is geen bevestiging. Stortingen, tarieven en andere niet ondersteunde soorten
blijven zichtbaar en kunnen niet als klantbetaalbewijs worden geselecteerd.
De ondernemer bevestigt zelf de relatie met tegenpartij en referentie.

Herstel van een betaalopgave of wijziging/verlies van de rekeningbron maakt een
koppeling zichtbaar ongeldig. Een expliciete ontkoppeling met reden bewaart de
oude toewijzing en maakt het gereserveerde bedrag vrij. Ook bij een verdwenen
rekeningmutatie blijft dat herstel mogelijk. De bestaande factuurretentie mag
geen factuur met afwikkelingshistorie verwijderen; gecontroleerd archiveren is
vereist voordat die limiet wordt overschreden. Rekeningtoewijzingen reserveren
ruimte voor hun eigen herstelhistorie. Het afschrift heeft paginering met een
zichtbaar totaal, zodat vijftig getoonde regels niet als volledige rekening
worden voorgesteld.

De bediening staat in dezelfde factuurafwikkeling als creditnota en ontvangst.
`bank-entiteit-afstemming.test.js` beproeft verdeling, dubbele claims, bronbinding,
SEPA-onzekerheid, herstel en paginering. `ondernemen-bank-http.test.js` gebruikt
de bestaande bank- en concernpoorten en beproeft gelijktijdige aanroepen,
herhaling, meerdere harde herstarts, verschillen na bronherstel en actuele
persoonlijke rechten. `ondernemen-financien.e2e.js` bedient de koppeling op
390 en 1440 pixels; een gewijzigd formulier vraagt opnieuw een voorbeeld.
De regresstoetsen omvatten de bestaande bank, zuivere rekeninginzage,
entiteitbetalingen, factuurketen en retentie.

Dit is afstemming van WorkOS-betaalopgaven met de RTG-rekening. Externe
bankafschriftimport, kosten- en loonreconciliatie, een volledig ondernemings-
grootboek, periodeafsluiting en intercompany blijven afzonderlijke onderdelen
van B01. Een afstemming sluit die administratie niet automatisch af en is geen
liveproviderkwalificatie. De bouw van de volledige 73 onderdelen loopt door.

## 126. Betaalafspraken, termijnen en dezelfde kasbron

Bij de oorspronkelijke WorkOS-factuur kan de financieel bevoegde ondernemer
nu een betaalafspraak vastleggen, wijzigen en stoppen. De klantbevestiging,
afsprakendatum, reden, persoon en termijnen blijven als afzonderlijke versie
bewaard. Dit is de opgave van de ondernemer over het klantakkoord, geen
gekwalificeerde handtekening of bewijs van ontvangst. Het voorbeeld is gebonden
aan de actuele factuur, haar afwikkeling en de eerdere afspraken; bevestigen
vraagt opnieuw de actuele verkoper, persoonlijke rechten en duurzame bundel.
Een herhaling maakt geen tweede versie, ook niet na een harde herstart.

De termijnen verdelen precies het onbetwiste openstaande bedrag in hele centen.
Datums moeten geldig en oplopend zijn en op of na het vastgelegde klantakkoord
liggen. De oorspronkelijke factuur en vervaldatum veranderen niet. Ontvangsten
na de afspraak verminderen eerst de oudste open termijn; credits verminderen
eerst de laatste. Deze verdeling staat ook in het scherm. Terugbetaalopgaven
bij een credit heropenen geen ontvangtermijn. Als niets onbetwist resteert,
meldt het scherm dat er geen onbetwiste termijnen meer openstaan; het maakt daar
geen zelfstandige bankbevestiging van.

Een herstelde ontvangst, nieuwe betwisting of gewijzigde oorspronkelijke bron
maakt het schema ongeldig tot de ondernemer het opnieuw beoordeelt. Het oude
akkoord blijft leesbaar. De financiële projectie valt dan zichtbaar terug op
de oorspronkelijke factuurdatum en het actuele saldo; er blijven geen
onbevestigde termijndata in de kas staan. Stoppen bewaart de eerdere versie en
wist geen vordering. De oude betaaldknop weigert facturen met betaalafspraken:
ontvangst en herstel volgen de bestaande afwikkeling. Retentie bewaart ook een
factuur die al afspraken maar nog geen betaalopgaven heeft.

Debiteuren en crediteuren lezen dezelfde projectie: elke resterende termijn
is een herkenbare post, met de oorspronkelijke factuur als bron. Een betwist
restbedrag staat afzonderlijk op de oorspronkelijke vervaldatum en telt niet
als verwachte ontvangst. De bestaande dertienwekenberekening gebruikt deze
posten zonder een tweede kasberekening. Ook een termijnschema dat een eerdere
vervaldatum vervangt, blijft daardoor zichtbaar in de juiste week.

De bediening staat in **Factuurafwikkeling openen**, onder **Betaalafspraken**.
Er zijn maximaal zestig termijnen per afspraak en een begrensde versiehistorie,
met ruimte gereserveerd om de laatste afspraak te kunnen stoppen. Er worden
geen berichten verstuurd. De herinnerings- en communicatieketen blijft een
vervolgonderdeel van B03; automatische incasso, juridische inning en externe
akkoordverificatie zijn hier niet toegevoegd.

`factuur-betaalregeling.test.js` beproeft de exacte verdeling, ontvangst/credit,
geschillen, bronwijziging, historie, invoergrenzen, duurzame opslag en de oude
betaaldknop. De gerichte financiële regressiebatch slaagt met 60 proeven.
`ondernemen-betaalregeling-http.test.js` slaagt met vier ketenproeven, waaronder
gelijktijdige aanroepen, meerdere harde herstarts, kasdoorwerking en ingetrokken
rechten. De bestaande factuur- en afstemmingsroutes slagen in twaalf
regressieproeven. `ondernemen-financien.e2e.js` bedient het schema op 390 en
1440 pixels en doorloopt daarna credit en terugbetaalopgave.

Vier gerichte bronmutaties bevestigen deze proeven: een extra cent in de
termijnprojectie wordt door unit-, HTTP- en browserproeven gevonden; het
wegnemen van retentiebescherming voor betaalafspraken door de opslagproef.
Elke nulproef en herstelproef slaagt. Build, norm en deltapoort slagen; de
acht betrokken registerbestanden slagen in 78 controles.

## 127. Debiteurenopvolging via RTMail en beheerbare klantcontacten

B03 verbindt nu factuurafwikkeling, geschil, betaalafspraak en herinnering.
Het herinneringsvoorbeeld gebruikt dezelfde canonieke openpostprojectie als
Onderneming. Alleen onbetwiste bedragen met een verstreken vervaldatum komen
in de tekst; toekomstige termijnen en betwistingen blijven erbuiten. Een
betaalafspraak die herbeoordeling vraagt, blokkeert verzending. Het voorbeeld
bindt de volledige factuurbron, kalenderdag, contactpersoon, afzender en tekst.
Een gewijzigde ontvangst, credit, afspraak of klantcontact vraagt een nieuw
voorbeeld en expliciete bevestiging.

De nieuwe financiële poort controleert zowel het persoonlijke RTG-account als
hetzelfde gekoppelde WorkOS-lid, de huidige financiële rechten en de bestaande
entiteitseigenaar. De afzender volgt de bestaande RTMail-identiteitslaag. De
ondernemer verzendt vanuit zijn persoonlijke postvak, niet impliciet vanuit
het zaakpostvak. De ontvanger is een geselecteerd, opgeslagen klantcontact met
een intern RTMail-adres. Vrije ontvangers, externe e-mail, automatische
verzending en incassomaatregelen zijn hier niet aangesloten.

RTMail blijft eigenaar van bericht, integriteitszegel en ontvangst. Een nieuwe
begrensde verzendontvangst binnen die bron voorkomt dubbele post, ook bij
herhaling nadat het bericht is verwijderd. De ontvangst wordt vóór save en de
bestaande na-bezorgingsregels geregistreerd. De factuur bewaart uitsluitend de
berichtverwijzing en relevante ontvangstmetadata; er ontstaat geen tweede
mailbox. Bericht, factuurverwijzing en persoonlijke WorkOS-herhaalbon gaan
samen door de duurzame bundel. Een factuur krijgt maximaal één herinnering per
UTC-kalenderdag; de historie blijft behouden bij retentie. De oude betaaldknop
mag een factuur met herinneringen niet buiten de afwikkelingshistorie sluiten.
De ontvangst bevestigt interne vastlegging, geen lezing, betaling of externe
bezorging. PostgreSQL- en live-providerkwalificatie volgen niet uit deze proef.

In **Klanten en verkoop** zijn nu maximaal twintig contactpersonen per klant
te beheren. De bestaande klantlijst blijft de bron. Een bronafdruk voorkomt
het overschrijven van een intussen veranderde contactlijst; een nieuwe
bewerkingssleutel onderscheidt een bewuste wijziging van een retry. Daardoor
kan de ondernemer een adres ook direct terugzetten naar een eerder gebruikt
adres. De nieuwe contactingang controleert huidige klantrechten vóór een
herhaalantwoord, en bewaart wijziging en actorbon duurzaam samen. Oude
contactbewerkingen veranderen dezelfde bron en maken het nieuwe formulier
ongeldig wanneer diens bronafdruk niet meer klopt.

De factuurbediening toont **Betalingsherinnering**, het huidige bedrag, de
ontvanger, het complete berichtvoorbeeld en de eerdere RTMail-verwijzingen.
Wijziging van de invoer trekt de bevestigingsknop in. Het klantformulier en
de herinnering bewaken tevens sessie- en modulewissels.

Bewijs: zes factuurherinneringsproeven en drie RTMail-herhaalproeven; de
financiële/postregressiebatch slaagt met 73 proeven (dit aantal is geen
verklaring over de 73 productonderdelen). De herinnerings-HTTP-keten slaagt
met drie proeven voor bronnen, gelijktijdigheid, meerdere harde herstarts,
postvakisolatie en intrekking. Drie contactketenproeven bewaken bronversies,
invoergrenzen, twee herstarts en huidige rechten. Het volledige contact- en
herinneringspad wordt bediend op 390 en 1440 pixels; de bestaande financiële
schermketen slaagt daarnaast op beide formaten. De bestaande factuur-,
betaalafspraak- en rekeningafstemmings-HTTP-ketens slagen in zestien proeven.

De bredere 73-delige opdracht blijft open. Onder meer externe
communicatiebezorging, afschriftimport, kostenreconciliatie en periodeafsluiting
vragen verdere aansluiting en bewijs; dit increment verklaart die niet af.

## 128. Dubbele facturen en intrekbare uitgavegoedkeuringen

B07 en H04 zijn verder verbonden met de bestaande uitgavenadministratie.
Een genormaliseerd factuurnummer met hetzelfde IBAN kan binnen een werkruimte
niet opnieuw worden ingediend, ook niet met een nieuwe herhaalsleutel, een
andere indiener, een anders gespelde begunstigde of een gewijzigd bedrag.
De weigering verwijst naar de oorspronkelijke uitgave. Zonder IBAN of
factuurnummer is die controle niet uitvoerbaar; de bediening vermeldt dat.
Een rekening is geen zelfstandig geverifieerde leveranciersidentiteit en deze
controle claimt geen herkenning van alle mogelijke dubbelen tussen bedrijven.

De canonieke regelpoort toetst uitgavegoedkeuringen opnieuw aan actief
lidmaatschap, huidige rollen, functiescheiding, het goedgekeurde bedrag en de
tekengrens. Nieuwe goedkeuringen bewaren tevens een afdruk van roltoekenningen,
tekengrens en entiteitskoppeling. Een nieuwe roltoekenning maakt een eerder
ongeldig akkoord daardoor niet vanzelf geldig. Oude goedkeuringen zonder die
afdruk behouden hun historie en worden aan de huidige rechten getoetst.
Getekende contractvoorwaarden worden door deze uitgaveregel niet gewijzigd.

Het uitgavendossier toont de afzonderlijke goedkeuringen en de reden waarom
zij niet meer meetellen. De goedkeurder kan zijn eigen akkoord intrekken;
een persoonlijk financieel beheerder kan ook herbeoordeling afdwingen.
Versiecontrole, expliciete bevestiging, reden, actor en een duurzame herhaalbon
bewaken de intrekking. De oorspronkelijke uitgave en haar kosten verdwijnen
niet. Een nieuwe beoordeling krijgt een nieuwe historische regel. De
bestaande betaalpaden vragen opnieuw de canonieke goedkeuringsstand.

Een betaalstart vanaf een entiteit wordt duurzaam genoteerd vóór de bankaanroep.
Vanaf dat moment mag intrekking niet suggereren dat de betaling wordt
teruggedraaid. Een onbekende bankuitkomst laat de start staan en maakt geen
nieuwe betaalnotitie. Herhaling blijft aan dezelfde uitgave en entiteit
gebonden; een voltooide notitie krijgt een actor- en verzoekgebonden betaalbon.
Actuele persoonlijke geldrechten worden vóór die bon opnieuw gecontroleerd.
De bestaande SEPA-statussemantiek en afstemming van onbekende provideruitkomsten
vragen nog verdere uitwerking binnen B01/B08; deze stap kwalificeert geen
nieuwe externe betaalrail of PostgreSQL-transactie.

Bewijs op 16 december: vijf kern-/leeszuiverheidsproeven, twee proeven voor de
wachtende bankaanroep en actuele rechten vóór de betaalbon, en zeventien
HTTP-proeven voor uitgaven, tekenlimieten, samen tekenen, entiteitbetalingen
en de nieuwe intrekkingsketen slagen. De nieuwe keten omvat gelijktijdige
herhaling, harde herstarts, vreemde werkruimtes, rolintrekking, ontbrekende
bevestiging en verouderde versies. De bediening op 390 en 1440 pixels en de
bestaande uitgavenbediening slagen. Het controledossier gebruikt de gewone bedieningstypografie. Vier gerichte
foutproeven zijn onderschept: gewijzigde bevoegdheid, ontbrekende stop na
betaalstart, dubbele factuur en een cent verschil in het getoonde bedrag.
Elke proef heeft een geslaagde uitgangs- en herstelronde; beide schermformaten
zijn daarin opnieuw bediend en de mobiele uitsnede is bekeken.

De bouw van alle 73 onderdelen loopt door. De koppeling met contracteigenaren,
licenties en hun opzegdeadlines volgt in het volgende bouwdeel.

## 129. Contracteigenaar, licentiegebruik en gekoppelde uitgaven

B07 gebruikt nu de bestaande contractbibliotheek als ingang voor operationeel
beheer. Een persoonlijk bevoegd lid kiest een actieve interne eigenaar,
koppelt met IT-rechten een bestaande licentie en legt een onderbouwd
beheerbesluit vast. De beheerhistorie bewaart afzonderlijke gebeurtenissen op
het contract; voorwaarden, ondertekeningen en contractstatus blijven intact.
Een gewijzigde contractbron, kalenderdag of zichtbare licentiestand maakt een
oud beheervoorstel ongeldig. Wijziging en beperkte actorbon worden duurzaam
samen bewaard; actuele rechten staan vóór herhaling. De bon bevat geen
licentieprijs of personeelslijst die na rechtenintrekking kan uitlekken.

De bestaande contractklok berekent de opzegdag. Bij een verstreken termijn
vraagt **Opzegging voorbereiden** een expliciete erkenning dat tijdigheid niet
is aangetoond. Het besluit verstuurt geen bericht en sluit geen contract.
Ongeldige historische datums of termijnen leveren geen deadline of crash op;
nieuwe contractinvoer controleert de kalenderdatums en hun volgorde. Een niet
ingevulde begindatum blijft onbekend, in plaats van automatisch vandaag te
worden. De bediening biedt daarvoor ook het beginveld.

Het dossier leest aantallen uit de canonieke IT-licentie: gekocht, toegewezen,
vrij, te veel en toewijzingen aan niet-actieve leden. Dit is administratieve
toewijzing, geen gemeten softwaregebruik. De jaarprijs blijft een opgave en
wordt niet naast bestaande facturen nogmaals als kosten geboekt. Het bestaande
licentieformulier kan voortaan ook nul aangekochte licenties vastleggen en
weigert negatieve of gebroken aantallen. Een vertrokken contracteigenaar blijft
zichtbaar met de melding dat het lid niet meer actief is.

Vanuit een actief contract kan een mens een leveranciersfactuur indienen via
de bestaande uitgavenroute. Actuele contractrechten en de voorwaardenversie
bewaken de verwijzing; bedrag, factuurnummer en IBAN komen expliciet van de
factuurinvoer. De contractprijs wordt niet als factuurbedrag aangenomen. Het
contract krijgt geen tweede uitgavenboek. Hetzelfde factuurnummer bij hetzelfde
contract wordt ook bij een veranderd IBAN tegengehouden. Goedkeuring en betaling
blijven afzonderlijke handelingen met de bestaande functiescheiding.

De vier contractketenproeven slagen voor gelijktijdigheid, herstarts,
ongewijzigde voorwaarden, gewijzigde licenties, nul aantallen, verstreken
opzegtermijn, uitdiensttreding, dubbele facturen, werkruimte-isolatie en
intrekking van IT- en contractrechten. Het gehele pad is op 390 en 1440 pixels
bediend. De gerichte kern- en bestaande contractregressies slagen; de laatste
formulierindeling gebruikt de bestaande centrale veldgroep. Zes gerichte
foutproeven zijn onderschept: gewijzigde goedkeuringsmacht, omzeilde
duplicaatcontrole, een onjuist bedrag, een genegeerde opzegtermijn, een
genegeerde bronversie en een onjuist vrij licentieaantal. Iedere proef slaagde
vooraf en na bronherstel en faalde op de bedoelde bewering na de bronmutatie.
De gezamenlijke registercontrole slaagt na vernieuwing van de mutatie-inventaris,
handelingsklassen en mutatiesemantiek. Alle 78 statische huisregels en de
normcontrole slagen; de normen zijn ongewijzigd. De echte routejournalen raken
5666/5666 routes. Dit is een gemengde waarnemingsunie, geen bewijs van een
volledige groene CI-ronde of productiegeschiktheid. De eerdere CI-fout in het
downloaden van financiële PDF's is hersteld met de stream-ingang die ook bij
een op afstand gestarte browser werkt; beide financiële schermproeven slagen.

Nog niet aangesloten: werkelijke gebruikstelemetrie van softwareleveranciers,
externe opzegbezorging, automatische abonnementsincasso en de brede B01-
periodeafsluiting. De volledige 73-delige bouwopdracht blijft open.

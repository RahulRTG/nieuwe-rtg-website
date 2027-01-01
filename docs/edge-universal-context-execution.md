# RTG Edge — Universal Context & Execution Architecture

Doelarchitectuur en eerste code-audit, 27 december 2026. Bronbasis: checkout
`8d0d3f9f2ed95d793fd85a51a5e6c63d90884d85`, branch `codex/volwassen-schermen`, met
lokale wijzigingen. Dit is geen kwalificatie van productie of van alle applicaties.

## Productbesluit

Edge organiseert RTG rondom menselijke intentie. Het verbindt toegestane context,
het doel van een mens, werkelijk beschikbare mogelijkheden, bevoegde uitvoering
en aantoonbare resultaten. De capsule is de bediening hiervan, niet de omvang
van het systeem. Rahul is de persoonlijke intelligentie die Edge kan gebruiken;
Edge moet ook via directe bediening en zonder taalmodel functioneren.

Het doel omvat LivingOS, WorkOS, TravelOS, FoundationOS, LibraryOS en PersonalOS.
Domeinen blijven eigenaar van hun werkelijkheid, rechten en veranderingen. Edge
wordt geen tweede database, rechtenstelsel, algemene objecttabel of zelfstandig
boekingssysteem. De bestaande Native Intelligence-standaard in
[INTELLIGENTIE.md](../INTELLIGENTIE.md) en de grenzen in [EDGE.md](../EDGE.md),
[AUTHORITY.md](../AUTHORITY.md) en [EXECUTIE.md](../EXECUTIE.md) blijven leidend.

```mermaid
flowchart TD
  I[Scherm · selectie · spraak · documenten · gebeurtenissen · toegestane sensoren]
  C[Edge: context · intentie · kennis · besluitvorming]
  T[SecurityOS: bestaande identiteit · beleid · toestemming · risico]
  P[Plan met voorwaarden, kosten, afhankelijkheden en bewijsvereisten]
  R[Rust-adapter]
  A[AI-adapter: interpretatie en voorstellen]
  W[Workflow-adapter]
  D[Domeineigenaren: LivingOS · WorkOS · TravelOS · FoundationOS · LibraryOS · PersonalOS]
  V[Verificatie · herstel of escalatie · audit · toegestane feedback]
  I --> C --> T --> P
  P --> R --> D
  P --> W --> D
  P --> A --> T
  D --> V --> C
```

SecurityOS is hier de architecturale naam voor de samenhang van bestaande
poorten. Eén diagram bewijst niet dat iedere uitvoeringsroute die poorten al
passeert. AI levert geen toestemming en bepaalt niet zijn eigen verificatie.

## Wat de code nu draagt

`Aanwezig` betekent hieronder dat de bouwsteen in de huidige code is gelezen.
`Gedeeltelijk` betekent geen complete Edge-keten. Alleen de expliciet genoemde
tests verderop zijn in deze werkronde opnieuw uitgevoerd.

| Verantwoordelijkheid | Bestaande basis | Ontbrekende verbinding / kwalificatie |
|---|---|---|
| Context Engine | `public/shared/adaptief/register.js`, `server/kern/stuur/menscontext.js` | Gedeeltelijk: scherm, selectie en interactie; niet universeel zicht op andere apps |
| Semantic Engine | `server/kern/stuur/resolver.js`, modelinterpretatie via `server/ai.js` | Gedeeltelijk: geen aangetoonde multimodale betekenislaag over alle bronnen |
| Intent Engine | Resolver en gescheiden intentie/context in `menscontext.js` | Intentiehypothese, expliciet doel en wijziging van doel als één gebruikersketen kwalificeren |
| Entity Engine | `menscontext-ref.js`, `menscontext-opzoek.js` | Domeinverwijzingen aanwezig; overige domeinen aansluiten via hun eigen opzoeker |
| Relationship Engine | `menscontext-relatie.js`, Loop Fabric-bronadapters | Geen universele relationele dekking; geen centrale generieke kennisgraaf toevoegen |
| Knowledge Engine | `server/kern/library/loop-source.js`, Loop Fabric recall | Gedeeltelijk: brongebonden kennis; zoekdekking, actualiteit en uitlegrechten meten |
| Temporal Engine | `menscontext-vers.js`, afhankelijkheden in `plan.js` | Contextverval aanwezig; deadlines en hervatting niet als volledige Edge-keten bewezen |
| Spatial Engine | Kaart- en domeincontext | Geen algemene locatie-intelligentie aangetoond; apparaatondersteuning en toestemming nodig |
| Memory Engine | Domeingegevens en `loop-fabric/recall-query.js` | Schermcontext is bewust vluchtig; langdurig geheugen vereist eigen doel, bewaartermijn en intrekking |
| Capability Engine | `scripts/executionmap.js`, `EXECUTION_MAP.json`, live `stuur/beleid.js` | Bestaande projectie is niet het volledige universele actiecontract |
| Reasoning Engine | Modelketen, `plan.js`, bestaande contractprojecties | Onderscheid argumentatie en vastgestelde feiten; onafhankelijk bewijs per beslissingssoort |
| Planning Engine | `server/kern/stuur/plan.js` | Afhankelijkheden en live beleidsweging aanwezig; duurzaam uitvoeringsplan over domeinen niet universeel bewezen |
| Decision Engine | `stuur/beleid.js`, planweging, domeinpoorten | Edge presenteert afwegingen; eigenaar beslist over effect en bevoegdheid |
| Prediction Engine | `stuur/gevolgcontract/voorspelling.js` | Verwachte effectklassen zijn geen betrouwbare voorspelling van omzet, capaciteit of gedrag |
| Simulation Engine | `stuur/plantweeling.js`, `command/simulatie.js` | Tijdelijke Plan Twin; geen actuele productiekopie of beschikbaarheidsgarantie |
| Policy Engine | `stuur/beleid.js`, `goedkeuring.js`, `mandaatpoort.js` | Mandaatpoort standaard schaduw; huisbrede afdwinging niet claimen |
| Execution Engine | `server/kern/stuur.js`, `server/routes/stuur.js`, native motor | Bestaande gecontroleerde uitvoeringsweg; geen universele Rust-dispatcher voor alle Edge-acties |
| Verification Engine | `server/effectbon.js`, `stuur/waarborgcontract.js` | Invarianten en blinde zones; positieve domeinpostcondities en externe acceptatie blijven afzonderlijk nodig |
| Recovery Engine | `command/transactie.js`, domeinherstel | Terugweg moet per actie bewezen zijn; een kandidaat-tegenactie is geen rollbackgarantie |
| Learning Engine | `loop-fabric/learning-eligibility.js`, constitution en bronadapters | Alleen toegestane feedback; geen ongecontroleerde beleids- of modelwijziging |

Deze twintig verantwoordelijkheden vormen een ontwikkel- en testindeling, geen
opdracht voor twintig services. Horizon combineert Temporal, Prediction,
Simulation en Decision; het is geen eenentwintigste eigenaar van gegevens.

### Meetbare inventaris, geen verzonnen dekking

De gelezen `EXECUTION_MAP.json` bevat 5.593 capabilityrijen en rapporteert 181
bereikbare rol/route-paren. Het is een bestaande bouwprojectie van POST-routes,
geen live routermeting en geen inventaris van complete gebruikersprocessen.
Het bronstempel daarin dateert van 21 december 2026. GET, overige werkwoorden,
clientacties, apparaatfuncties en externe mogelijkheden zijn daarmee niet compleet.

De huidige algemene appcatalogus exporteert 90 unieke app-ID's; de afzonderlijke
Foundation-catalogus bevat 58 rijen. Die aantallen mogen niet worden opgeteld tot
een bewezen appaantal: verschillende catalogi en definities kunnen overlappen.
De aangeleverde 114 is daarom nog geen geverifieerde noemer voor deze audit.
Een vervolginventaris moet installatie, scherm, domein en uitvoerbare applicatie
onderscheiden en onbereikbare of onbevoegde mogelijkheden apart tonen.

Een gezaghebbende definitie van RS-5 is in de onderzochte broncode en documenten
niet gevonden. De tien genoemde beveiligingsdoelen blijven in scope; een claim
van RS-5-conformiteit wacht op de bijbehorende bron en toetscriteria.

## Eén universeel actiecontract, afgeleid van bestaande bronnen

Breid de bestaande compiler en domeincontracten uit. Maak geen tweede handmatig
register. Een declaratie beschrijft een mogelijkheid; het live domeinbeleid beslist
bij uitvoering opnieuw. Ontbrekende informatie blijft expliciet onbekend.

| Gewenst veld | Bestaande aansluiting | Werk dat nodig blijft |
|---|---|---|
| Action ID | Capability/pad, rol en clientdeclaratie | Stabiele identiteit met eigenaar, werkwoord en contractversie; aliasbeheer |
| Input schema | Domeinvalidatie | Machineleesbaar schema per actie; geen schema raden uit formulierlabels |
| Output schema | Domeinrespons | Resultaat, bewijs, gedeeltelijke uitkomst en onbekende status apart beschrijven |
| Permissions | Live `beleidVoor`, sessie en domeinpoorten | Actor-, organisatie- en resourcebereik; iedere stap opnieuw toetsen |
| Preconditions | `waarborgcontract.projecteer` uit gevolgcontract | Verklaring koppelen aan live toets; veranderd object maakt voorbereiding ongeldig |
| Risk level | Bestaande frictie en gezagsnoemer | Per geval berekenen; geen parallelle risicoschaal |
| Side effects | Gevolgcontract en effectbon | Ook externe effecten en ontbrekende meetdekking verklaren |
| Cost | Bestaande kostenlagen | Domeinofferte, valuta, plafond, geldigheid; onbekend is niet gratis |
| Reversibility | Herstelprojectie en domeinherstel | Geteste compensatie met voorwaarden en deadline; onomkeerbaar expliciet |
| Confirmation | Servervoorstel en bestaande bevestigingspoort | Binden aan exact plan, actor, gegevensversie en kosten; wijziging vereist nieuw akkoord |
| Verification | Postcondities, invariantcontrole, actiebewijs | Positieve nameting en externe ontvangst waar nodig; onbekend is niet klaar |
| Version | Bronstempels en contracten | Incompatibiliteit, verval en migratie van lopende plannen kwalificeren |

Contractversie en beleidsversie moeten bij het uitvoeringsbewijs passen. Een oude
catalogus, ingetrokken toestemming, verdwenen leverancier of gewijzigde prijs
verandert de beschikbare uitvoeringsroute. Edge toont dan waarom voortzetting
wacht en bereidt alleen een toegestane nieuwe route voor.

## Context en continuïteit

Visuele, document-, persoonlijke, zakelijke, tijd-, geografische, relationele,
veiligheids-, financiële en apparaatcontext mogen uitsluitend samenkomen voor
het betreffende doel en binnen het bevoegdheidsbereik. Gebruik bestaande
`PRESENTATION_CONTEXT`, `OBJECT_REFERENCE` en `PENDING_INTERACTION`; een open
clientdialoog is nooit een servergoedkeuring.

Elke bronadapter moet herkomst, doel, vertrouwensdomein, versheid en toegestane
velden leveren. Onvertrouwde documenten en schermteksten zijn gegevens, geen
instructies. Objecten worden bij de eigenaar opnieuw gelezen. Persoonlijke
notities worden niet stilzwijgend tot betrouwbare feiten of gedeeld geheugen.

Apparaatoverdracht vraagt een duurzaam procesobject met versie, open stappen,
servergoedkeuringen, resultaatverwijzingen en actorbinding. Synchroniseer niet
blind alle ruwe scherminhoud. Op het nieuwe apparaat worden sessie, vertrouwen,
rechten en resterende toestemming opnieuw gecontroleerd. Intrekking werkt ook
na overdracht en hervatting. De huidige vluchtige contextbrug bewijst dit nog niet.

De PWA ziet niet automatisch andere applicaties, de volledige scherminhoud of
sensoren. Toon uitsluitend beschikbare invoervormen. Offline voorbereiding mag;
een mutatie krijgt geen fictieve bevestiging omdat de verbinding wegvalt.

## Motoren en autonomie

Rust draagt geschikte deterministische validatie, verwerking en uitvoering; AI
interpreteert taal en stelt plannen voor; workflows bewaken procesvoortgang.
Gebruik bestaande motoradapters en de bestaande uitvoeringsgrens. Een werkende
native rekenroute is geen bewijs dat Edge alle domeinacties via Rust uitvoert.

Een adaptercontract vraagt dezelfde invoer-/uitvoerversie, beleidsbinding,
idempotentie, foutbetekenis, deadline en verificatie, ongeacht lokaal, server of
achtergrond. Bij onzekere uitkomst eerst status opvragen met dezelfde operatie-ID;
niet opnieuw uitvoeren via een andere motor. Bij motoruitval alleen terugvallen
als die specifieke route aantoonbaar dezelfde toegestane eigenschappen behoudt.
Anders pauzeren met een hervatbaar proces en een eerlijke status.

De zes autonomieniveaus zijn productstanden, geen nieuwe bevoegdheidsladder:

| Niveau | Ervaring | Vereiste grens |
|---|---|---|
| 0 Observeren | Toegestane context begrijpen | Geen mutaties; minimale bronrechten |
| 1 Adviseren | Mogelijkheden met redenen tonen | Geen uitvoeringsclaim |
| 2 Voorbereiden | Plan, kosten en voorwaarden klaarzetten | Nog geen effect; voorbereiding heeft geldigheid |
| 3 Begeleid uitvoeren | Exacte handeling na toestemming | Bestaande serverbevestiging en live domeincontrole |
| 4 Gedelegeerd uitvoeren | Handelen binnen mandaat | Afgedwongen scope, budget, tijd, risico en intrekking |
| 5 Proactief coördineren | Toegestane ketens bewaken | Duurzame voortgang, begrensde herhaling, verificatie en escalatie |

Schaduwregistratie is onvoldoende voor niveau 4 en 5. Een instelling in de UI
kan deze niveaus niet inschakelen voordat de volledige serverketen ze afdwingt.
Geen algemene autonomieknop voor het hele ecosysteem.

## Horizon en de eerste volledige gebruikersketens

Horizon begint met expliciete scenario's: hogere vraag, leverancieruitval of drie
medewerkers afwezig. Elke uitkomst toont bronmoment, aannames, onzekerheden,
ontbrekende gegevens en bereik. Een simulatie legt geen voorraad, medewerker of
reservering vast. De bestaande Plan Twin is een begin, geen volledige Horizon.

Eerste kwalificatieketen: de bestaande TravelOS-reisaanvraag uit EDGE §14.4.
Scherm/selectie → doel → canonieke reisverwijzing → toegestane mogelijkheden →
plan → bewerken in de werkruimte → exact akkoord → domeinuitvoering → positieve
nameting → aantoonbare status. Rahul is optioneel; directe bediening moet dezelfde
keten kunnen doorlopen. Een ingediende aanvraag is nog geen boeking.

Tweede keten: de nieuwe reservering bij een ondernemer. De reservering wordt
opgehaald bij de eigenaar; klant, capaciteit, rooster, voorraad en afspraken
worden binnen hun afzonderlijke bevoegdheden gelezen. Edge presenteert conflict,
oplossing en kosten. Na benodigd akkoord voert WorkOS alleen toegestane stappen
uit. Een onbeschikbare leverancier of ontbrekende partner blokkeert de betreffende
stap. Iedere deelnemer levert zijn resultaatbewijs; gedeeltelijke uitvoering
blijft zichtbaar en krijgt domeinherstel of escalatie, geen generieke alles-is-klaar.

## Ontwikkeling en acceptatie

Geen van deze tien fasen wordt hier volledig afgesloten. Bouw in doorsneden;
vertrouwen en verificatie zijn vanaf de eerste stap onderdeel van de keten.

| Fase | Concrete oplevering | Vereist tegenbewijs / foutproef |
|---|---|---|
| 1 Context | Bestaande blikveldbrug over geselecteerde schermen | Verouderde selectie, vreemd object, bron zonder recht |
| 2 Capabilities | Afgeleide contractprojectie voor gekozen keten | Ontbrekend schema, conflict, verdwenen capability |
| 3 Execution | Eén echte native/domeinketen met adapterbewijs | Motoruitval, timeout na effect, dubbele operatie |
| 4 Trust | Alle ketenstappen door bestaande SecurityOS-poorten | Intrekking na voorbereiden en vóór effect; andere actor/organisatie |
| 5 Orchestration | Bestuurbaar meerstapsplan met deelresultaten | Tweede stap faalt; eerste effect blijft correct benoemd en hersteld |
| 6 Continuity | Duurzame hervatting en overdracht | Processtop, dubbele tab, verlopen apparaatvertrouwen |
| 7 Intelligence | Onderbouwde planning met en zonder model | Onjuiste interpretatie, promptinjectie, bronconflict, modeluitval |
| 8 Horizon | Domeinscenario met expliciete onzekerheid | Ontbrekende capaciteit, verouderde gegevens, geen mutatiepad |
| 9 Autonomy | Begrensde, serverafgedwongen delegatie | Budget overschreden, mandaat ingetrokken, kettingreactie gestopt |
| 10 Qualification | Onafhankelijke keten-, schaal- en beveiligingsbeoordeling | Eén exacte kandidaat, herstelproeven, toegankelijkheid en apparaatmatrix |

De beveiligingskwalificatie omvat onvertrouwde invoer, capability-autorisatie,
contextminimalisatie, identiteit en apparaatvertrouwen, replay/idempotentie,
uitvoeringslimieten, budget en bevestiging, geheugenherkomst, duurzame hervatting
en controleerbare audit. Geen nieuw eigen cryptografisch mechanisme ontwerpen;
integreer gevestigde controles via de bestaande beveiligingslaag.

Voor elk bewijs registreert de test actor, bronversies, scenario, verwachte
effecten, daadwerkelijk resultaat en niet-gemeten onderdelen. Een groene
moduletest is geen bewijs van een werkende mobiele gebruikersketen of live release.

## Werk uitgevoerd in deze ronde

De voorlopige scoregebaseerde Rust-rangschikking is verwijderd voordat hij werd
uitgeleverd. Die telde relevantie en handelingsgewicht bij elkaar op, in strijd
met EDGE §4, en was geen universele uitvoeringskoppeling. De eerdere visuele
wijzigingen blijven behouden. Prioriteit blijft verklaarbaar in de bestaande
volgorde: veiligheid, menselijk akkoord, kritieke toestand, lopende activiteit,
deadline, voortzetting en suggestie. Risico is geen relevantiescore.

In de bestaande Verification Engine is een concrete fout gecorrigeerd:
`waarborgcontract.controleerInvarianten` kon zonder effectbon of zonder volledige
basisdekking een niet-waargenomen invariant als behouden behandelen. Ontbrekende
waarneming levert nu `NIET_MEETBAAR`. Een expliciete nulmeting blijft bruikbaar
binnen de bekende dekking; een werkelijk waargenomen schending blijft een
schending. Dit voegt geen rechten of uitvoeringsroute toe.

Gerichte lokale verificatie: 72 tests geslaagd in `native-intelligentie`,
`menscontext`, `stuur-plan`, `stuur-mandaat`, `edgeblikveld` en `effectbon`. Daaronder twee
nieuwe regressietests voor ontbrekend bewijs en expliciete nulmeting. Dit zijn
moduletests, geen herkwalificatie van alle apps of van de motor in productie.

Er is in deze ronde geen nieuwe native Edge-uitvoering uitgerold en geen nieuwe
mobiele versie gepubliceerd. De volledige doelarchitectuur en de native
uitvoeringsketen blijven werk dat met bovenstaande acceptatiecriteria moet
worden gerealiseerd; deze audit maakt daarvan geen voltooiingsclaim.

## Vervolg op deze architectuuraudit: EAP

De daaropvolgende implementatie en de actuele bewijsscope staan in
[RTG Edge Action Protocol v1](edge-eap.md). De reisaanvraag is aangesloten op
versiegebonden toestemming, een duurzame claim, domeinontvangst en reconciliatie.
Dit voltooit de tien architectuurfasen niet; het is de eerste protocolaansluiting.

# Widgetwerkplekken: uitvoering

Branch `codex/widgets-werkplekken`, begonnen op `64d5f345cf5815278ad502669db0e8c2b6a7d77b`.
Het [volledige plan](WIDGETWERKPLEKKEN.md) blijft de scope. De uitvoering is gedeeltelijk; de volledige reisconceptketen en de afbouw van alle 313 historisch geïnventariseerde ingangen zijn niet voltooid. Draft-PR #830 bundelt de bouwrondes. Geen merge of productie-uitrol.

## Gebouwd

- Regie onderscheidt volledige, gedeeltelijk beschikbare en onbereikbare bronnen. Ook een ongeldig antwoord of een ontbrekend zaakdetail wordt niet als een bevestigd leeg overzicht behandeld. Herproberen herstelt de bronstatus.
- Regie toont de bestaande bronstand, betrokken rollen, relaties en vervolgacties. De bron blijft eigenaar van beslissingen. Er is geen nieuwe uitvoerder voor besluiten of voorstellen gemaakt.
- Rahul ontdekt zowel de bestaande Second Screen-runtime als de wereldwerkplek. Een geopend appvenster wint van de achtergrondwerkplek. Alleen door de actuele Edge bevestigde modulecontext gaat mee; een legacy-app erft geen achtergrondbevoegdheden.
- Open werkstukken hebben eigen vensteridentiteit en een zichtbare hervatknop. Meerdere exemplaren zijn alleen vrijgegeven voor Notities, waar invoer en afzonderlijk bewaren in de browser worden getoetst. De bestaande limiet van vier geopende vensters blijft gelden.
- Edge-bediening controleert bij uitvoeren opnieuw of hetzelfde document actief is. Een overgebleven knop bedient geen eerder werkstuk.
- Expliciet bewaarde tijdelijke intenties kunnen per widgetexemplaar worden gescheiden binnen de bestaande intentopslag. De termijn, sessiegrens, veldselectie en totale limiet blijven bestaan. Dit is geen duurzame opslag van volledige concepten.
- Ondersteunde compacte widgets verversen elke dertig seconden wanneer ze zichtbaar zijn. Verborgen tabbladen, actieve invoer en ingetrokken toegang stoppen automatische aanvragen. Een achtergrondantwoord vervangt geen inmiddels actieve invoer. Dit is begrensd verversen, geen realtime serverabonnement.
- Veranderingssignalen van een geopende app kunnen de bestaande compacte bron opnieuw laten lezen. Alleen een bekende bronidentificatie wordt doorgegeven. Een oude aanvraag kan een nieuw cacheantwoord niet overschrijven.
- Notities-mutaties controleren de sessie voor verzending en na het antwoord. Een laat antwoord wordt niet als succes voor een ander account getoond.

## Vervolgbouw: reisconcept naar eigen werkstuk

- De bestaande Rahul-tab en de Design System-Edge gebruiken dezelfde conceptbediening. De DS-ingang toonde eerder alleen antwoordtekst en liet het bewerkbare concept weg.
- Een expliciete knop bewaart de gekozen conceptversie in het bestaande Reisboek. De server leest eigenaar, geldigheid en versie onder dezelfde opslaggrendel als de nieuwe reis en de ontvangst. Browserwaarden zijn geen overdrachtsbron.
- De bestaande toegang blijft gelden: Reisboek vereist Lifestyle of Business. Er is geen nieuwe toegang verleend aan RTG Pass. Deze beperking blijft een open productvraag voor huisbrede voorbereiding.
- De voorbereiding bewaart bestemming, reizigers, duur met dagen/nachten, budget en bronversie. Het is een bewuste kopie: latere wijzigingen in Rahul overschrijven haar niet. De gebruiker verwijdert haar in het Reisboek; Rahul-geheugen wissen verwijdert deze afzonderlijk bewaarde kopie niet.
- Herhalen levert hetzelfde reiswerkstuk. Een eerdere bewaarde versie wordt niet stil overschreven. Na verwijderen weigert herhaling met 410; alleen de ontvangst met bron-id, versie en reis-id blijft staan om hercreatie te voorkomen. Maximaal 100 reizen en 500 conceptontvangsten per dossier; de bestaande accountwissing blijft eigenaar van het hele dossier.
- Reisboek-mutaties via de vier bestaande schrijf-API's bevestigen nu ook vervolgwerk en verwijderen pas na de bestaande duurzame collectiecommit. De interne synchrone domeinschrijvers blijven hergebruikt.
- Reisboek is aangesloten op de bestaande wereldwerkplek. De compacte widget toont hervatknoppen voor drie eigen reizen; een klik opent precies dat bronrecord, met een nieuwe servertoegangstoets. Twee verschillende reisverwijzingen openen afzonderlijke vensters en behouden hun eigen invoer. Twee vensters zijn geen twee native module-instanties.
- De bron publiceert een positieve contextprojectie voor Edge/Rahul. Vrije notities, documentinhoud en namen van documenthouders reizen niet mee. De actieve widget levert zowel runtime als objectverwijzing; tijdens laden is de context leeg. Een laat DS-Rahul-antwoord wordt niet onder een inmiddels andere geselecteerde reis getoond.
- Venstertitels volgen de reisnaam. De test bewaakt hervatten, afzonderlijke invoer en accountwisseling. Beschikbaar aanbod, aanvraag, boeking en betaling worden nergens uit de voorbereiding afgeleid.

De onderstaande derde bouwronde voegt de koppeling naar de bestaande aanvraagcontroller en de bronstatus toe. De eerdere proeven hierboven bewijzen alleen hun eigen deel.

## Uitvoeringsstatus per fase

| Fase | Stand | Nog nodig voor afsluiting |
|---|---|---|
| P0, betrouwbare waarneming | Gedeeltelijk gebouwd | Bronstatus/versheid kwalificeren voor alle taakfamilies, serverupdates aansluiten waar aanwezig. |
| P1, werkidentiteit en aansluiting | Gedeeltelijk gebouwd | Opt-in runtime voor afzonderlijke native exemplaren gebouwd en op hostniveau getoetst. Bediening voor aanmaken, afzonderlijk sluiten en compositieherstel is gebouwd. Nog open: bronobjectbinding en Edge-publicatie per app, verdere domeinrelaties voor orchestratie en app-voor-app controle van opslag- en opdrachtsleutels. |
| P2, volledige reisketen | Gedeeltelijk gebouwd: concept → Reisboek → echte aanbodselectie → aanvraag → bronstatus | Definitieve samenstelling en beschikbaarheid; huisbrede toegang; apparaatwisseling, taakduurmeting en PostgreSQL-procesproeven. |
| P3, Regie en organisatiecontext | Gedeeltelijk gebouwd | Geselecteerde Servicezaak blijft bij overdracht naar de bestaande ledenhulp behouden; het eigen gesprek is daar leesbaar en beantwoordbaar. Regie hervat nu ook de gekozen Privékantoorzaak met de bestaande besluit- en voorstelbediening. Nog open: overige inhoudelijke bronacties en overdrachten, en volledig bewijs voor medewerker en organisatiecontext. |
| P4, alle 313 ingangen | Open | Per app/deelapp bronhouder, volledige hoofdtaak, taakgereedschap, bewaarbeleid, afhankelijkheden, herstel en browserbewijs vastleggen. De inventaris is geen afbouwbewijs. |
| P5, verdieping | Open | Domeinspecifieke vergelijking, uitvoering over meerdere bronnen en relevante Loop Fabric-recall, elk met geldigheids- en bevoegdheidscontrole. |

## Concrete volgende bouwketen

1. Meet het gemak van de nu aangesloten keten met echte gebruikers en werk de nog niet getoetste duur/datum en daadwerkelijke beschikbaarheid uit bij de bestaande aanbieders.
2. Kwalificeer ook onderbrekingen tussen aanvraagontvangst en de bestaande dossier-/visumprojecties. Aanvraag ontvangen, uitkomst onbekend, reservering en betaling blijven verschillende toestanden.
3. Toets de volledige route van concept tot opvolging met twee onafhankelijke werkstukken, onderbreken, verversen, sessiewissel, ontbrekend aanbod en een laat antwoord. De derde bouwronde toetst aanbodselectie, aanvraag, antwoordverlies en bronstatus; apparaatwisseling en langere onderbrekingen blijven open.
4. Kwalificeer de nieuwe opslagroute ook op PostgreSQL met meerdere processen en toets daadwerkelijke apparaatwisseling. JSON-crashproeven en SQLite-HTTP-proeven vervangen dat niet.
5. Gebruik bewezen contracten voor de andere families, met eigen taakgereedschap per familie. Geen uniforme miniatuur als vervanging voor een complete taak.

## Bewijs en grenzen

De gerichte reeks omvat context, intentopslag, bronuitval, cachevolgorde, sessiewissel, verversgedrag, bestaande catalogus en DS-structuur. De browserproef gebruikt een echte lokale server en echte Notities-opslag.

Eerste bouwronde, gemeten op 29 december 2026 met Node 24.18.0:

| Controle | Uitkomst |
|---|---|
| Gerichte reeks van elf testbestanden | 79 geslaagd, 0 mislukt, 0 overgeslagen |
| Drie browserproeven: widgetwerkstukken, zes bestaande DS-domeinschermen en de bestaande Travel-aanvraagroute | 3 geslaagd, 0 mislukt, 0 overgeslagen |
| Workspace-contract | Geslaagd: 10 Living Modules, 116 UX-functies, 229 servercapabilities |
| Ontwerpsysteemcontrole | Commando geslaagd; geen verklaring van volledige visuele acceptatie |
| Bundels en gegenereerde registers | Opnieuw gegenereerd uit hun bronnen |
| `node scripts/check.js` | Geslaagd, exitcode 0; statische huisregels, registers en documentwaarheid |
| `git diff --check` | Geslaagd |

De browserproef bewaart twee afzonderlijke notitielijsten en leest ze terug uit de bestaande API. De Travel-proef bewaakt de bestaande aanvraagroute; de aparte vervolgbouwproef hieronder bewaakt conceptpromotie naar het Reisboek. Desktop en mobiel zijn daarnaast visueel bekeken. Er is geen nieuwe releasekwalificatie of volledige testsuite uitgevoerd.
De statische controle meldt bovendien 912 verouderde APPWERKT-bewijzen; een geslaagde statische controle vernieuwt die gedragsbewijzen niet.

Herhaalbare gerichte reeks:

```sh
node --test test/widget-live-refresh.test.js test/widget-coordination-sources.test.js test/workspace-coordination.test.js test/rahul-workspace-context.test.js test/world-widget-family.test.js test/experience-intent.test.js test/rahul-workspace-directory.test.js test/rahul-workspace-waarheid.test.js test/world-desktop-ds.test.js test/world-widget-catalog.test.js test/travel-request-controller.test.js
node --test test/widget-workpieces.e2e.js test/world-desktop-ds.e2e.js test/workspace-travel-request.e2e.js
```

Testbestanden voor nieuw gedrag:

- `test/widget-coordination-sources.test.js`
- `test/widget-live-refresh.test.js`
- `test/widget-workpieces.e2e.js`
- Uitgebreide `test/world-widget-family.test.js`, `test/experience-intent.test.js` en `test/rahul-workspace-context.test.js`.

Nog niet gemeten: volledige reisketen, 313 afzonderlijke hoofdtaakroutes, Safari/Android, apparaatwisseling, taakduur ten opzichte van de oude bediening, menselijke begrijpelijkheid en volledige productiekwalificatie. De functionaliteit mag pas als volwaardige widget per app worden aangemerkt wanneer die app haar eigen eindproeven heeft doorlopen.

## Bewijs van de vervolgbouw

Gemeten op dezelfde lokale branch, 29 december 2026:

| Controle | Uitkomst en afbakening |
|---|---|
| Gerichte regressiereeks van tien bestanden | 70 geslaagd, 0 mislukt, 0 overgeslagen. Bronbezit, versie, herhaling, verwijdering, context, sessiegrenzen en bestaande reis-/Rechterhand-routes. |
| Vijf browserbestanden | 10 tests geslaagd, 0 mislukt, 0 overgeslagen. Nieuwe reiswerkstukken, bestaande Notities-werkstukken, Reisboek-DS, zes DS-domeinschermen en bestaande Travel-aanvraagroute. |
| Nieuwe reiswerkstukproef daarna herhaald met een wijziging in het conceptformulier | Geslaagd: gewijzigde versie 2 met 8 reizigers wordt bewaard en hervat. |
| Harde processtop en verloren schrijfactie | Echte JSON-opslag: reis + ontvangst, vervolgwerk en verwijderen overleven SIGKILL; een verloren write geeft 503 en wijzigt de werkstand niet. |
| Nieuwe HTTP-/browserketen | Echte SQLite-server: bronversie overdragen, herhaling, twee bronrecords, programma toevoegen, verversen, compacte widget, twee vensters, accountwisseling en afzonderlijke broncontext. |
| Workspace-contract en ontwerpsysteemcontrole | Commando's geslaagd. Geen verklaring van volledige productacceptatie. |
| Visuele inspectie | Desktop en 390px-mobiel bekeken; reisnamen in hervatnavigatie, bronvoorbereiding en originele bewerkformulieren. |
| `node scripts/check.js` en `git diff --check` | Geslaagd op de vervolgbouw. De statische controle blijft 912 verouderde APPWERKT-bewijzen melden; geen releasekwalificatie. |

Nieuwe bestanden voor deze keten: `test/widget-reisconcept.test.js` en `test/widget-reisconcept.e2e.js`.
De bestaande `test/ds-edge-rahul.test.js`, `test/ds-shell-laden.test.js` en `test/rahul-workspace-context.test.js` bewaken ook de gedeelde bediening en de actuele widgetverwijzing.

```sh
node --test test/widget-reisconcept.test.js test/ds-edge-rahul.test.js test/ds-shell-laden.test.js test/concept-live.test.js test/rechterhand-reis.test.js test/reisboek-voorzijde.test.js test/rahul-workspace-context.test.js test/world-widget-family.test.js test/widget-live-refresh.test.js test/widget-coordination-sources.test.js
node --test test/widget-reisconcept.e2e.js test/widget-workpieces.e2e.js test/reisboek-ds.e2e.js test/world-desktop-ds.e2e.js test/workspace-travel-request.e2e.js
```

Geen PostgreSQL-procesproef, Safari/Android-kwalificatie, volledige testsuite, remote CI of productie-uitrol. Dit was de bewijsgrens vóór de derde bouwronde hieronder.


## Derde bouwronde: eigen voorbereiding naar aanvraag en bronstatus

- Vanuit Reisboek opent het bestaande reisbureau met alleen de bron-id in de URL. Het scherm leest de eigen voorbereiding opnieuw via de bestaande beveiligde API. Een verdwenen of ontoegankelijke voorbereiding blokkeert het klaarzetten; het scherm biedt herladen en de algemene aanvrageningang.
- Een lid kiest zelf een actuele catalogusreis. Wens en aanbod staan naast elkaar; een afwijkende bestemming en overschrijding van het budget worden zichtbaar. Het aantal reizigers wordt alleen overgenomen binnen de bestaande grens 1–20. Reisduur, vertrek en definitieve beschikbaarheid zijn niet automatisch gematcht.
- Controleren en versturen blijven bij `TravelRequestController`. De bestaande serverroute laat de aanvraag-eigenaar aanbod, bronbezit en bron-id onder één getypeerde, duurzame collectiegrendel controleren en vastleggen. De aanvraag bevat uitsluitend `{soort:'reisboek',id}`; geen gekopieerde documenten, privénotities of nieuwe aanvraagadministratie.
- Dezelfde bestaande open aanvraag blokkeert een tweede aanvraag voor dezelfde catalogusreis, ook vanuit een ander werkstuk. Er wordt geen bestaande aanvraag stil aan een andere voorbereiding gehangen.
- Reisboek leest gekoppelde aanvragen opnieuw bij het reisbureau, met een expliciete verversknop. De bestaande bronlimiet van de laatste 50 aanvragen blijft zichtbaar benoemd. De koppeling is geen reserverings- of betaalbewijs. Reisboek verwijderen annuleert geen aanvraag; de bevestiging vermeldt dat.
- Bij antwoordverlies onderscheidt bronherstel ook de voorbereiding. Een laat ontvangst- of herstelantwoord wordt na een sessiewissel niet getoond. Na ontvangst wijst Rahul-context naar de echte aanvraagreferentie.
- De aanvraag zelf wordt duurzaam ontvangen; de bestaande dossier- en visumprojecties volgen daarna bij hun eigenaren. Hun onderlinge crashherstel is niet in deze ronde atomair gemaakt of volledig gekwalificeerd.

Bewijs op 29 december 2026:

- Acht gerichte testbestanden: **52 geslaagd**, geen mislukt of overgeslagen. Inclusief echte JSON-schrijfuitval en SIGKILL/herstart van de gekoppelde aanvraag.
- Drie bestaande browserbestanden: **10 geslaagd**, geen mislukt of overgeslagen: Reisbureau-DS, reisconceptwerkstukken en de bestaande Spatial Travel-route.
- Nieuwe SQLite/Chromium-proef: voorbereiding → afwijkend aanbod/budget → expliciete aanvraag → bewust verloren antwoord → bronherstel zonder opnieuw versturen → herladen met dezelfde referentie. Controleert ook een vreemd account, afzonderlijk tweede werkstuk, lege catalogus en verwijderde bron.
- Mobiele schermafbeelding visueel bekeken: vergelijking, ontvangst en vervolgactie zichtbaar zonder horizontale overloop.
- Nieuwe aanvraagproef en bestaande conceptproef opnieuw geslaagd na het vastleggen van de navigatieroutes. De nieuwe aanvraagproef daarna nogmaals geslaagd met de centrale browserfoutbewaking.
- `node scripts/check.js`: exitcode 0, Alles in orde. Workspace-contract, `node scripts/ontwerpsysteem.js --controle` en `git diff --check` slagen. De ontwerpcontrole meldt geen schendingen; dit is geen volledige visuele of releasekwalificatie.

```sh
node --test test/widget-reisaanvraag.test.js test/travel-request-controller.test.js test/reisbureau.test.js test/reisboek-voorzijde.test.js test/rechterhand-reis.test.js test/reisbureau-thuis.test.js test/reisbureau-nazorg.test.js test/reisbureau-legacy-isolatie.test.js
node --test test/widget-reisaanvraag.e2e.js test/reisbureau-ds.e2e.js test/widget-reisconcept.e2e.js test/workspace-travel-request.e2e.js
```

Het volledige widgetplan blijft open. Deze ronde kwalificeert geen 313 apps, daadwerkelijke leveranciersbeschikbaarheid, betaling, remote CI of productie-uitrol.

## Vierde bouwronde: hervatten zonder contextverlies

- Reisvoorbereidingen gebruiken elk een eigen scope in de bestaande tijdelijke intentopslag. Het bron-id bepaalt hier alleen de scheiding van expliciet bewaarde velden; toegang blijft bij de server. De bestaande twee uur, acht actieve intenties, sessiegrens en veldselectie blijven ongewijzigd. Geen tweede store en geen bewaring van vrije notities.
- Herstel van de tijdelijke context is afgerond voordat een aanbod wordt geopend. De oorspronkelijke wens mag hervatte of handmatig aangepaste reizigers niet overschrijven. Bewaren/wissen is tijdens het laden van de context niet bedienbaar.
- De gekozen catalogusreis staat als id in de bestaande pagina-URL. Na verversen wordt het aanbod opnieuw gelezen en opent dezelfde reis alleen als die nog bestaat. Ontbrekend aanbod krijgt een zichtbare melding en leidt niet tot automatische vervanging of verzending.
- De paginatitel volgt de naam van de voorbereiding, zodat de bestaande vensterhost werkstukken ook in het reisbureau onderscheidbaar benoemt.
- Heropenen tijdens een onzekere ontvangst verandert het ingediende aantal reizigers niet. Herstel blijft een broncontrole, zonder nieuwe verzending.
- Reiswijzer-antwoorden zijn aan de laatste selectie gebonden. Een laat succes of foutbericht van een eerder gekozen reis kan de actuele regels niet vervangen.

Gemeten op dezelfde lokale branch, 29 december 2026:

- `test/experience-intent.test.js` en `test/travel-request-controller.test.js`: 23 geslaagd, geen mislukt of overgeslagen.
- `test/widget-reisaanvraag.e2e.js`, `test/reisbureau-ds.e2e.js` en `test/workspace-travel-request.e2e.js`: 10 geslaagd. De uitgebreide aanvraagproef bewaart twee voorbereidingen in hetzelfde tabblad, hervat beide, wist er één zonder de andere te wijzigen en controleert het onzekere antwoord na heropenen.
- `test/widget-reiswijzer.e2e.js`: geslaagd met twee bronantwoorden in omgekeerde volgorde. De echte server levert de regels; de browserproef vertraagt uitsluitend de aflevering.
- Na toevoeging van hervatten via de aanbod-URL zijn de aanvraag- en Reiswijzer-proeven opnieuw geslaagd: 2 tests. Dit zijn herhalingen van de bovengenoemde 11 unieke browserproeven.

Deze ronde bewaart datum en reizigers nog steeds alleen na expliciete keuze en alleen in hetzelfde tabblad, maximaal twee uur. De duurzame voorbereiding en de aanvraag blijven bij hun broneigenaren. Nieuwe apparaten, langdurige/offline hervatting, volledige native module-instanties en alle overige apps zijn hiermee niet gekwalificeerd.

Eindcontrole vierde ronde: workspace-contract, ontwerpsysteemcontrole en `git diff --check` slagen. Na regeneratie van de twee achterlopende afgeleide registers slaagt `node scripts/check.js` met exitcode 0. De eerste beeldgeneratie liep vast op het starten van de wegwerpserver; de afzonderlijke herhaling slaagde en vernieuwde één appscherm. Dit is geen volledige testsuite, remote CI of releasekwalificatie. Geen PR, merge of productie-uitrol.


## Vijfde bouwronde: native exemplaren binnen één appcontract

De bestaande Workspace Runtime kan via `register(definition, {instanceId:'widget-…'})` meerdere exemplaren van exact dezelfde definitie hosten, uitsluitend wanneer het SDK-manifest `multipleInstances:true` verklaart. Bestaande apps zijn niet automatisch omgezet. De browserproef gebruikt een expliciete proefmodule; dit is een getoetste hostmogelijkheid, nog geen nieuwe gebruikersfunctie in alle apps.

- De registry houdt één appmanifest en één actiecontract. De actie-implementaties, DOM-identiteiten, statevakken, focus en layout hangen aan afzonderlijke exemplaren. Rechten en tenantbeleid blijven op de oorspronkelijke app-eigenaar toetsen. Een afwijkend contract of dubbel exemplaar wordt geweigerd.
- Eigen opdrachten gaan standaard naar het eigen exemplaar. Een externe opdracht moet bij meerdere uitvoerders het doel expliciet noemen. Het recht om een andere module aan te roepen blijft nodig; een zusterexemplaar geeft geen extra bevoegdheid. Gelijke wachtende opdrachten worden uitsluitend binnen hetzelfde exemplaar samengevoegd.
- De bestaande eventenvelop noemt zowel appbron als exemplaar. Dit blijft een gedeelde, gedeclareerde eventbus: domeinmodules moeten relevante object- en exemplaarbinding zelf valideren. Er is geen nieuwe bus of domeinadministratie toegevoegd.
- Opt-in exemplaren krijgen afzonderlijke scopes in de bestaande tijdelijke intentstore, ook gescheiden tussen runtimes. De bestaande veldselectie, sessiegrens, acht intenties en twee uur blijven gelden. De scope is gekoppeld aan de runtime en vormt geen duurzaam hersteladres na herladen.
- De read-only Rahul-projectie eist bij zulke modules een overeenkomend `instanceId` uit actuele Edge-context. Ontbrekende context, een ander exemplaar of een verborgen actieve host levert geen mogelijkheden op. De huidige domeinapps publiceren deze instancebinding nog niet; hun aansluiting blijft apart werk.
- Sluiten van de gehele runtime ruimt alle hosts en statevakken op. Nieuwe bronverzoeken, statewrites, tijdelijke intentwrites en nog wachtende bevestigingen vanuit die runtime worden geblokkeerd. Publieke navigatie zonder login behoudt haar bestaande gedrag; een daaropvolgende accountwisseling sluit de oude runtime af. Ook accountwisseling of ingetrokken rechten vóór uitvoering blokkeren een wachtende actie. Reeds gestarte domeinoperaties worden hiermee niet teruggedraaid.
- De runtimebron is volgens de bestaande bundelwerkwijze gesplitst in registratie/beleid en context/hostbediening. Er blijft één browserbestand en één eigenaar.

Bewijs op 29 december 2026:

- 24 gerichte tests geslaagd: nieuwe exemplaargrenzen, bestaande platformcontracten, Rahul-capabilityprojectie en sessiecontinuïteit.
- Eén Chromium-proef met de echte runtime en een proefmodule geslaagd: twee verschillende invoeren, gerichte acties, afzonderlijke intenties, unieke toegankelijkheidsids, weigering zonder opt-in, verborgen context en opruimen bij sluiten. Deze proef gebruikt een geïsoleerde browserorigin, geen serverdomein.
- Twee bestaande Chromium-proeven met de echte server geslaagd: Travel-aanvraag met sessiewissel en expliciete WorkOS-koppeling met accountwisseling.

```sh
node --test test/widget-native-instances.test.js test/widget-native-instances.e2e.js test/rahul-capability-manifest.test.js test/workspace-platform.test.js test/workspace-contract.test.js test/workspace-session-continuity.test.js
node --test test/workspace-travel-request.e2e.js test/workspace-work.e2e.js
```

Nog open binnen P1: composer/bediening voor extra native exemplaren, afzonderlijk verwijderen en hervatten, bronobjectbinding per app, Edge-publicatie en vervolgtransport naar Rahul, brede veiligheidsorchestratie over alle exemplaren en appkwalificatie. Geen volledige testsuite, remote CI, PR, merge of productie-uitrol.


Eindcontrole vijfde ronde: 25 gerichte tests inclusief de native Chromium-proef en de twee afzonderlijke server/browserregressies slagen op de laatste code. De native proef controleert ook layoutscheiding en apparaatbeleid op de oorspronkelijke module-eigenaar. Workspace-contract, ontwerpsysteemcontrole en `git diff --check` slagen. De eerste brede controle vond een achterlopend bundelregister en appbeeld na de laatste bronwijzigingen; beide zijn opnieuw gegenereerd. De afsluitende `node scripts/check.js` slaagt met exitcode 0, Alles in orde. Dit blijft lokale deelkwalificatie, geen releasebewijs.


## PR en aansluiting op actuele main

Draft-PR #830 bundelt de vijf bouwrondes. Main `04c8dae862dc88021a5262930827db455458f019` is geïntegreerd in `9a90b5a2427af9d3b815e69fa832f7dcc7cb510d`. Op die integratie slagen 56 gerichte unittests en vijf van zes browserproeven. De zesde gebruikte de verborgen ingang van de vorige Edge-presentatie. Na aanpassing naar ruststand → Rahul-paneel → vraagveld slaagt de volledige reisconceptproef afzonderlijk: bewerken, bewaren, heropenen, twee werkstukken en actuele toegang. Geen productroute of norm is hiervoor versoepeld.

De eerste `pr:ready`-poging is gestopt op het actieve voorbereidingsslot van een andere checkout. De preflight voor de Edge-test meldt onvoldoende context door ontbrekende routewaarneming/PR-snapshot en grenzen van de require-graaf. Beide zijn kwalificatiegrenzen; de gerichte uitslagen vervangen geen volledige CI. Er is niets gemerged of uitgerold.


## Zesde bouwronde: bediening van native exemplaren

De bestaande indelingseditor herkent nu een exemplaar via zijn oorspronkelijke appmanifest. Elk exemplaar krijgt een eigen bedieningsrij; vaste modules behouden hun bescherming. De runtime levert één beschrijving voor editor, hostkop, toegankelijke knoppen en herstelvergelijking. Bij meerdere exemplaren volgen de namen de registratievolgorde, zodat verplaatsen de nummers niet verwisselt. Er is geen nieuwe registry of opslag toegevoegd.

De uitgebreide Chromiumproef gebruikt de echte runtime, composer en tijdelijke continuïteitsopslag met twee opt-in proefexemplaren. Verbergen, terugplaatsen en verplaatsen behouden beide invoeren en de afzonderlijke namen. Samen met de exemplaar-, composer-, platform- en contracttests: **16 geslaagd, geen mislukt of overgeslagen**. De eerste proefopstelling verklaarde de testmodule standaard verborgen, waardoor invoer vóór het openen terecht niet bedienbaar was; de expliciete standaard-zichtbare opstelling is hersteld, zonder productnorm te wijzigen.

CURE: schuldreductie vervangt app-id-lookups die exemplaren oversloegen; consolidatie gebruikt de bestaande runtimebeschrijving; retirement verwijdert die verouderde lookups zonder brondata te verwijderen. De preflight meldt onvoldoende context voor algemene kwalificatie (geen commitgebonden PR-snapshot en geen vastgestelde schermeigenaar voor de gedeelde laag).

Deze ronde voegt nog geen aanmaak-/verwijderknoppen of duurzaam exemplaarherstel toe. Echte domeinapps vereisen nog opt-in, objectbinding en Edge-publicatie voordat meerdere native exemplaren voor leden worden aangeboden. De volledige P1 en het widgetplan blijven open.

Nacontrole zesde ronde: de twee bestaande server/browserproeven voor Travel-aanvraag en WorkOS slagen. De broncontrole vond drie achterlopende afgeleide bestanden/bewijzen: bundelindex, taalbewijs en appbeeld. Bundelindex, build en appbeeld zijn opnieuw gegenereerd. Het bestaande taalbewijs is vernieuwd na **27 geslaagde toetsen, geen overgeslagen toetsen**; de expliciete beperking voor productiegeschiktheid van 114 talen blijft staan. `git diff --check` slaagt. De volledige PR-kwalificatie wordt afzonderlijk op de schone commit uitgevoerd.


## Zevende bouwronde: afzonderlijk sluiten van native exemplaren

Basis `c6fed429ddb8e35b5a1c032a73e4dcbe4f4d07cd`, domein Workspace-lifecycle en compositie. Een extra opt-in exemplaar heeft nu in de bestaande indelingseditor een sluitknop. Annuleren bewaart het werkstuk; bevestigen waarschuwt voor niet-bewaarde invoer en verwijdert uitsluitend dat exemplaar. Standaardmodules en vaste modules kunnen niet via deze functie worden verwijderd.

- Runtime, broker, registry, orchestrator en state-eigenaar ruimen samen de DOM, actiebindings, abonnementen, layout en het statevak op. Het appcontract en duurzame brongegevens blijven bestaan.
- Late bevestigingen worden vóór uitvoering opnieuw aan de nog bestaande uitvoerder én vrager getoetst. Oude contexten kunnen geen nieuwe bronverzoeken, acties of intentwrites doen. Gesloten ids worden binnen dezelfde runtime niet hergebruikt. Een nieuwe registratie krijgt een nieuwe identiteit.
- Een reeds gestarte domeinoperatie wordt niet als geannuleerd of teruggedraaid voorgesteld. De bron blijft eigenaar van de uitkomst. Tijdelijke intenties volgen hun bestaande verval; deze ronde verwijdert geen duurzame broninhoud.
- Het andere exemplaar houdt zijn invoer, state, acties en naam. Bij sluiten van het actieve exemplaar kiest de runtime een resterende zichtbare host. De bestaande continuity-eigenaar verwijdert de gesloten identiteit uit de compositie.

Bewijs: 20 gerichte host-/broker-/composer-/platformtoetsen slagen. Na stabilisatie van de exemplaarnummers slagen 27 regressietoetsen, waaronder beide native Chromiumproeven, bestaande continuïteitsproeven en de Travel- en WorkOS-server/browserroutes. Deze aantallen overlappen en worden niet opgeteld. Geen overgeslagen toetsen.

CURE: schuldreductie sluit de ontbrekende afzonderlijke lifecycle af; consolidatie hergebruikt de zes bestaande eigenaren; retirement verwijdert uitsluitend de bindings van een gesloten exemplaar. De contextpreflight is niet groen: commitgebonden PR-snapshot en vastgestelde schermeigenaar voor de gedeelde laag ontbreken.

De sluitbediening is getoetst met expliciete opt-in proefmodules. Echte domeinapps zijn nog niet automatisch omgezet. Aanmaken vanuit de editor, duurzaam herstel van native exemplaren, objectbinding en Edge-publicatie per app blijven open binnen P1. Het volledige widgetplan en releasekwalificatie zijn niet voltooid.

Laatste review vond en reproduceerde vermenging van tijdelijke intenties na sluiten en opnieuw registreren: de oude positiegebonden scope liet 6 reizigers in het overblijvende werkstuk verschijnen in plaats van 2. Elke registratie krijgt nu een niet-hergebruikte scope binnen de runtime. Dezelfde Chromiumtegenproef slaagt daarna, samen met de exemplaar-, composer-, platform-, contract- en continuïteitstoetsen: **35 geslaagd, geen overgeslagen toetsen**. Dit blijft tijdelijke context; er wordt geen duurzaam hersteladres beloofd.

Na de scope-reparatie zijn build, appbeeld en afgeleide registers opnieuw gegenereerd. De bestaande taalbewijsronde slaagt opnieuw met 27 toetsen zonder overslaan. `git diff --check` slaagt. De afsluitende broncontrole en PR-voorbereiding worden op de vastgelegde kandidaat afzonderlijk gerapporteerd; de gedragstoetsen zijn geen releasebewijs.


## Achtste bouwronde: native werkstukken aanmaken en indeling hervatten

Basis `f9637df613a957e2a701f96e124a64bbc7b85c09`. De bestaande indelingseditor biedt voor expliciet geschikte apps een nieuw, leeg werkstuk aan. Maximaal vier exemplaren per app (inclusief de standaardmodule) en veertig in de werkruimte. Een zichtbare toelichting verklaart een geblokkeerde aanmaakknop. Sluiten maakt ruimte voor een nieuw exemplaar met een nieuwe identiteit en een eigen nummer; de overige invoer blijft staan.

De bestaande accountvoorkeur bewaart uitsluitend de compositie. De exemplaar-id draagt de appsoort, het vaste nummer en een willekeurige identiteit. De runtime bewaart de geïnstalleerde factory bij hetzelfde appmanifest; er is geen tweede appcatalogus of opslagroute. Herstel toetst opt-in, actuele apprechten, tenant- en apparaatbeleid, aantallen, dubbele labels en dubbele identiteiten. Onbekende apps, ingetrokken toegang en ontbrekende opt-in geven geen extra host. Een opgeslagen id verleent geen bevoegdheid.

Herstellen bouwt de native hosts opnieuw op, inclusief stabiele namen. Vrije formulierinvoer wordt niet bewaard. Alleen de bestaande expliciet bewaarde tijdelijke intentvelden kunnen binnen hun huidige sessie, termijn en limiet terugkomen. Een andere inlog van hetzelfde account krijgt de compositie, niet de tijdelijke velden. Oude programmeerbare ids zonder herstelbeschrijving blijven bruikbaar in hun runtime maar zijn geen automatisch hersteladres.

Een conflictvoorbeeld wijzigt geen levende hosts. De bestaande keuze voor de serverindeling vraagt extra bevestiging wanneer daardoor lokale werkstukken sluiten; annuleren behoudt hun invoer. De vergelijking gebruikt leesbare werkstuknamen. Gesloten identiteiten blijven binnen die runtime uitgesloten. Een andere sessie of volledige herlaadbeurt toetst een opgeslagen compositie opnieuw. De bestaande bevestigde Drop-overdracht behoudt haar strengere inventariscontrole; dit is geen uitbreiding van overdraagbare appinhoud.

CURE: schuldreductie sluit programmeerbare aanmaak en niet-herstelbare ids aan op de bestaande editor; consolidatie houdt revisies, accountbinding en conflicten bij continuity; retirement vervangt na herladen hergebruikte tijdelijke scopes en splitst te grote bronowners via het bestaande bundelmechanisme. Browserpaden blijven gelijk. De preflight houdt een kwalificatiegrens door ontbrekende commitgebonden PR-snapshot en onvolledige route- en proceswaarneming.

De nieuwe Chromiumproef gebruikt de echte runtime, composer, continuity en account-HTTP-opslag met twee echte inlogs en een opt-in proefmodule. Zij controleert aanmaken, beide limieten, afzonderlijke invoer, herladen, stabiele nummers, sluiten/vervangen, tijdelijke intentgrenzen, rechten/opt-in/tenant/apparaat, conflict annuleren/bevestigen en ongemuteerde voorbeelden. Dit is infrastructuurbewijs, geen kwalificatie van alle domeinapps. Per-app bronobjectbinding, bewaren/hervatten van volledige inhoud, Edge-publicatie en vervolgtransport naar Rahul blijven open binnen P1.

Gedragscontrole op de laatste bronstand: **39 gerichte toetsen geslaagd, geen mislukt of overgeslagen**, inclusief de nieuwe native server/browserproef, sluiten, eigen state/acties, bestaande accountconflicten en de Travel- en WorkOS-routes. Dit is lokale deelkwalificatie.

Herstel wacht op de bestaande asynchrone serverrechten voordat lokale of servercompositie wordt gelezen. De tweede echte inlog in de native proef vertraagt die rechten bewust; dit bewaakt dat opgeslagen exemplaren niet door een tijdelijke onbekende rechtenstand verloren gaan.

De eindherhaling liep eerst vast tijdens database-opstart met `disk I/O error` bij een vrijwel volle hostschijf. Na vrijgekomen ruimte slagen dezelfde **39 toetsen sequentieel**, inclusief de vertraagde serverrechten. De mislukte start is geen gedragssucces en wordt niet meegeteld.

De definitieve build, registers en appbeeldherkomst zijn vernieuwd. Na een eerdere afgebroken taalbewijsronde slaagt de herhaling op deze build: **27 toetsen, niets overgeslagen**. De bestaande beperking voor productiegeschiktheid van 114 talen blijft staan. De algemene broncontrole en PR-voorbereiding worden afzonderlijk op de kandidaat beoordeeld.


## Negende bouwronde: Edge en Rahul volgen hetzelfde werkstuk

Basis `e7e2c216f47a638fb4df0929ddcc0438b8a9293d`. Het Edge-register, de bestaande framebrug en het Blikveld behouden nu de optionele exemplaaridentiteit. Rahul koppelt die aan de oorspronkelijke app en krijgt alleen het assistentmanifest van hetzelfde actieve exemplaar. De server saneert beide identiteiten en weigert een mismatch. Dit blijft schermcontext zonder uitvoeringsbevoegdheid; formulierinhoud wordt niet toegevoegd.

Travel publiceert zijn acties vanuit de actieve host. Een achtergrondwidget kan de context van een andere host niet wissen. Verbergen, deactiveren en sluiten trekken de eigen context in. Oude callbacks en bevestigingen worden vóór uitvoering opnieuw getoetst aan eigenaar, Edge-binding, generatie en aanvraaginvoer. Een gewijzigde of gesloten context voert niet alsnog uit. Een al gestart bronverzoek wordt hiermee niet teruggedraaid.

CURE: schuldreductie herstelt verloren identiteit en ongebonden callbacks; consolidatie gebruikt het bestaande register, de broker, host-lifecycle en Rahul-projectie; retirement vervangt onvoorwaardelijk wissen en splitst grote bronowners via de bestaande bundelaar met behoud van browserpaden. De contextpreflight houdt onbekenden rond routewaarneming, procesgraaf en commitgebonden PR-snapshot; dit is geen algemene kwalificatie.

Bewijs op de nieuwe bronstand: **41 gerichte toetsen geslaagd**, waaronder een echte Chromiumproef met twee opt-in proefhosts, de echte Travel-Edge-adapter en broker, late bevestiging, gewijzigde invoer, sluiten/verbergen en Rahul-projectie. **70 regressietoetsen geslaagd** op de nieuwe build, waaronder native aanmaken/herstellen/sluiten en bestaande Travel-aanvraag, besluitvorming, antwoordverlies en toegankelijkheid. Geen overgeslagen toetsen. De meer-exemplaarproef is infrastructuurbewijs; de Travel-serverroutes gebruiken de bestaande enkelvoudige domeinapp.

Echte domeinapps zijn nog niet vrijgegeven voor meerdere native exemplaren. Duurzaam bewaren/hervatten van volledige inhoud, bronobjectbinding en overdracht per app blijven open binnen P1. Het volledige widgetplan en releasekwalificatie zijn niet voltooid.

De aanvullende framebrugronde slaagt met **9 toetsen** (overlap met de regressieronde): dezelfde bronobjectverwijzing met een ander exemplaar maakt de wachtende opdracht ongeldig, terwijl een nieuwe opdracht op het actuele exemplaar slaagt.

De definitieve build, registers en appbeeldherkomst zijn vernieuwd. Alle **27 taalbewijstoetsen** slagen zonder overslaan; de bestaande grens voor productiegeschiktheid van 114 talen blijft staan. De algemene broncontrole eindigt met exitcode 0 (`Alles in orde`), evenals de ontwerpsysteemcontrole en `git diff --check`. De broncontrole meldt 912 vervallen brede APPWERKT-bewijzen; deze gerichte ronde vervangt die niet. Volledige PR-kwalificatie wordt afzonderlijk op de schone kandidaat geprobeerd.

## Tiende bouwronde: opgeslagen notities als hervatbare werkstukken

Basis `40e0ea805ef3d081d0addcef6846986049bf4ca5`, domein Notities en de bestaande wereldwidget-host. Een notitie of takenlijst in de compacte widget heeft nu een gerichte hervatknop. De oorspronkelijke Notities-app leest de eigen en gedeelde bronrecords opnieuw. Alleen het bron-id reist in het adres; titel, inhoud, delen en herinneringen blijven bij de bestaande app en opslag. Een ontbrekend of niet meer toegankelijk id opent geen lege vervangende notitie. Ook lege takenlijsten blijven hervatbaar binnen de compacte limiet van drie.

De actieve editor publiceert een notitieverwijzing voor Edge en Rahul, zonder notitietekst. Titel en werkelijk bronadres volgen mee in de bestaande framehost. Sluiten van de editor wist de actieve objectcontext; het hervatadres van het bewaarde werkstuk blijft beschikbaar. Nieuwe, nog niet opgeslagen inhoud krijgt geen duurzame identiteit. Heropenen van een gesloten editor leest de actuele bron; een nog open editor behoudt zijn eigen invoer. Twee verschillende notities blijven afzonderlijke werkstukken.

De bronwriter geeft een oplopende revisie en toetst een meegegeven revisie binnen de bestaande duurzame bundel, met een nieuwe toegangscontrole vóór mutatie. De actuele editor stuurt die revisie mee. Twee editors op dezelfde versie kunnen niet allebei hun volledige inhoud bewaren; een 409 houdt de lokale invoer zichtbaar en vraagt die veilig te behouden voordat de actuele bron opnieuw wordt geopend. Een tussentijds afgevinkt lijstpunt verhoogt eveneens de revisie. Sessiewissel blokkeert nieuwe verzoeken en late antwoorden van de oude editor.

Compatibiliteitsgrens: bestaande clients zonder revisie blijven door de API geaccepteerd. De nieuwe bescherming is dus geen claim dat alle oudere clients conflictbewust zijn. De bestaande indexgerichte vinkroute, gedeelde bewerkingsmodel en opslagarchitectuur zijn niet opnieuw ontworpen. Er is geen automatische conflictoplossing, offline inhoudsopslag of automatische bewaring van vrije invoer toegevoegd. PostgreSQL- en crashkwalificatie van deze uitbreiding blijven open.

CURE: schuldreductie sluit id-loos hervatten, verloren actieve broncontext en overschrijven door de actuele editor; consolidatie hergebruikt de bestaande bronwriter, toegang, duurzaamheidsbundel en framehost; retirement vervangt de ongerichte widgetingang en verplaatst de te grote widgetpresentatie naar brononderdelen via de bestaande bundelaar, zonder nieuw browserpad of opslag. De preflight houdt onbekenden rond routewaarneming, procesgraaf, schermeigenaarschap en commitgebonden PR-snapshot.

Bewijs: **19 bron- en regressietoetsen**, waaronder gelijktijdige revisies, afvinken, ingetrokken deeltoegang en bestaande duurzaamheidsweigeringen, slagen. **6 editor/browsertoetsen** slagen voor de echte Notities-route, twee werkstukken, gericht hervatten en conflicten. **25 aanvullende regressietoetsen** slagen, waaronder de bestaande Reisboek-keten, Edge/Rahul-binding en widgetbronisolatie. Deze aantallen worden niet opgeteld omdat suites overlappen. Geen overgeslagen toetsen. Een eerste editor-unittest miste de nieuw gebruikte koppelfuncties in zijn geïsoleerde proefomgeving; die fixture is aangevuld, zonder productnorm te wijzigen.

Dit is een inhoudelijk hervatbare bestaande app binnen de wereldwidget-host. Het zet Notities niet om naar een native module en geeft andere apps geen automatische opslag- of multi-instancekwalificatie. Volledig bewaren/hervatten per overige app, native bronbinding en de resterende fasen van WIDGETWERKPLEKKEN.md blijven open.

De gezamenlijke eindronde op de definitieve build slaagt: **47 toetsen, geen mislukt of overgeslagen**, inclusief de compacte begrenzing voor lege lijsten. Dit is lokale deelkwalificatie, geen releasebewijs.

De afsluitende laadvolgordeproef weerlegde dat de contextaansluiting bij de eerste bronlezing al bestond. De contextmodule laadt nu vóór de Notities-app; publicatie volgt daarna het bestaande Edge-register. Na deze reparatie slagen dezelfde **47 toetsen opnieuw**, inclusief deze tegenproef. De eerste algemene broncontrole vond uitsluitend een achterlopend gegenereerd OBJECTMODEL-register; dat wordt vanuit de bron vernieuwd, zonder een norm te wijzigen.

De definitieve build, registers en appbeeldherkomst zijn vernieuwd. Alle **27 taalbewijstoetsen** slagen opnieuw zonder overslaan; de bestaande grens voor productiegeschiktheid van 114 talen blijft staan. De herhaalde algemene broncontrole eindigt met exitcode 0 (`Alles in orde`). Ontwerpsysteemcontrole en `git diff --check` slagen. De broncontrole meldt 912 vervallen brede APPWERKT-bewijzen; deze deelronde vernieuwt die niet. Volledige PR-kwalificatie wordt afzonderlijk op de schone kandidaat geprobeerd.

## Elfde bouwronde: documenten vanuit hun eigen widget hervatten

Basis `9de898a945d30fdc27b08395e9952890d6a89cea`. De compacte Bestanden-widget opent nu elk van maximaal drie actieve eigen documenten rechtstreeks in het bestaande bestandenpaneel. Alleen het bron-id reist via `?bestand=`. De app leest de actuele eigen en gedeelde inventaris opnieuw; ontbrekende, ingetrokken of weggegooide bronverwijzingen openen geen vervangend document. Een reeds geopend paneel behoudt zijn invoer. Twee verschillende documentverwijzingen blijven afzonderlijke werkstukken, binnen de bestaande limiet van vier frames. Sluiten en gericht heropenen leest opnieuw de bron; bewaarde metadata wordt ook na een volledige herlaad teruggevonden.

De bestaande Bestanden-adapter blijft eigenaar van Edge-handelingen en objectcontext. De widgethost volgt de actuele documenttitel en het bronadres. Edge/Rahul ontvangt de bestaande bestandsverwijzing, niet de inhoud. Delen, voorvertoning, upload, download en versiegeschiedenis blijven in de oorspronkelijke app en worden niet opnieuw in de widget geïmplementeerd.

Een aangetroffen conflictgat is gesloten: een achtergrondlezing verving voorheen de revisie waarmee de nog open metadata-editor zou bewaren. Naam/map en ster sturen nu de versie van het daadwerkelijk geopende document mee naar de bestaande servercontrole. Een 409 houdt de invoer in beeld; de app kiest niet zelf tussen twee bewerkingen. De transportlaag weigert verzoeken en antwoorden na een lokale sessiewisseling. Reeds gestarte servermutaties worden daarmee niet teruggedraaid. Geen wijziging aan servercontracten, bewaareigenaar of rechtenmodel.

Bewijs: **33 toetsen geslaagd, geen mislukt of overgeslagen**, sequentieel op de gebouwde bronnen. De nieuwe Chromiumproef gebruikt echte accounts en HTTP-opslag: twee documenten, eigen invoer, Edge/Rahul-verwijzing zonder inhoud, conflict na achtergrondverversing, heropenen in hetzelfde frame, bewaren/herladen, verkeerde account, gedeelde leesrechten en ingetrokken deeltoegang. Bestaande bestandenbediening (upload/delen/versies/prullenbak), gebaren, documentcapabilities, Notities-werkstukken en widgetbronisolatie blijven groen. De eerste nieuwe browserproef vond een verkeerde argumentvorm tussen widget en host; deze is hersteld en de volledige vervolgproef slaagt.

CURE: schuldreductie sluit ongericht openen en de verwisselde revisiebasis van de metadata-editor. Consolidatie houdt de bestaande kluis, paneel, transport- en toegangscontrole als enige eigenaren. Retirement vervangt de ongerichte documentrij en brengt voorvertoning, bediening en uitvoer onder in brononderdelen van de bestaande bundelaar; het openbare scriptpad blijft gelijk. De preflight houdt onbekenden rond routewaarneming, procesgraaf, schermeigenaarschap en commitgebonden PR-snapshot.

Grenzen: dit kwalificeert Bestanden binnen de bestaande framehost, niet als native module met meerdere exemplaren. De compacte widget toont eigen documenten; gedeelde documenten zijn hervatbaar via hun bronadres en de bestaande kluis. Er is geen offline kopie, automatische conceptbewaring, automatische conflictoplossing of algemene garantie voor alle legacy documentmutaties toegevoegd. Alle overige fases van WIDGETWERKPLEKKEN.md en brede releasekwalificatie blijven open.

De definitieve build, registers en appbeeldherkomst zijn vernieuwd. Alle **27 taalbewijstoetsen** slagen zonder overslaan; de bestaande grens voor productiegeschiktheid van 114 talen blijft staan. De algemene broncontrole eindigt met exitcode 0 (`Alles in orde`). Ontwerpsysteemcontrole en `git diff --check` slagen. Dit blijft lokale deelkwalificatie; volledige PR-voorbereiding wordt afzonderlijk op de schone kandidaat geprobeerd. Geen merge of uitrol.

De brede voorbereiding kon deze ronde starten en vond twee ontbrekende verklaringen uit de eerdere reisketen (`rechterhand → fluister` en `reisbureau-aanvraag → rechterhand`), plus een achterlopend SCHERMFUNCTIE-register. De betrokken imports zijn onderzocht: zij hergebruiken de pure conceptcontrole respectievelijk de Reisboek-toegangslezer onder de bestaande collectiegrendel. De architectuurverklaringen zijn met die bronverantwoordelijkheid aangevuld, zonder normuitzondering; het schermregister is opnieuw gemeten. De deltapoort slaagt daarna. **19 aanvullende architectuur-, concept- en aanvraagtoetsen** slagen zonder overslaan. De eerste voorbereidingsrun is vóór bronwijziging bewust onderbroken; een nieuwe schone kandidaat krijgt een nieuwe poging.

## Twaalfde bouwronde: vervolgantwoorden blijven bij hun documentwerkstuk

Basis `ca3c6de727968bec6618041768838b01fe0e1c97`. Een echte browsertegenproef reproduceerde dat een vertraagd bewaarantwoord van document A het inmiddels geopende document B sloot. Het bestandenpaneel bindt zijn asynchrone vervolg nu aan de concrete openbeurt. Sluiten en opnieuw openen van hetzelfde bron-id begint eveneens een nieuwe beurt. Late antwoorden voor bewaren, ster, delen, nieuwe versie, versieherstel, verwijderen en herstellen mogen geen nieuw paneel aanpassen of sluiten. Ook de tweede wachtstap na herladen bij verwijderen/herstellen controleert die binding.

Voorvertoningen en versieoverzichten van een oude openbeurt worden niet aan een heropend document toegevoegd. Oude versieknoppen kunnen niet het huidige document als doel gebruiken. Een nog niet gestarte download uit een inmiddels gesloten paneel wordt niet alsnog als download aangeboden. Een vertraagd hervatverzoek respecteert een nieuwere paneelkeuze. Het ontvangersveld begint bij elk nieuw geopend document leeg; de ontvanger van A wordt geen onbedoeld voorstel voor B. De bestaande Edge-adapter blijft de huidige paneelbron volgen.

De browserproef gebruikt echte accounts, bestanden en HTTP-opslag. Alleen de antwoordafhandeling wordt in de proef vertraagd; de serverbewerking is werkelijk uitgevoerd. Zij controleert behoud van B en zijn invoer na bewaren van A, gescheiden deelinformatie en ontvangers, heropenen van hetzelfde id, een niet alsnog gestarte download en een achterhaald hervatverzoek. De initiële tegenproef faalde aantoonbaar op het sluiten van B. Een aanvullende hervatproef greep eerst op de API aan terwijl de app haar eigen laadfunctie gebruikt; die testhaak is gecorrigeerd, zonder tijdslimieten te verruimen.

De definitieve sequentiële reeks slaagt: **8 toetsen in 7 afzonderlijk uitgevoerde bestanden, geen mislukt of overgeslagen**. Daaronder de nieuwe tegenproef, widgethervatting, volledige bestandenbediening, gebaren en bestaande Drop-bediening voor delen, kopiëren, intrekken en antwoordverlies. Een eerste gecombineerde run eindigde zonder volledige einduitslag en wordt niet als geslaagd bewijs gebruikt; de afzonderlijke logs bevatten ieder een volledige uitslag.

CURE: schuldreductie sluit aantoonbare vermenging door late antwoorden. Consolidatie houdt de binding bij de bestaande paneeleigenaar; geen tweede contextregister, opslag of editor. Retirement vervangt de ongebonden callbacks en id-only-controles door controle van de actuele openbeurt. De bestaande serverautoriteit en versiecontrole blijven ongewijzigd. Dit annuleert geen al gestarte servermutatie, lost geen inhoudelijk conflict automatisch op en kwalificeert geen andere app of native module. Het volledige widgetplan en brede releasekwalificatie blijven open.

De definitieve bundels en afgeleide registers zijn vernieuwd; de bestaande appbeelden zijn ongewijzigd hergebruikt. **27 taalbewijstoetsen** slagen zonder overslaan. `node scripts/check.js` eindigt met exitcode 0 (`Alles in orde`); ontwerpsysteemcontrole en `git diff --check` slagen. Dit is lokale deelkwalificatie. De volledige PR-voorbereiding wordt afzonderlijk op de schone kandidaat geprobeerd; de bredere widget- en releasekwalificatie blijft open.

## Dertiende bouwronde: Agenda-acties blijven bij de oorspronkelijke afspraak

Basis `5f79ae9e48e7658c2bc16eed55416c08fc738c58`, domein Agenda binnen de bestaande werkplek. De paneelbediening gebruikt nu een concrete openbeurt voor bewaren, uitnodigen, antwoorden, verwijderen en het openen van een Meet-ruimte. Een antwoord voor een gesloten of vervangen paneel verandert het nieuwe paneel niet; ook opnieuw openen van dezelfde recordreferentie begint een nieuwe beurt. Een oude bewaarbeurt kan de knopstatus van een nieuwe beurt niet vrijgeven. De ontvanger begint bij iedere afspraak leeg, en een lopende uitnodiging wist geen ondertussen nieuw ingevulde ontvanger. Uitnodigen en antwoorden vereisen de bestaande domeinbevestiging, niet alleen een transportantwoord zonder fouttekst.

De browsertegenproef met echte accounts en HTTP-opslag faalde vóór de reparatie op het meenemen van de ontvanger van A naar B. De definitieve proef vertraagt alleen de aflevering van echte serverantwoorden. Zij bewaakt de afzonderlijke deelnemers en invoer, verwijderen zonder het andere paneel te sluiten, heropenen van dezelfde afspraak, geen late navigatie naar Meet, antwoorden zonder het volgende concept te verliezen, en een antwoord zonder domeinbevestiging. De werkelijke verwijdering en deelnamestatus worden apart bij de server nagelezen. Samen met de bestaande Agenda-browserproef, Agenda- en Agenda Pro-brontoetsen en Meet-credentialtoetsen slagen **17 toetsen zonder mislukkingen of skips**.

CURE: schuldreductie begrenst late antwoorden tot hun oorspronkelijke afspraak. Consolidatie houdt de bediening bij het bestaande Agenda-paneel en de bestaande bron-API's. Retirement vervangt ongebonden callbacks en recordgelijkheid door controle van de openbeurt, zonder tweede editor of opslag. De preflight houdt onbekenden rond routewaarneming, procesgraaf en commitgebonden PR-snapshot. Dit annuleert geen al uitgevoerde serveractie en voegt geen versiecontrole, gerichte widgethervatting of nieuwe Edge/Rahul-objectbinding voor Agenda toe. Die vervolgstappen en de overige fasen van WIDGETWERKPLEKKEN.md blijven open. Geen merge of uitrol.

De productiebuild en afgeleide registers zijn vernieuwd. Alle **27 taalbewijstoetsen** slagen zonder skips; de bestaande grens voor productiegeschiktheid van 114 talen blijft staan. De algemene broncontrole eindigt met exitcode 0 (`Alles in orde`), evenals de ontwerpsysteemcontrole en `git diff --check`. Dit is lokale deelkwalificatie. De volledige PR-voorbereiding wordt afzonderlijk op de schone kandidaat geprobeerd; het volledige widgetplan en releasekwalificatie blijven open.

## Veertiende bouwronde: afspraken hervatten vanuit de Agenda-widget

Basis `8cae7fb5e88117f42d6830bf7a8b93b2e43fec03`. De persoonlijke Agenda-widget toont voor maximaal drie zichtbare momenten een gerichte hervatknop. Alleen persoonlijke afspraak-ids reizen mee; boekingen en de Foundation-agenda krijgen geen ledenroute of nieuwe bevoegdheid. De bestaande framehost houdt verschillende afspraakadressen als afzonderlijke werkstukken. Een al geopend paneel behoudt zijn invoer; heropenen van een gesloten paneel leest opnieuw uit de bron.

De bestaande eigen lijst zoekt eerst de huidige basisdatum bij het id; het bestaande bereik levert daarna het volledige actuele afspraakrecord. Daardoor blijft een verplaatste afspraak vindbaar en wordt een weergegeven herhaling niet ongemerkt de nieuwe begindatum van de hele reeks. Een verdwenen of ontoegankelijk record meldt dat het niet beschikbaar is en opent geen vervangende lege afspraak. Een trage hervatting respecteert een nieuwere paneelkeuze. De Agenda-API controleert de oorspronkelijke sessie vóór en na het verzoek. Uitnodigingen houden de bestaande alleen-lezen velden en antwoordbediening.

De contextaansluiting laadt vóór de app en publiceert de actieve afspraakverwijzing, zonder notitietekst. Titel en werkelijk bronadres volgen het paneel; sluiten wist de actieve objectcontext, terwijl het opgeslagen bronadres hervatbaar blijft. De bestaande Edge/Rahul-brug vervoert deze verwijzing. Dit voegt geen nieuwe canonieke Agenda-opzoeker of uitvoeringsbevoegdheid aan Rahul toe. De bijna volle appbron is via de bestaande bundelaar verdeeld in overzicht, bronhervatting en bediening; het browserpad en de domein-API's blijven gelijk.

De definitieve sequentiële reeks slaagt: **17 toetsen zonder mislukkingen of skips**. De nieuwe Chromiumproef gebruikt echte accounts, HTTP-opslag en werkplekframes voor twee afzonderlijke afspraken, conceptbehoud, herhaling/basisdatum, actuele verplaatsing, bewaren/herladen, ontoegankelijke en verwijderde bronnen, uitnodigingsrechten, late hervatting en sessiewisseling. Zij controleert ook dat de Foundation-agenda en boekingen geen persoonlijke hervatknop krijgen en dat de Edge/Rahul-projectie geen notitietekst bevat. Bestaande Agenda-bediening en antwoordisolatie, Notities- en Bestanden-hervatting, widgetcatalogus en familiegrenzen blijven groen. Een oudere antwoordproef verwachtte na herladen nog het maandraster; de fixture sluit nu expliciet de hervatte afspraak en kiest Maand. De oorspronkelijke gedragsasserties en tijdslimieten zijn behouden.

CURE: schuldreductie sluit ongericht openen en onbeheerst overschrijven van al open invoer bij hervatten. Consolidatie hergebruikt de eigen lijst, het bereik, het paneel en de framehost. Retirement vervangt de ongerichte widgetingang en scheidt de bestaande bronverantwoordelijkheden via de bundelaar. De preflight houdt onbekenden rond routewaarneming, procesgraaf en commitgebonden PR-snapshot. Dit geeft Agenda geen native multi-instancekwalificatie, automatische conceptopslag, versiecontrole of offline herstel. De overige fases van WIDGETWERKPLEKKEN.md en releasekwalificatie blijven open. Geen merge of uitrol.

De definitieve build, serviceworkers, appbeeldherkomst en afgeleide registers zijn vernieuwd; de bestaande appbeelden zijn hergebruikt. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole (`Alles in orde`), ontwerpsysteemcontrole en `git diff --check` slagen. De extra schermcontrole vond de oude Agenda-bronmeting; SCHERMFUNCTIE is opnieuw gegenereerd en de controle slaagt daarna. Dit is lokale deelkwalificatie. Volledige PR-voorbereiding wordt op de schone kandidaat afzonderlijk geprobeerd; geen algemene app- of releaseclaim.

## Vijftiende bouwronde: Agenda bewaart de gelezen bronrevisie

Basis `61fbecd12a4efcaa0d641f5bf088c0b29ef02e68`. Agenda publiceert nu een revisie van het afspraakrecord. De bestaande editor stuurt de geopende revisie mee. Pro-bewaren zoekt de actuele bron opnieuw op en controleert de revisie in de bestaande duurzame mutatiecallback, voordat afspraakvelden of uitnodigingskopieën veranderen. Een oudere of ongeldige revisie krijgt 409; het open paneel en de eigen invoer blijven behouden. Een verdwenen bron wordt niet opnieuw aangemaakt. Bestaande records zonder revisie beginnen op nul.

De bewaarverantwoordelijkheid is uit het bijna volle Pro-bestand naar `agenda-bewaren.js` verplaatst, binnen hetzelfde Agenda-domein, met dezelfde broncollectie en duurzame opslagfunctie. De basisroute voor wijzigen verhoogt eveneens de revisie. Bestaande koppelingen zonder revisie blijven compatibel en hebben zelf geen conflictgarantie; hun bronwijziging maakt een oudere revisie in de editor wel ongeldig. Deelnamestatus en uitnodigingsbediening zijn niet omgebouwd tot inhoudelijke revisieacties. Er is geen nieuwe opslagroute of cliëntkopie van de agenda.

Een bevestiging draagt de revisie van haar eigen mutatie, ook als inmiddels een volgende bewerking bestaat. Wie tijdens bewaren verder typt, houdt die invoer en gebruikt de zojuist bevestigde revisie voor de volgende bewaring. Bij een weigering voordat de mutatie mag lopen blijven de afspraak en uitnodigingskopie intact; wijzigingsseintjes worden pas na succesvolle terugkeer van de bestaande opslagfunctie verstuurd. Dit geeft geen nieuwe compensatiegarantie voor een fout ná mutatie en kwalificeert geen PostgreSQL- of crashscenario.

De eerste tegenproef faalde op het ontbreken van de bronrevisie. De definitieve reeks slaagt: **17 bron-, SQLite- en browsertoetsen zonder mislukkingen of skips**, waaronder gelijktijdige HTTP-bewerkingen (één succes en één conflict), ongeldige revisies, wijzigingen via de basisroute, geweigerde opslag vóór mutatie, uitnodigingsrechten en kopieën, antwoordisolatie, Agenda-bediening en werkplekhervatting. De bestaande SQLite-keten controleert de werkelijk opgeslagen revisies en behoudt één FULL-commit voor een notitie met gekoppelde afspraak. De uitgebreidere browserproef voor verder typen tijdens bewaren slaagt daarna afzonderlijk; deze overlappende proef wordt niet opgeteld.

CURE: schuldreductie begrenst overschrijven door oudere editors en bindt de bevestiging aan de eigen mutatierevisie. Consolidatie houdt de revisie bij dezelfde Agenda-bron en gebruikt de bestaande duurzame bundel en editor. Retirement vervangt de onvoorwaardelijke Pro-mutatie vóór de bundel door controle en mutatie in de callback; de bron volgt nu de bewaarverantwoordelijkheid. Preflight houdt contextonbekenden. Volledige native appkwalificatie, automatische conceptopslag, canonieke Agenda-opzoeking voor Rahul en overige fasen van WIDGETWERKPLEKKEN.md blijven open. Geen merge of uitrol.

De **14 aanvullende toetsen voor gezinsagenda en herinneringen** slagen zonder skips. Build, registers en taalbewijs zijn vernieuwd; **27 taalbewijstoetsen** slagen zonder overslaan. De eerste algemene broncontrole vond twee achterlopende tellingen na de nieuwe bewaar-module; OBJECTMODEL en COMMERCE zijn opnieuw gegenereerd. De definitieve broncontrole eindigt met exitcode 0 (`Alles in orde`). Deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen normwijziging. De volledige PR-voorbereiding wordt op de schone kandidaat afzonderlijk geprobeerd; dit blijft lokale deelkwalificatie.

## Zestiende bouwronde: Rahul leest de actieve afspraak bij Agenda zelf

Basis `efa610f4c998d5ae3a64990b7766e898d355a8d8`. De al bestaande widget → Agenda-paneel → Edge/Rahul-verwijzing krijgt nu een canonieke bronopzoeker. Agenda meldt de soort `afspraak` bij de bestaande contextketen. Iedere vraag leest de actuele persoonlijke bron of de eigen uitnodigingskopie via de bestaande Agenda-opslagdeur. Eigenaarschap en toegang worden opnieuw gecontroleerd. Ontbrekende, verwijderde, dubbelzinnige, vreemde, gezins- en zaakbronnen leveren geen canonieke persoonlijke afspraakcontext. De opzoeker maakt geen opslag aan en verandert geen bron.

De positieve veldlijst omvat datum, begin/einde, herhaling/einddatum, revisie, uitnodigingsvlag en eigen antwoordstatus. Tekstwaarden zijn beperkt tot geldige kalender-/tijdvormen en gesloten domeinwaarden. Titel, notitie, locatie, deelnemersnamen en organiserende bronverwijzingen reizen niet mee in dit beeld. Vervalste cliëntlabels en cliëntvelden vervangen de bron niet. Een herhalende afspraak draagt haar basisdatum en herhaalregel; dit berekent geen volgende occurrence of beschikbaarheid. De context verleent geen nieuwe mutatiebevoegdheid aan Rahul.

De HTTP-tegenproef vóór de aansluiting faalde omdat het model alleen een onopgeloste afspraakverwijzing ontving. Na aansluiting slagen **40 gerichte bron- en HTTP-toetsen zonder mislukkingen of skips**, waaronder de nieuwe domeinproeven, bestaande menscontext, Agenda Pro, bronrevisies en reisconceptcontext. De nieuwe HTTP-proef gebruikt echte accounts en opslag, met een lokale modelstub die de werkelijk ontvangen berichten vastlegt. Zij verifieert de huidige tijd/revisie na wijziging, geen Agenda-mutatie door de vraag, weigering van andere eigenaar en verouderde context, eigen uitnodiging/antwoord, en intrekking na verwijdering. Dit toetst de modelinvoer; het bewijst geen kwaliteit van gegenereerde antwoorden. De **twee bestaande Agenda-widgetbrowserproeven** slagen eveneens zonder skips: hervatting, invoer-/revisiebehoud en isolatie van late antwoorden blijven intact.

CURE: schuldreductie sluit de ontbrekende bronopzoeking achter een actieve afspraakverwijzing. Consolidatie gebruikt dezelfde Agenda-opslagdeur en bestaande contextketen, zonder tweede collectie of rechtenregister. Retirement vervangt voor deze soort de onopgeloste context door gecontroleerde bronlezing; de generieke weigeringspaden blijven behouden. De preflight houdt contextonbekenden. Grenzen: persoonlijke afspraakcontext, geen gezins-/zaakcontext, geen vrijetekstprojectie, geen nieuwe uitvoeringsactie, geen algemene schaal- of releasekwalificatie. Het volledige widgetplan en de overige fasen van WIDGETWERKPLEKKEN.md blijven open. Geen merge of uitrol.

Build en afgeleide registers zijn vernieuwd; de bestaande appbeelden zijn hergebruikt. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole (`Alles in orde`), deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De extra bronmodule verandert alleen de gemeten bestands-/domeintellingen in OBJECTMODEL en COMMERCE; normen zijn niet aangepast. De volledige PR-voorbereiding wordt afzonderlijk op de schone kandidaat uitgevoerd. Dit blijft lokale deelkwalificatie, geen bewijs voor het hele widgetplan of een release.

De brede voorbereiding kon deze ronde starten. Alle 18 bronpoorten slaagden, maar de registerronde vond achterstanden in AFGELEID, CAPABILITEIT, EDGEKAART, EXPERIENCEWERKT, LOOP-FABRIC-COVERAGE, MAGNAATLAB, PLAATSVORM en STILLEZING. Die registers zijn met hun bestaande generators vernieuwd; de bestaande invoersporen van PLAATSVORM en STILLEZING zijn opnieuw gemeten en behouden. Het betreft broninventaris, tellingen, bronhash en gewijzigde regelnummers, geen nieuwe gedrags- of gereedheidsclaim. AFGELEID houdt de drie widgetdocumenten zichtbaar als ONBESLIST; hun eigenaarsclassificatie is niet door een meetresultaat vervangen. De **75 gerichte registertoetsen** slagen daarna zonder skips. De oorspronkelijke mislukte voorbereidingsronde blijft bewaard; een nieuwe schone kandidaat krijgt opnieuw de volledige voorbereiding.

## Zeventiende bouwronde: taakvinkjes volgen de gelezen lijstversie

Basis `e497fc8eaf915921cdad0f6ed7e09382fd0f5651`. Een concrete HTTP-tegenproef toonde dat een oud vinkje na herschikking de andere taak op dezelfde lijstpositie wijzigde (200 waar 409 nodig was). De takenwidget en het Notities-bord sturen nu de gelezen bronrevisie naar de bestaande vinkroute. De widgetactie vereist die revisie. De server zoekt toegang en bron opnieuw op binnen de bestaande duurzame mutatiecallback, voordat een taak wordt gewijzigd. Een oude of ongeldige revisie geeft 409; ingetrokken deeltoegang geeft 404. Gelijktijdige vinkjes op dezelfde revisie leveren één succes en één conflict. De bevestiging draagt de revisie van haar eigen mutatie.

De widget houdt het eerdere vinkje bij een weigering en biedt expliciet opnieuw laden aan. De bordkaart wacht op domeinbevestiging, blokkeert dubbelklikken tijdens het verzoek en toont de bronfout. Bestaande API-koppelingen zonder revisie blijven compatibel en hebben zelf geen conflictgarantie; hun wijzigingen verhogen wel de bronrevisie. Dit is geen automatische conflictoplossing of wijziging van al gestarte serveracties. De vinkverantwoordelijkheid is uit het bijna volle Notities-bestand gehaald naar `notities-vink.js`, met dezelfde bronzoeker en opslagbundel.

Bewijs: **22 toetsen slagen zonder mislukkingen of skips**: HTTP-herschikking, ongeldige revisies, gelijktijdigheid, gedeelde bewerking en intrekking, toegang na wachten op opslag, eigen bevestigingsrevisie, bestaande SQLite-commitketen, widgetverversing, sessie-/familiegrenzen en Notities-hervatting. De nieuwe Chromiumproef gebruikt echte accounts en HTTP-opslag en controleert oude vinkjes vanuit zowel widget als bord, ongewijzigde andere taken, en herstel na expliciet verversen. **Drie aanvullende toetsen** voor volledige Notities-bediening en widgetcatalogus slagen eveneens.

CURE: schuldreductie sluit de concrete verwisseling van taken door een oude positie. Consolidatie houdt widget en bord bij dezelfde vinkroute, bronrevisie en duurzame opslag. Retirement vervangt de vooraf vastgehouden bron en ongebonden vinkverzoeken door actuele broncontrole in de callback. Contextonbekenden, legacy-clients zonder revisie, bredere native appkwalificatie en alle overige fases van WIDGETWERKPLEKKEN.md blijven zichtbaar open. Geen merge of uitrol.

De **11 aanvullende opslagtoetsen** slagen zonder skips, waaronder duurzaamheid en bestaande vink-/deel-/verwijderketens. De build en afgeleide registers zijn vernieuwd; **27 taalbewijstoetsen** slagen. Algemene broncontrole (`Alles in orde`), deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Dit blijft lokale deelkwalificatie. De volledige PR-voorbereiding volgt afzonderlijk op de schone kandidaat.

De betrokken capability-, module-, Experience- en broninventarissen zijn opnieuw gegenereerd op de vastgelegde bron; bestaande invoersporen zijn behouden. **54 registertoetsen** slagen zonder skips. Alleen gemeten tellingen, bronhash en broninventaris veranderden; geen norm of gereedheidsstatus is aangepast.

## Achttiende bouwronde: doorwerken tijdens het bewaren van een notitie

Basis `32bda87d1202dc6edac94b67e5d229f6d2877d70`. Een browsertegenproef met echte HTTP-opslag en een vertraagd antwoord toonde dat een bevestiging nieuwere invoer sloot. De bestaande Notities-editor vergelijkt nu de ingestuurde inhoud met de huidige invoer. Verder typen, gewijzigde lijstpunten, een nog niet toegevoegd taakpunt of een ingevulde ontvanger houden de editor open. De bevestigde id en revisie worden overgenomen voor de volgende bewaring. Ook de eerste bewaring van een nieuwe notitie houdt vervolgwerk bij dezelfde bron; delen en verwijderen worden na die bevestiging beschikbaar.

Bewaren, vastpinnen en archiveren delen dezelfde afronding. Pin- en archiefknoppen volgen de bevestigde toestand, zonder de nieuwere invoer opnieuw te vullen. Een deelbevestiging wist alleen de ontvanger die nog ongewijzigd in het veld staat. Ontvanger en nog niet toegevoegd taakpunt beginnen bij een andere geopende bron leeg. Een bewaarweigering blijft bij de bijbehorende open editor. Dit voegt geen automatische conceptopslag toe: expliciet sluiten of herladen bewaart niet-ingestuurde invoer niet.

De definitieve gerichte reeks slaagt: **8 toetsen zonder mislukkingen of skips**. De nieuwe Chromiumproef controleert inhoud tijdens vertraagd bewaren, vervolgopslaan met de bevestigde revisie, pin/archief omkeren, lijstinvoer, nieuw ingevulde ontvanger, werkstukwisseling en één bron bij doorwerken na de eerste bewaring. De bestaande proeven voor widgethervatting, conflicten, taakvinkjes, gedeelde Notities-bediening, verwijderantwoorden en selectieve opslag blijven groen. Een eerste proefopstelling verwijderde haar onderscheppingsroute te vroeg; die meetfout is hersteld vóór de afzonderlijk vastgelegde falende producttegenproef. Geen normen of tijdslimieten zijn versoepeld.

CURE: schuldreductie sluit verlies van vervolgwerk bij een late bevestiging. Consolidatie gebruikt dezelfde editor, bewaarroute, revisie en contextaansluiting. Retirement vervangt drie onvoorwaardelijke afsluitingen door één inhoudsgebonden afronding. De preflight houdt contextonbekenden. Andere apps, native kwalificatie en de overige fases van WIDGETWERKPLEKKEN.md blijven open. Geen merge of uitrol.

Build en afgeleide inventarissen zijn vernieuwd; de bestaande appbeelden zijn hergebruikt. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole (`Alles in orde`), deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Dit blijft lokale deelkwalificatie; de volledige voorbereiding wordt op de schone kandidaat afzonderlijk uitgevoerd.

De betrokken Experience-bronhash is opnieuw gemeten en de bestaande broninventarissen behouden hun invoersporen. **31 gerichte registertoetsen** slagen zonder skips. Alleen de bronhash en meetstempels veranderen; geen norm, inventarisinhoud of gereedheidsstatus is aangepast.

## Negentiende bouwronde: Notities vernieuwt de verbonden bronwidgets

Basis `124bd96de72ec38d7558195c4aa7e3c3cb9f8c8b`. De bestaande Notities-API publiceert nu na een bevestigde mutatie `rtg-widget-changed`. De al aanwezige framebrug vervoert dit signaal naar de widgethost, die opnieuw bij de eigen bron leest. Bewaren en verwijderen actualiseren Notities en Agenda, omdat een notitie een gekoppelde herinnering kan hebben. Afvinken en delen actualiseren alleen Notities. Dezelfde API bedient ook de bestaande bord- en gebarenacties; er is geen tweede mutatiepad of cache toegevoegd.

Alleen HTTP 200 met expliciet `ok: true`, zonder domeinfout en onder dezelfde oorspronkelijke sessie, levert een signaal. Lezen en onbekende routes doen dat niet. Het signaal bevat uitsluitend de bron-id, geen notitietekst, titel, ontvanger, token of ingevuld formulier. Dit is een verzoek tot actuele bronlezing en geen claim dat een Agenda-koppeling slaagt; de bestaande Agenda-opslag en foutgrenzen blijven leidend. Expliciet sluiten en de periodieke achtergrondlezing blijven als bestaande fallback bestaan.

Bewijs: **10 gerichte toetsen slagen zonder mislukkingen of skips**. De contracttegenproef faalde vóór de aansluiting door ontbrekende signalen. De nieuwe Chromiumproef gebruikt echte accounts, HTTP-opslag, de framehost en beide bronwidgets. Een vertraagde bewaarbevestiging vernieuwt titel en herinneringstijd achter het open werkstuk, zonder terugknop, herladen of timer en zonder nieuwe invoer in de editor te vervangen. Verwijderen laat beide bronverwijzingen verdwijnen. Conflicten en lezen veroorzaken geen ververslus. De contractproeven begrenzen mutaties, fouten, ontbrekende bevestiging, onleesbare antwoorden en sessiewisseling. Bestaande hervatting, doorwerken, gedeelde Notities-bediening, oude taakvinkjes en widgetverversing blijven groen.

CURE: schuldreductie sluit de ontbrekende aansluiting tussen een bevestigde lokale bronmutatie en de bestaande widgetbrug. Consolidatie gebruikt hetzelfde eventsignaal, de eigen bronroutes en de bestaande sessiegrens. Retirement vervangt de afhankelijkheid van sluiten of wachten voor deze lokale mutaties door gericht verversen, zonder de fallback te verwijderen. De preflight houdt contextonbekenden. Dit is geen algemene realtime-aansluiting voor andere tabbladen, apparaten of andere apps en voegt geen automatische conceptopslag toe. Alle overige fases van WIDGETWERKPLEKKEN.md en releasekwalificatie blijven open. Geen merge of uitrol.

Build en afgeleide inventarissen zijn vernieuwd; bestaande appbeelden zijn hergebruikt. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole (`Alles in orde`), deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Dit blijft lokale deelkwalificatie. De volledige voorbereiding volgt afzonderlijk op de schone kandidaat.

De Experience-bronhash is opnieuw gemeten op de vastgelegde bron. **17 gerichte registertoetsen** slagen zonder skips. Alleen de bronhash verandert; normen, inventarisinhoud en gereedheidsstatus blijven gelijk.

## Twintigste bouwronde: Agenda verbindt bevestigd werk met widget en Edge

Basis `b528720e332cf9192997625f86766b56ec8b0b6a`. De bestaande Agenda-API publiceert na bevestigde lokale mutaties het bestaande `rtg-widget-changed`-signaal. De framebrug laat de Agenda-widget opnieuw bij haar bron lezen. Bewaren, toevoegen, wijzigen, verwijderen, uitnodigen en antwoorden vereisen HTTP 200, `ok: true` en geen domeinfout. De bestaande planningsroute heeft haar eigen contract: alleen `gedaan: true` buiten de handmatige route telt. Lezen, ICS-export, onbekende routes, fouten en gewijzigde sessies publiceren niets. Het signaal bevat uitsluitend de bron-id; afspraakinhoud en deelnemers reizen niet mee.

Wie tijdens de eerste bewaring van een afspraak verder typt, houdt de editor open. Na bevestiging worden de nieuwe bronverwijzing, titel en het hervatadres direct aan de bestaande Edge/Rahul-context doorgegeven. De bestaande bediening voor een opgeslagen bron, waaronder uitnodigen, wordt beschikbaar zonder de nieuwere invoer te vervangen. Dezelfde paneelbeurtcontrole blijft gelden: een late bevestiging mag een andere geopende afspraak niet tot haar bron maken. Uitnodigingen en boekingen houden hun bestaande lees- en bewerkingsgrenzen; Rahul krijgt geen nieuwe uitvoeringsrechten.

Bewijs: **13 gerichte toetsen slagen zonder mislukkingen of skips**. De contracttegenproeven faalden vóór de aansluiting door ontbrekende signalen. De nieuwe Chromiumproef gebruikt echte accounts, HTTP-opslag, de framehost, bronwidget en Edge/Rahul-projectie. Een nieuwe afspraak verschijnt na een vertraagde bevestiging direct in widget en actieve context, met behoud van vervolgtekst. Uitnodigen werkt vanuit datzelfde open paneel; vervolgopslaan behoudt één bron en de bevestigde revisie, vernieuwt de tijd en verwijdert daarna de juiste widgetverwijzing. Vrije notitietekst komt niet in de contextprojectie. Conflicten en lezen veroorzaken geen ververslus. De bestaande proeven voor paneelisolatie, hervatting, bronrevisies, canonieke Agenda-context en widgetverversing blijven groen. De planningscontractproef toetst de antwoordgrens, geen modelkwaliteit of nieuwe planningmotor.

CURE: schuldreductie sluit de ontbrekende widgetinvalidatie en broncontext na de eerste bewaring met vervolgwerk. Consolidatie gebruikt dezelfde Agenda-API, bronwidget, paneelcontext, framebrug en bedieningsregels. Retirement vervangt wachten op sluiten/heropenen voor deze bevestigde lokale acties; bestaande achtergrondlezing blijft als fallback behouden. De preflight houdt contextonbekenden. Dit is geen algemene realtime-aansluiting tussen tabbladen, apparaten of andere apps en geen automatische conceptopslag. Alle overige fases van WIDGETWERKPLEKKEN.md en releasekwalificatie blijven open. Geen merge of uitrol.

Build en afgeleide inventarissen zijn vernieuwd; bestaande appbeelden zijn hergebruikt. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole (`Alles in orde`), deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Dit blijft lokale deelkwalificatie. De volledige voorbereiding volgt afzonderlijk op de schone kandidaat.

De Experience-bronhash is opnieuw gemeten op de vastgelegde bron. **17 gerichte registertoetsen** slagen zonder skips. Alleen de bronhash verandert; normen, inventarisinhoud en gereedheidsstatus blijven gelijk.

## Eenentwintigste bouwronde: Bestanden vernieuwt de verbonden widget

Basis `a3621b6989f626a270b4d54ee266b13ce3183268`. De bestaande Bestanden-API stuurt na bevestigde mutaties het bestaande bronververssignaal. Upload en afgeronde deelupload vereisen een geldige bron-id, delen een bevestigde deelnemerslijst, de overige ondersteunde mutaties hun eigen `ok: true`-antwoord. HTTP-fouten, domeinfouten, onbekende routes, lezen en gewijzigde sessies blijven stil. Upstart en losse uploadstukken zijn geen afgerond document en publiceren niets. De bestaande prullenbak-/hersteladapter loopt via dezelfde actie-API en publiceert eenmaal. Het signaal bevat uitsluitend `bestanden`, geen bytes, namen of deelnemers.

De echte browserketen uploadt naast een open document met onbewaarde titel, hernoemt een andere bron en controleert een oud revisieconflict. Een deelupload vernieuwt pas bij afronding; verwijderen en herstellen volgen de bestaande documentcapability. Widget en bron komen overeen, de actieve Edge/Rahul-verwijzing blijft bij het open document en de nieuwe titel blijft onbewaard. De eerste browseropstelling miste het vastpinnen van de widget en gebruikte aanvankelijk een onjuiste selector; deze opstellingsfouten zijn hersteld zonder productnormen te wijzigen. Contracttegenproeven toonden vóór de aansluiting de ontbrekende signalen.

CURE: schuldreductie sluit de ontbrekende lokale invalidatie. Consolidatie houdt de bestaande transport-, upload-, capability- en frame-eigenaren. Retirement vervangt wachten op sluiten/de timer door gericht verversen, met behoud van de fallback. Het transport is binnen dezelfde bronbundel uit het bijna volle overzichtsbestand gehaald; browserpad en API blijven gelijk. Geen serveropslagwijziging, algemene realtime-aansluiting, automatische conceptopslag of brede documentkwalificatie. De preflight houdt contextonbekenden.

## Tweeëntwintigste bouwronde: Regie draagt de gekozen servicezaak over

De Regie-module gaf de gekozen zaak niet door aan de bestaande hulplaag. Daar werkten menselijke overdracht en schermdelen vervolgens met de eerste lopende zaak. De module geeft nu de bron-id mee. De gids herleest de eigen Service-lijst en bindt de bestaande bediening uitsluitend aan die gekozen lopende zaak. Een reeds geopende gids neemt een nieuwe expliciete keuze over. Een ontbrekende zaak geeft een duidelijke melding en geen vervangende knoppen voor menselijke overdracht, schermdelen of bellen. Algemene hulp zonder zaakselectie blijft behouden.

De browsertegenproef faalde vóór de wijziging doordat algemene hulp ook de andere zaak presenteerde. De echte Regie-naar-hulp-keten controleert twee eigen zaken, de verstuurde overdrachts-id en de uiteindelijke bronstatus: alleen de gekozen zaak wacht op een mens. Heropenen op de andere zaak, een ontbrekende bron en terugkeer naar algemene hulp worden apart getoetst. De bestaande hulpcontroles bewaken HTTP-/domeinfouten en late antwoorden na actorwisseling. Dit is bewijs voor de ledenkant; geen kwalificatie van medewerker-, organisatie- of Concierge-overdracht.

CURE: schuldreductie voorkomt verlies van de gekozen bron bij overdracht. Consolidatie hergebruikt de gids, haar sessiecontrole, bestaande Service-routes en serverautorisatie. Retirement vervangt de ongerichte open-call voor Regie; de algemene ingang blijft bestaan. Er is geen nieuwe case-engine, schrijver of bevoegdheid toegevoegd. De preflight houdt contextonbekenden. Het volledige plan en alle overige open fases blijven leidend.

Gezamenlijk eindbewijs voor bouwrondes 21–22: **35 gerichte toetsen slagen, 0 mislukt en 0 overgeslagen**, na de laatste build. **27 taalbewijstoetsen** slagen. Build, drie gepinde appbeelden en afgeleide inventarissen zijn vernieuwd; de beelden zijn visueel gecontroleerd. Algemene broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De bestaande melding over 912 verouderde APPWERKT-bewijzen blijft zichtbaar. Dit is lokale deelkwalificatie, geen voltooiing van alle widgetfamilies of releasekwalificatie.

De Experience-bronhash is opnieuw gemeten op de vastgelegde bron; **17 gerichte registertoetsen** slagen zonder skips. Alleen de bronhash verandert; normen, inventarisinhoud en gereedheidsstatus blijven gelijk. De volledige PR-voorbereiding volgt op de schone kandidaat.

## Drieëntwintigste bouwronde: het gekozen Servicegesprek vervolgen

Basis `83dfae2674c98a98144e94fa02baba6c80b2a219`. Regie opent nu via de bestaande gerichte hulplaag ook het gesprek van de gekozen Servicezaak. De gids leest de bestaande ledenprojectie opnieuw en toont de berichten uit die brontijdlijn. De bestaande antwoordroute ontvangt uitsluitend de gekozen zaak-id en de expliciet verstuurde tekst. Er komt geen nieuwe zaakschrijver, opslag, bevoegdheid of autonome uitvoerder bij. Algemene hulp zonder zaakselectie blijft behouden.

Alleen een geldige bronlezing voor hetzelfde id maakt reageren beschikbaar; bronuitval of een ongeldig antwoord wordt niet als een leeg gesprek gepresenteerd. Verversen raakt de tekstinvoer niet. Een antwoord vereist de expliciete domeinbevestiging voor dezelfde zaak. Tijdens verzending is de knop geblokkeerd; verder typen blijft mogelijk. Na bevestiging wordt uitsluitend onveranderde verstuurde invoer gewist. Een laat antwoord voor een gesloten gids, een andere zaak of een andere sessie publiceert niets in het nieuwe werkstuk. Leesbeurten voorkomen dat oudere verversantwoorden een nieuwere lezing vervangen. Afgeronde zaken krijgen geen actieve antwoordknop.

Bij onzekere ontvangst blijft de tekst staan met de aanwijzing het gesprek te controleren vóór opnieuw versturen. De bestaande Service-route behandelt ieder nieuw bericht als een nieuwe handeling; er is geen automatische herhaling, nieuwe idempotentiebelofte of crash-/PostgreSQL-kwalificatie toegevoegd. Ook de serveropslag is ongewijzigd. Een al verwerkte serverhandeling wordt door het sluiten of wisselen van de gids niet teruggedraaid. De gespreksinhoud wordt niet aan Edge/Rahul gepubliceerd en niet lokaal als concept opgeslagen.

Bewijs: **35 gerichte toetsen slagen, 0 mislukt en 0 overgeslagen**. De browsertegenproef faalde vóór de aansluiting door de ontbrekende gespreksbediening. De nieuwe echte Regie-keten toetst bronberichten, antwoorden en teruglezen, vertraagde bevestiging, vervolgtekst, bron- en actorwisseling, verkeerde bevestigings-id, ontbrekende domeinbevestiging, ongeldige leesantwoorden, bronuitval en herstel. De bestaande Regie-, algemene hulp-, DS-, focus- en toetsenbordproeven blijven groen. Dit is bewijs voor de ledenkant; inhoudelijke besluiten, Concierge-, medewerker- en organisatieketens blijven afzonderlijk open.

CURE: schuldreductie maakt de bestaande gesprekstaak bereikbaar vanuit het gekozen werkstuk en voorkomt verlies of vermenging van invoer bij vertraagde antwoorden. Consolidatie gebruikt dezelfde gids, sessiegrens, Service-ledenprojectie en bronwriter. Retirement verdeelt de bijna volle hulpbundel bij de gespreksverantwoordelijkheid; het browserpad en de algemene hulpingang blijven bestaan. De preflight houdt contextonbekenden. Het volledige widgetplan en alle overige open fases blijven leidend. Geen merge of uitrol.

Build en afgeleide inventarissen zijn vernieuwd. **27 taalbewijstoetsen** slagen zonder skips. Algemene broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De nieuwe browserketen is na de build opnieuw geslaagd; deze herhaling telt niet opnieuw mee bij de 35 toetsen. Dit blijft lokale deelkwalificatie. De volledige voorbereiding volgt op de schone kandidaat.

De Experience-bronhash is opnieuw gemeten op de vastgelegde bron; **17 gerichte registertoetsen** slagen zonder skips. Alleen de bronhash verandert; normen, inventarisinhoud en gereedheidsstatus blijven gelijk.

## Vierentwintigste bouwronde: samenwerking richt zich op het werkstuk

Basis `2c7c1baa3fcca3ec8c4aa82c0dfda8a86ab2982b`. De drie bestaande orchestratieregels werken nu op geregistreerde exemplaren. Een `travel.driver.attached`-signaal gebruikt de herkomst van de bestaande broker, niet een vrij gekozen id in de payload. Alleen dat reisexemplaar krijgt de bijbehorende stand. Het gesprekssignaal kiest alleen een reis wanneer precies één exemplaar beschikbaar is; bij meerdere reizen is geen relatie bewezen en verandert geen willekeurige reis. De bestaande kritieke veiligheidsregel blijft een werkruimtebreed beleid en bereikt alle relevante Safety-, Messages- en Travel-exemplaren. Andere modules blijven staan. Verdwenen of verkeerd getypeerde herkomst krijgt geen fallback naar een zuster. Enkelvoudige hostevents blijven compatibel.

De nieuwe tegenproeven faalden vóór de wijziging op deze exemplaargrenzen. Dit kwalificeert de drie bestaande regels, geen algemene afhankelijkheidsgraaf of native opt-in van alle domeinapps. Registratie, eventherkomst, rechten en moduleopt-in blijven bij hun huidige eigenaar.

## Vijfentwintigste bouwronde: de gekozen Privékantoorzaak vervolgen

Regie geeft nu de geselecteerde canonieke zaak-id door aan het bestaande Privékantoor. Het zaakscherm herleest de eigen zaken en opent uitsluitend die bron. Een ontbrekende zaak wordt niet vervangen door een andere zaak of een leeg nieuw verzoek. De algemene Zaken-ingang blijft bestaan. Dezelfde bestaande besluitknoppen en Concierge-voorstelbediening blijven eigenaar; er komt geen tweede beslissingengine. Een besluit vereist `ok: true` met dezelfde zaak-id en herleest daarna de bron. Gelijktijdig klikken wordt geblokkeerd. Late antwoorden na paneel- of sessiewisseling worden niet gepubliceerd.

Het Privékantoor laadt nu ook de bestaande Adaptieve Edge-brug en objectpoort. Alleen de gekozen bronverwijzing, titel en activiteit gaan naar Edge/Rahul. Vrije toelichting, deelnemers en interne voorstellen worden niet als context gekopieerd. Tabwisseling en nieuwe bronlezing wissen de oude zaakcontext. De browserproef controleert dezelfde zaak-id in de bron en de werkelijke Rahul-projectie van de bovenliggende schil.

De bestaande Concierge-lus behoudt onbewaarde toelichting bij verversen en vertraagd versturen. Alleen onveranderde, bevestigd ontvangen tekst wordt gewist. Een mislukte of verkeerd gerichte herlezing behoudt invoer en blokkeert de verouderde bediening tot een geldige bronlezing. Onbevestigde mutaties tonen geen ontvangst. Een zaaklezing kan een inmiddels geopend ander tabblad niet vervangen. De serverroutes, bronwriters, mandaten, voorsteltermijnen en bewaartermijnen zijn ongewijzigd. Geen automatische herhaling, nieuwe idempotentiebelofte of crashkwalificatie.

De eerste browseropstelling strandde op de verplichte Lifestyle-identiteitscontrole. De proef begrenst die afzonderlijk met een testantwoord; zaaktoegang, ledenbesluit en toelichting gebruiken de echte HTTP-server. Een aanvullende tegenproef vond de ontbrekende Edge-brug in het bestaande Privékantoor; die is aangesloten. De bestaande Concierge-browserketen blijft afzonderlijk de route lid → kantoor → voorstel → lid → uitvoering toetsen. De nieuwe gespreksweergave is visueel gecontroleerd.

CURE: schuldreductie sluit verloren bronidentiteit en invoerverlies bij het vervolgen van de zaak; consolidatie gebruikt dezelfde broker, runtime, bronapp, ledenroutes en Edge-brug. Retirement vervangt appnaamplannen en ongerichte zaaknavigatie. De zaakbediening is uit de grote inlinepagina gehaald en de bestaande Concierge-bundel is bij weergave/bediening gesplitst; browserpad en bestaande ingang blijven behouden. De preflight houdt contextonbekenden. Alle overige fases van het volledige plan blijven open; deze ronde kwalificeert niet alle 313 historische ingangen, organisatieoverdracht of productie. Geen merge of uitrol.

Gezamenlijk gedragsbewijs: **32 gerichte toetsen geslaagd, 0 mislukt en 0 overgeslagen**. Daaronder de nieuwe werkstuk- en Privékantoorketens, bestaande Servicegesprekken, native exemplaren, runtime en de bestaande Concierge-keten van lid en kantoor. **27 taalbewijstoetsen** slagen. Build en gepinde appbeeldherkomst zijn vernieuwd; het gebruikersbeeld en het nieuwe zaakdetail zijn visueel gecontroleerd. De eerste build weigerde terecht achterlopende beeldherkomst; na opnieuw vastleggen slaagde de build.

## Zesentwintigste bouwronde: gesprekken als afzonderlijke werkstukken

Basis `6282b8eb55` na de geslaagde broncontrole, deltapoort en DS-controle van rondes 24–25. De communicatiewidget hervat nu de getoonde eigen kerngesprekken via het bestaande `?gesprek=`-adres. De algemene inbox blijft bereikbaar; officiële post en Rahul-bronkanalen houden hun bestaande eigenaar en krijgen geen verzonnen chatidentiteit. De framehost opent verschillende gesprek-id's als afzonderlijke werkstukken. De bronapp blijft eigenaar van lezen, conceptbewaring, deelnemers, verzenden en idempotentiesleutels. Er is geen nieuwe berichtenvoorraad of verzendroute.

De actieve, opnieuw gelezen gesprek-id gaat via de bestaande objectpoort, Adaptieve Edge-brug en Blikveld-projectie naar Rahul. Berichtinhoud, deelnemers en concepttekst worden niet aan die projectie toegevoegd. Teruggaan, opnieuw openen, een ongeldig leesantwoord of sessiewisseling wist de verwijzing; de URL volgt het werkelijk geopende kerngesprek. Ontoegankelijke browseropslag verleent geen geldige sessie. De bestaande API-helper controleert de oorspronkelijke sessie vóór en na het antwoord. Verzenden vereist een expliciete bevestiging met dezelfde gesprek-id; ontbrekende of verkeerd gerichte bevestiging wist de invoer niet.

De browserproef gebruikt drie echte accounts, expliciet bevestigde verbindingen en twee echte gesprekken. Twee widgets bewaren hun eigen vervolgtekst; expliciet verzenden komt eenmaal bij de juiste deelnemer terecht en raakt het andere gesprek niet. De proef controleert de daadwerkelijke Rahul-projectie, ontbrekende inbox-toegang, ongeldige leesantwoorden en ongeldige verzendbevestigingen. De bestaande communicatieproeven bewaken deelnemersrechten, contacttoestemming, één gesprek per paar en AI die alleen opstelt. De nieuwe bronweergave is visueel gecontroleerd.

Tijdens de opstelling ontbraken aanvankelijk de cataloguszoekstap en een browserglobal in de geïsoleerde bestaande threadproef; ook werd berichttekst aanvankelijk als losse exacte tekstnode gezocht. Deze opstellingsfouten zijn hersteld zonder productnormen te verlagen. De echte browserketen vond daarnaast dat Communicatie de bestaande Blikveld-leeslaag niet laadde. Die aansluiting is toegevoegd; er is geen terugval naar achtergrondcontext ingebouwd.

CURE: schuldreductie vervangt opnieuw zoeken in de inbox en sluit de ontbrekende werkstukprojectie; consolidatie hergebruikt de eigen inbox, gesprek-route, composer, idempotentie, framehost en Edge-leeslaag. Retirement vervangt de algemene contextpublicatie voor een geopend kerngesprek door de bronverwijzing; algemene navigatie en externe bronkanalen blijven bestaan. Dit kwalificeert twee bestaande gesprekken in frames, geen algemene native multi-instancevrijgave of volledige communicatie-, media-, offline-, crash- of apparaatkwalificatie. Het volledige plan en alle overige families blijven open.

Gezamenlijke eindcontrole van rondes 24–26: **55 gerichte toetsen geslaagd, 0 mislukt en 0 overgeslagen**, inclusief de tegenproeven voor ontbrekende en verkeerd gerichte bevestigingen. **27 taalbewijstoetsen** slagen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Deze controles kwalificeren hun genoemde bereik; volledige app-, apparaat- en releasekwalificatie blijft open.

De Experience-bronhash is opnieuw vastgelegd voor deze productcode. **17 Experience-registertoetsen** slagen; de registerupdate wijzigt uitsluitend de bronhash en kent geen nieuwe appkwalificatie toe.

## Zevenentwintigste bouwronde: het gesprek en de overzichten blijven gelijklopen

Basis `aaa15d691eb077cd0cd102fcb2640f5d96f96b22`. Bevestigde communicatiehandelingen (beginnen, verzenden, wijzigen, intrekken, reageren, lezen en vlaggen) maken nu de bestaande communicatieprojectie ongeldig via de widgetbrug. De bronapp blijft eigenaar; het signaal bevat uitsluitend `comm`, geen gesprekstekst, deelnemers of concept. Lezingen, typen, conceptbewaring, een por en AI-opstellen maken geen bevestigde widgetuitkomst. HTTP-fouten, ontbrekende bevestiging en actorwisseling geven geen wijzigingssignaal.

De bestaande personen-/gesprekskolom gooit signalen tijdens een lopende inboxlezing niet meer weg. Meerdere signalen worden samengevoegd tot één vervolglezing; de achterhaalde uitkomst wordt niet getoond. Sluiten beëindigt vervolgwerk. De ledenprojectie controleert haar oorspronkelijke sessie vóór aanvragen en vóór het publiceren van een antwoord. Een ongeldige inbox wordt niet als leeg voorgesteld. Foundation houdt zijn eigen profielbron en volgt geen ledengespreksignalen.

De negatieve proeven faalden vóór de wijziging op het ontbrekende signaal, verloren invalidatie en late publicatie na actorwisseling. De browserketen controleert dat een werkelijk verzonden bericht binnen vijf seconden in zowel de compacte widget als de gesprekskolom terugkomt, terwijl het tweede gesprek zijn eigen invoer houdt. Geen nieuwe opslag, transportlaag of verzendrechten; dit is geen externe realtimeverbinding of garantie van crashbestendige opslag.

CURE: schuldreductie sluit verouderde overzichten na bevestigde handelingen en verloren invalidaties; consolidatie hergebruikt de bestaande bronroutes, widgetbrug en projecties. Retirement vervangt de weggooiguard door een samengevoegde vervolglezing. De architectuurpreflight houdt contextonbekenden. Het volledige plan en de overige appfamilies blijven open.

Eindcontrole op de herbouwde bron: **28 gerichte toetsen geslaagd, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De gepinde appbeeldherkomst is vernieuwd en het gebruikersbeeld is visueel gecontroleerd. De browserproef bewaakt de vijfsecondenverversing van beide overzichten; geen algemene prestatie- of releasekwalificatie.

De Experience-bronhash is bijgewerkt zonder kwalificaties toe te kennen. **17 Experience-registertoetsen** slagen.

## Achtentwintigste bouwronde: Regie behoudt de gekozen bron bij uitval

Basis `f5c4aa159f18e252ff51675d1d5d854c93719b96`. Regie accepteert een Service-detail uitsluitend als de projectie bij de gevraagde bron-id, het Service-domein en de juiste zaaksoort hoort. De Privékantoorlezer accepteert alleen projecties uit het eigen domein. Een expliciete bronfout met lege lijsten wordt niet als een bevestigd rustig overzicht getoond.

Als een gekozen zaak uit het overzicht verdwijnt, wordt niet automatisch een andere zaak geselecteerd. Regie toont dit expliciet, biedt herlezen en laat de gebruiker zelf een andere zaak kiezen. De Edge-adapter ontvangt dan geen vervangend actiedoel. De openactie weigert een andere dan de actuele selectie. Bij herstel verschijnt de oorspronkelijke selectie weer. De oorspronkelijke automatische eerste selectie blijft behouden wanneer nog niets gekozen is. Broneigenaars, opslag en bevoegdheden blijven gelijk.

Tegenproeven faalden vóór de wijziging op verkeerde bron-id/domein, foutantwoorden met lege lijsten en stil vervangen van de selectie. De echte browserketen toetst verdwijnen, ontbreken van actieknoppen en herstel; de overige Service- en Privékantoorketens blijven behouden. De eerste browserrun gebruikte ten onrechte de knopnaam Verversen waar de bestaande onvolledige bronstatus Opnieuw proberen toont; de proef gebruikt nu dezelfde bestaande verversactie. **15 gerichte toetsen slagen, geen mislukt of overgeslagen.**

CURE: schuldreductie sluit verkeerd gekoppelde bronantwoorden en onbedoeld wisselende actiedoelen; consolidatie gebruikt dezelfde Regie-lezer, weergave en Edge-adapter. Retirement verwijdert de terugval op een andere zaak na een bestaande selectie. De voorcontrole houdt contextonbekenden. Volledige appdekking, organisatieketens, domeinoverschrijdende uitvoering en releasekwalificatie blijven open.

De 15 gerichte toetsen slagen ook op de herbouwde bron, naast **27 taalbewijstoetsen**. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De ontbrekende-selectiemelding en het gebruikersbeeld zijn visueel gecontroleerd; dit is geen volledige visuele of releasekwalificatie.

De Experience-bronhash is opnieuw vastgelegd; **17 Experience-registertoetsen** slagen. Geen kwalificatie of gereedheidsstatus is verhoogd.

## Negenentwintigste bouwronde: de eigen training gericht hervatten

Basis `e5c780416aad273cba9beea4a4fa2daa15cd731b`. De persoonlijke trainingswidget opent nu de gekozen training uit het eigen beweegschema. Twee verschillende trainingen krijgen afzonderlijke bestaande frames. Het gerichte scherm toont alleen de gekozen bron en biedt het hele schema en opnieuw laden. Het bestaande schema, de bestaande aftekenroute en de bestaande beweegmeting blijven eigenaar; geen tweede logboek of trainingsadvies. Dit betreft persoonlijk bewegen, niet personeelsopleiding.

Aftekenen vereist een expliciet geslaagd antwoord waarin die training daadwerkelijk afgetekend staat. Verwijderen vereist dat dezelfde bron niet meer in het schema staat. Een lopende aftekening weigert een tweede aanvraag. Een onbevestigde uitkomst blokkeert vervolgmutaties totdat de bron opnieuw is gelezen; er is geen automatische herhaling of nieuwe serveridempotentie. Actorwisseling vóór of na het antwoord wist de broncontext en verhindert succespublicatie. Een ontbrekende of ongeldige selectie opent geen andere training. Een mislukte bronlezing wist de getoonde schemalijsten. Het algemene schema houdt zijn bestaande hoofdhandelingen.

Alleen een bevestigde schemamutatie stuurt het bestaande widgetsignaal met bron-id `training`. De compacte widget herleest dezelfde bron en toont de aftekening. Edge/Rahul ontvangt via de bestaande objectpoort en brug uitsluitend een generieke trainingstitel en de gekozen bronverwijzing; vrije instructies, coachgegevens en metingen worden niet gekopieerd. Dit voegt geen serverlookup van trainingsinhoud voor Rahul toe. De gerichte weergave toont geen logregels die niet aan een schema-id te koppelen zijn.

De browserketen gebruikt twee echte trainingen, bestaande routes, afzonderlijke frames, daadwerkelijke Rahul-contextprojectie, een aftekening en readback van de bestaande beweegmeting. Binnen vijf seconden verschijnt de bevestiging in de compacte widget; de tweede training blijft onafgetekend. Een verdwenen bron geeft geen bediening. Aanvullende tegenproeven bewaken verkeerde bevestiging, dubbele aanvraag, herstel na onzekerheid en accountwisseling. De oorspronkelijke browserproef faalde vóór de implementatie op de ontbrekende hervatknop.

**48 gerichte toetsen geslaagd, geen mislukt of overgeslagen**, inclusief bestaande schema-, widgetfamilie-, ververs- en desktopproeven. **27 taalbewijstoetsen** slagen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Gepinde appbeeldherkomst en inventarissen zijn vernieuwd; trainingsweergave en gebruikersbeeld zijn visueel gecontroleerd. Een aanvullende DOM-inspectie bevestigt dat de gerichte navigatie de verborgen invoeronderdelen niet aanbiedt. De losse inspectie had een fout in de opruimaanroep; de reguliere browserproeven sluiten via de bestaande helper af.

CURE: schuldreductie sluit verloren selectie en onbevestigde widgetuitkomsten; consolidatie hergebruikt de eigen schemawriter, meting, framehost en Edge-brug. Retirement vervangt opnieuw zoeken door een gerichte broningang. Volledige appdekking, organisatieketens, native opt-in, apparaatwisseling, crashbestendigheid en releasekwalificatie blijven open. Geen merge of uitrol.

De Experience-bronhash is opnieuw vastgelegd voor deze productcode; **17 Experience-registertoetsen** slagen. Alleen de bronhash verandert; kwalificaties en gereedheidsstatus blijven gelijk.

## Dertigste bouwronde: Aandacht hervat het eigen relatiedossier

Basis `7431611918546f8620b25e6f14cffca4c6530dc1`. De widget Attenties (het scherm Aandacht) opent nu de gekozen eigen relatie via `?relatie=`. Twee verschillende relaties krijgen afzonderlijke bestaande frames. De huidige relatie-, notitie- en giftbediening blijft bij dezelfde ledenroutes en hetzelfde persoonlijke dossier. De algemene ingang blijft bestaan. Een ontbrekende of ongeldige selectie opent geen andere relatie. Teruggaan verandert de gekozen bron en de URL; een laat leesantwoord kan een nieuwere keuze niet vervangen.

Persoonlijke relaties zijn nadrukkelijk geen sociale personenobjecten: LIFE.md houdt echte namen en eigen aantekeningen gescheiden van codenamen en gedeelde relaties. Edge/Rahul krijgt via de bestaande objectpoort en brug uitsluitend een generieke titel en een `attentie`-bronverwijzing. Namen, band, notities en giftgegevens worden niet gekopieerd. Er is geen nieuwe koppeling naar een persoon, gedeelde ruimte of serverlookup van relatie-inhoud. De bestaande export leest in een gerichte weergave uitsluitend de gekozen eigen relatie en weigert een gewijzigde sessie.

Bewaren vereist een expliciete bronbevestiging. Alleen bevestigde dossiermutaties sturen het bestaande widgetsignaal; AI-antwoorden en lezen doen dat niet. Gelijktijdig schrijven wordt geweigerd. Een onbevestigde uitkomst houdt vervolgmutaties tegen tot een geldige herlezing. De oorspronkelijke sessie wordt vóór en na het antwoord gecontroleerd. Accountwisseling wist de oude dossierbediening. Een oudere leesfout kan de inmiddels gekozen bron niet uitschakelen; een gerichte tegenproef faalde hier vóór de correctie.

Bij hertekenen worden gewijzigde invoervelden van dezelfde open relatie behouden. Voor ingestuurde velden volgt alleen ongewijzigde invoer de bevestigde bron; vervolgtekst en een afzonderlijk giftconcept blijven staan. Late schrijf- en AI-antwoorden vervangen geen inmiddels ander scherm. Bevestigde relatie- en giftmutaties blijven bij de bestaande bronwriter; er is geen nieuwe opslag, automatische herhaling, betaalhandeling of serveridempotentiebelofte. De oorspronkelijke duurzaamheidsgrenzen zijn niet opnieuw gekwalificeerd.

De browserketen gebruikt twee echte relaties achter de bestaande Lifestyle-toegang, twee frames, vertraagd bewaren, daadwerkelijke Edge/Rahul-context, readback van de bron, giftregistratie en widgetverversing binnen vijf seconden. Zij toetst ook een negatieve bevestiging, behoud na herlezen, verdwenen relatie en het verwijderen van oude bediening bij accountwisseling. De bestaande bronproeven bewaken de dossiergrens tussen twee leden. De algemene dagnavigatie overdekte aanvankelijk de kleine gerichte weergave; die algemene balk wordt daar nu weggelaten, met behoud van de terugknop. De gerichte weergave is visueel gecontroleerd.

De gedeelde opener gebruikt nu een compacte tabel van de bestaande id- en routevormen, plus de relatie-ingang. De bestaande hervatproeven voor Notities, Bestanden, Agenda, Communicatie, Reisboek en Training slagen. Geen tweede router of registry. CURE: schuldreductie sluit verloren selectie, verloren vervolgwerk en onbevestigde widgetuitkomsten; consolidatie hergebruikt de bronroutes, bronweergave, framehost en Edge-brug; retirement vervangt opnieuw zoeken, ongebonden hertekenen en de groeiende routevoorwaardeketen. De architectuurvoorcontrole houdt contextonbekenden.

**50 verschillende gerichte toetsen zijn geslaagd, geen overgeslagen.** De brede run gaf eerst 49 geslaagd en één browserfout: het nieuwe giftscenario probeerde een verborgen veld te vullen zonder het bestaande onderdeelmenu te openen. Na correctie van de proef naar de zichtbare menuvolgorde slaagt ook dat scenario; productnormen en tijdslimieten zijn gelijk gebleven. De eerdere nulmeting had eerst een verkeerde cataloguszoeknaam (Aandacht in plaats van Attenties); na herstel faalde zij op de werkelijk ontbrekende hervatknop. De sessieproef accepteert dat de host het hele oude frame opruimt, in plaats van een melding in een verdwenen frame te eisen.

**27 taalbewijstoetsen** slagen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Appbeeldherkomst en afgeleide inventarissen zijn vernieuwd. Alle overige fases van het volledige plan blijven open, waaronder volledige appdekking, organisatieketens, native opt-in, menselijke gebruiksmeting, apparaten, crash-/PostgreSQL-ketens en releasekwalificatie. Geen merge of uitrol.

De Experience-bronhash is opnieuw vastgelegd voor deze productcode. **17 Experience-registertoetsen** slagen. De registerwijziging raakt uitsluitend de bronhash; kwalificaties en gereedheidsstatus blijven gelijk.

## Eenendertigste bouwronde: bronfouten zijn geen bevestigde widgetinhoud

Basis `243e10d258897cd7332b812300be30259721a5c1`. De gedeelde widgetlezer weigert nu expliciete bronfouten, numerieke foutstatussen en ongeldige antwoordvormen vóór het toevoegen van een leestijdstip of cache-item. Dit geldt voor leden- en gezinsbronnen. Een HTTP-200-antwoord met bijvoorbeeld `ok: false` en lege lijsten wordt niet meer als bevestigd leeg overzicht behandeld. Toegangsstatus 401/403 in het bronantwoord behoudt de bestaande toegangsweergave. Bestaande geldige bronobjecten zonder `ok` blijven leesbaar; de afzonderlijke projecties houden hun eigen inhoudscontrole.

De directe taakactie vereist expliciet succes én precies de volgende veilige numerieke bronrevisie, zoals de bestaande vinkwriter die teruggeeft. Ontbrekende, oude, overgeslagen of tekstuele revisies bevestigen het vinkje niet. Bronrevisie, opslag, eigenaarscontrole en de bestaande fout-/herleesbediening blijven bij dezelfde keten. Dit controleert het antwoordcontract; de writer geeft geen id of taakpositie terug en er is geen nieuwe serveridempotentie of duurzaamheidskwalificatie toegevoegd.

Drie nieuwe negatieve unittests faalden vóór de correctie. De browserketen controleert dat een expliciete bronfout bij HTTP 200 geen lege succesvolle widget of leestijdstip oplevert. Onbevestigde taakantwoorden laten het vinkje uit; de echte bron blijft ongewijzigd. Na herlezen slaagt een echte vinkactie met readback. Ook de bestaande proef tegen een verouderde takenlijst slaagt.

CURE: schuldreductie sluit foutantwoorden die als inhoud of taakbevestiging werden geaccepteerd. Consolidatie gebruikt dezelfde gedeelde lezer en dezelfde bronwriter. Retirement vervangt onvoorwaardelijke antwoordacceptatie door controle op bronstatus en volgende revisie. De architectuurvoorcontrole houdt contextonbekenden. Volledige appdekking, domeinoverschrijdende uitvoering en releasekwalificatie blijven open; geen merge of uitrol.

Op de herbouwde bron slagen **31 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De gepinde appbeeldherkomst is vernieuwd; de beeldbytes zijn ongewijzigd. Deze ronde kwalificeert geen nieuwe appfamilie en geen volledige release.

De Experience-bronhash is bijgewerkt voor deze productcode. **17 Experience-registertoetsen** slagen. Alleen de bronhash verandert; kwalificaties en gereedheidsstatus blijven gelijk.

De volledige lokale voorbereiding vond daarna één achterlopende handelingindex: de knop Alle relaties ontbrak en een oude Privékantoorknop stond nog geregistreerd. De generator heeft uitsluitend deze twee records hersteld; **5 sprongindextoetsen** slagen en de herbouw verandert geen overige bronbestanden. De eerste registerrun gaf 841 geslaagd en één mislukt over 842 toetsen; deze fout wordt niet als groen bewijs geboekt.

## Tweeëndertigste bouwronde: taakherstel zonder opnieuw schrijven

Basis `ff511f9c99f31d048a0cfb2ccbbaf528af6067dd`. De gedeelde widgetruntime laat één taakmutatie tegelijk toe. Tijdens de aanvraag worden geen nieuwe taakverzoeken of Notities-lezingen gestart. Na succes of een onbevestigde uitkomst moet eerst een geldig bronantwoord opnieuw worden gelezen. Dit geldt binnen dezelfde runtime; andere apparaten en de bronapp behouden hun bestaande revisiecontrole. Geen nieuwe serveridempotentie, automatische herhaling of opslag.

Begin en einde van een taakmutatie trekken oudere Notities-cache en lopende lezingen in. Een eerder gestart bronantwoord, inclusief een nog te leveren cacheantwoord, kan daarna niet meer als actuele stand terugkomen of herstel vrijgeven. Alleen een geldige, later gestarte lezing met de bestaande lijsten maakt vervolgbediening weer mogelijk. Een foutantwoord houdt de herstelgrens vast.

De zichtbare taakbediening wordt tijdens wachten uitgeschakeld en wordt niet onvoorwaardelijk heractiveerd na een fout. De bestaande herleesknop vraagt uitsluitend de bron op. Een laat foutantwoord voegt geen melding toe aan een inmiddels vervangen weergave. Een bevestigde actie gebruikt het bestaande ververssignaal; de nieuwe bronweergave levert weer actuele bediening.

Twee negatieve moduleproeven faalden vóór de wijziging op een tweede schrijfverzoek en een oude lezing na mutatie. Een aanvullende cacheproef faalde vóór de correctie van de aflevergrens. De eerste nulmeting is gestopt omdat de nieuwe proef zelf op het onbevestigde tweede verzoek bleef wachten; daarna is eerst het aantal uitgaande verzoeken getoetst, zodat het defect direct faalt. De browserketen laat de echte server aftekenen en verliest daarna het antwoord. De widget toont geen bevestigd vinkje en houdt bediening uitgeschakeld; herlezen vindt de bewaarde stand terug. Er vertrekt precies één schrijfverzoek.

CURE: schuldreductie sluit vervolgverzoeken tijdens onzekerheid en oude bronpublicatie na schrijven. Consolidatie gebruikt dezelfde widgetmodule, bronwriter, revisies en herleesbediening. Retirement vervangt onvoorwaardelijk heractiveren door brongebonden herstel. De architectuurvoorcontrole houdt contextonbekenden. Volledige appdekking, domeinoverschrijdende uitvoering, daadwerkelijke apparaatwisseling en releasekwalificatie blijven open.

Op de herbouwde bron slagen **35 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De gepinde appbeeldherkomst en afgeleide inventarissen zijn vernieuwd; beeldbytes en handelingindex blijven gelijk. Geen volledige app- of releasekwalificatie.

De Experience-bronhash is bijgewerkt voor deze productcode. **17 Experience-registertoetsen** slagen. Alleen de bronhash verandert; kwalificaties en gereedheidsstatus blijven gelijk.

## Drieëndertigste bouwronde: Table hervat de eigen gelegenheid

Basis `7ef07e0be625e3f80791ae3f0d9dc472fe30cf4a`. De Table-widget opent de gekozen gelegenheid via `?gelegenheid=` in een afzonderlijk bestaand frame. Twee diners behouden hun eigen gasten- en menu-invoer. De compacte kaart toont het gastenaantal en verwijst voor het algemene overzicht naar Table zelf. De bestaande ledenroutes en persoonlijke Table-collectie blijven eigenaar; geen tweede gastenregister, reservering, betaling of leveranciersclaim.

Bewaren vereist een expliciet geslaagd bronantwoord. Tijdens schrijven zijn mutatieknoppen uitgeschakeld; een tweede aanvraag en herlezing tijdens de lopende opslag worden geweigerd. Onzekerheid blijft geblokkeerd totdat een geldige latere lezing binnen dezelfde oorspronkelijke sessie slaagt. Een oudere lezing kan herstel niet vrijgeven. Alleen bevestigde mutaties sturen het bestaande widgetsignaal. De bronwriter krijgt hiermee geen nieuwe revisies, serveridempotentie of duurzaamheidskwalificatie.

Een herlezing behoudt vervolgtekst en het andere, nog onbewaarde formulier. Alleen ongewijzigd ingestuurde velden worden na bevestiging gewist. Late lees-, schrijf- en AI-antwoorden vervangen geen inmiddels ander scherm. Accountwisseling wist de oude bediening en context. Een verdwenen of ongeldige selectie opent geen andere gelegenheid en biedt opnieuw lezen en het algemene overzicht. De bestaande export geeft uitsluitend de gekozen gastenlijst; ontbrekende bron of gewijzigde sessie geeft geen vervangende export van alle gelegenheden.

Edge/Rahul krijgt via de bestaande objectpoort en brug uitsluitend een generieke Table-titel en de eigen gelegenheidverwijzing. Namen, locatie, gasten, dieetgegevens, menu en notities worden niet naar die context gekopieerd. Er is geen nieuwe serverlookup van Table-inhoud voor Rahul en geen uitvoeringsbevoegdheid toegevoegd.

De browserketen gebruikt twee echte gelegenheden, bestaande Lifestyle-toegang, twee frames, vertraagde gastopslag, vervolgtekst, een afzonderlijk menuconcept, echte Edge/Rahul-projectie en bronreadback. Het bevestigde gastenaantal verschijnt binnen vijf seconden in de compacte widget. Ook negatieve bevestiging, herlezen met behoud van invoer, een verdwenen bron, accountwisseling en aanmaken via het algemene Table-scherm zijn getoetst. De oorspronkelijke browserproef faalde vóór de implementatie op de ontbrekende hervatknop.

De oude inline-controller is vervangen door de Table-controller en een brongebonden werkstukhelper. Statische schermsjablonen blijven in de HTML en worden door die controller gebruikt. Daardoor blijft de bestaande handelingindex gelijk en blijven de oude opmaakfragmenten bij hun oorspronkelijke scherm; er is geen nieuwe stijllaag of uitzondering toegevoegd. De eerste deltacontrole wees twee verplaatste inline stijlen in het nieuwe script af; dat is met deze sjabloonverdeling hersteld. Alle drie bronbestanden blijven onder 10.240 bytes.

Op de definitieve herbouwde bron slagen **66 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. Dit omvat bestaande Table-, eigenaars-, toegangs-, Aandacht-, Training-, widgetfamilie-, ververs- en sprongindextoetsen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De gekozen Table-weergave en het vernieuwde gebruikersbeeld zijn visueel gecontroleerd; gepinde appbeeldherkomst en inventarissen zijn vernieuwd.

CURE: schuldreductie sluit verloren gelegenheidselectie en overschreven vervolgwerk; consolidatie hergebruikt de bronroutes, framehost, ververssignalen en Edge-brug. Retirement vervangt de ongebonden inline-controller door brongebonden bediening met bestaande schermsjablonen. De architectuurvoorcontrole houdt contextonbekenden. Volledige appdekking, organisatieketens, native opt-in per app, menselijke gebruiksmeting, apparaatwisseling, offline-/crash-/PostgreSQL-ketens en releasekwalificatie blijven open. Geen merge of uitrol.

De Experience-bronhash is opnieuw vastgelegd voor deze productcode. **19 Experience-register- en matrixdekkingstoetsen** slagen. Alleen de bronhash verandert; kwalificaties en gereedheidsstatus blijven gelijk.

## Vierendertigste bouwronde: Food Court opent het gekozen restaurant

Basis `68fbe47c5369ecbad87f44cfc6b659256cd42d97`. De compacte Food Court-widget biedt per getoond restaurant een knop naar de bestaande `?zaak=`-ingang. De actuele restaurantbron bepaalt welk reserveerblad opent. Een eerder expliciet bewaarde zoekterm of keukenfilter kan die keuze niet meer stil blokkeren; de filters blijven wel bewaard voor het overzicht. Openen verstuurt geen reserveringsaanvraag en belooft geen beschikbare tafel.

Een verdwenen restaurant krijgt een afzonderlijke melding en opent geen ander restaurant. Een onvolledig of expliciet afgewezen bronantwoord geldt niet als een bevestigde lege lijst; opnieuw laden behoudt de oorspronkelijke keuze. Campagnelinks gebruiken dezelfde selectie en houden hun bestaande zaakgebonden campagnecode. Na sluiten gaat toetsenbordfocus terug naar de restaurantkaart of, wanneer die buiten het filter valt, naar het zoekveld nadat de gedeelde modale laag de achtergrond vrijgeeft.

De nieuwe browserproef faalde vóór de wijziging op de ontbrekende widgetknop. De eerste aanvullende focusproef vond dat onmiddellijk focussen nog door de bestaande modale achtergrondblokkade werd tegengehouden; focus volgt nu de eerstvolgende weergavecyclus. Een gelijktijdige bredere run gaf ook een Table-timeout; de afzonderlijke herhaling en de definitieve seriële run slagen. Deze mislukte tussenruns tellen niet als groen bewijs. De eerste broncontrole vond het nog niet vernieuwde taalbewijs; dat is daarna gegenereerd en de broncontrole is opnieuw geslaagd.

Op de definitieve herbouwde bron slagen **33 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. Dit omvat de nieuwe widget-browserketen, bewaarde filters, ontbrekende bron, foutantwoord met herladen, focusherstel en nul schrijfverzoeken bij openen. Bestaande Food Court-, campagne-, aanvraag-/herstel-/Agenda-, Table-, catalogus- en desktopontwerptoetsen slagen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De geopende Food Court is visueel gecontroleerd; gepinde appbeeldherkomst en inventarissen zijn vernieuwd, beeldbytes en handelingindex blijven gelijk.

CURE: schuldreductie sluit verloren restaurantkeuze, verwarring tussen ontbrekende en onbereikbare bron en verloren sluitfocus. Consolidatie gebruikt dezelfde zaak-URL, bronlijst en reserveringscontroller. Retirement vervangt de filterafhankelijke DOM-selectie door selectie in de actuele bronlijst. De architectuurvoorcontrole houdt contextonbekenden. Deze ronde kwalificeert geen Food Court-objectcontext voor Rahul, native exemplaren per restaurant of nieuwe account-/opslag-/uitvoeringsgrenzen. Volledige appdekking, domeinoverschrijdende uitvoering, gebruiksmeting en releasekwalificatie blijven open. Geen merge of uitrol.

De Experience-bronhash is bijgewerkt voor deze productcode. **19 Experience-register- en matrixdekkingstoetsen** slagen. Alleen de bronhash verandert; kwalificaties en gereedheidsstatus blijven gelijk.

De volledige lokale PR-voorbereiding kon voor deze ronde niet starten: de gedeelde voorbereidingsvergrendeling is in gebruik door checkout `github-nieuwe-rtg-website-2/repo` (proces 18472, begonnen 29 december 2026 om 22:50:50 UTC). Het slot is intact gelaten. Het nieuwe impactplan telt **535 unit- en 45 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. Het aanwezige `VOORBEREID`-rapport hoort bij de vorige kandidaat `68fbe47c5369ecbad87f44cfc6b659256cd42d97` en is geen bewijs voor deze ronde.

## Vijfendertigste bouwronde: afbouwinventaris en behoud van Reisboek-invoer

Basis `f056848d513a7cbe0489fbe2a1132e4ee03833d9`. De afbouwroute uit paragraaf 8 van WIDGETWERKPLEKKEN.md is vastgelegd. De bestaande onderzoeksbijlage WIDGET-INVENTARIS.json krijgt een afgeleide `afbouw`-doorsnede; de historische nulmeting blijft inhoudelijk ongewijzigd. `node scripts/widget-afbouw.js --write` vergelijkt de bestaande catalogus, schermeigenaars, Experience-registers en letterlijke compacte bronkaarten. `--check` en de gerichte toets weigeren een achterlopende afleiding. Bij regenereren komt deze afleiding ná het Experience-register. Dit is een onderzoeksrapport, geen nieuw appregister of runtimebron.

De vergelijking behoudt alle **313 oorspronkelijke en 313 actuele ingangen**, zonder toevoeging, verwijdering of gewijzigde catalogusvelden. De verdeling blijft LivingOS 105, WorkOS 77, TravelOS 30 en FoundationOS 101. Er zijn **18 compacte bronkoppelingen**. **297 ingangen** hebben een rechtstreeks gekoppeld gedeclareerd schermdoel; **16 deelapps** met een anker of query hebben nog een eigen taakafbakening nodig. De eigenaar en het bewijs van hun hoofdscherm worden alleen als verwijzing getoond, niet als bewijs voor hun eigen hoofdtaak. Verwijderde, verplaatste, dubbele en verweesde ingangen blijven zichtbaar of worden expliciet geweigerd.

Per ingang staan schermhouder, hoofdtaak of vereiste taakafbakening, compacte bron waar aanwezig, bestaande gedeclareerde browseropdrachten, bewijsverwijzingen en de volgende auditactie. Bronhouderschap achter de API, bewaarbeleid, afhankelijkheden en instantie-/widgetkwalificatie blijven expliciet `NOT_AUDITED` waar deze generator ze niet heeft onderzocht. Dat betekent niet dat de app niet werkt; bestaande gerichte bouwbewijzen blijven in dit verslag staan. De structurele vergelijking is afgerond, maar stap A als volledige inhoudelijke bronaudit is nog niet gesloten. De 16 deelapps en de overige bronaudits blijven afbouwwerk.

De eerste inhoudelijke vervolgstap sluit een gereproduceerd invoergat in het bestaande Reisboek. Na toevoegen van een route, verblijf, document of programmapunt behoudt hetzelfde beheerblad de overige formulieren en de inmiddels gewijzigde vervolgtekst. Alleen ongewijzigde ingestuurde velden worden na expliciete itembevestiging gewist. De bestaande herlezing geeft de openbeurt en oorspronkelijke formulierwaarden door; herstel leest de actuele invoer vlak vóór hertekenen. Een laat antwoord na wisselen of sluiten van het werkstuk hertekent de nieuwe openbeurt niet. Geen nieuwe conceptopslag of tweede bronwriter.

De browserproef faalde vóór de correctie doordat de volgende programmatekst leeg werd. Daarna zijn echte itemopslag, vervolgtekst, ander formulier, negatieve bevestiging, selectie van een andere reis en bronreadback getoetst. Deze ronde kwalificeert uitsluitend dit pad voor toevoegen van reisitems. Reis aanmaken, verwijderen, itemverwijdering, algemene leesfouten, alle gelijktijdige mutaties en duurzaam herstel van concepten zijn hiermee niet opnieuw gekwalificeerd. Geen nieuwe serverrevisies, serveridempotentie of apparaatwisselingbewijs.

Op de herbouwde bron slagen **18 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. De gerichte reeks omvat de inventaris, catalogus, nieuwe invoerproef en bestaande reisconcept-, aanvraag-, antwoordverlies- en bronopslagproeven. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Afgeleide inventarissen zijn vernieuwd; appbeeldbytes en handelingindex blijven gelijk. Een eerdere gecombineerde registerrun vond de verwachte achterlopende Experience-bronhash na toevoeging van de nieuwe scripts/toetsen; die tussenrun geldt niet als groen bewijs.

CURE: schuldreductie maakt scopeverlies en onterechte bewijsvererving zichtbaar en voorkomt invoerverlies na reisitemopslag. Consolidatie gebruikt bestaande inventaris, eigenaars, bewijzen, formulieren en bronwriter. Retirement vervangt handmatig actuele tellingen en onvoorwaardelijk hertekenen op dit itempad door reproduceerbare afleiding en herstel voor dezelfde openbeurt. De brongebonden voorcontroles houden contextonbekenden. Volledige appdekking, de complete reisketen en releasekwalificatie blijven open; geen merge of uitrol.

De Experience-bronhash is bijgewerkt voor deze productcode, gevolgd door de afgeleide invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en de **6 opnieuw uitgevoerde inventaristoetsen** slagen. De kwalificaties blijven gelijk; alleen de twee bronhashverwijzingen veranderen.

De volledige lokale PR-voorbereiding kon opnieuw niet starten door de gedeelde vergrendeling van een andere checkout; het slot is intact gelaten. Het impactplan telt nu **536 unit- en 46 browserbestanden**, boven de lokale grens van 80. Volledige CI en een nieuwe kandidaatgebonden voorbereiding blijven vereist. De structurele inventaris en gerichte broncorrectie zijn geen afsluiting van de inhoudelijke bronaudit of de volledige reisketen.

## Zesendertigste bouwronde: Reisboek herstellen na een leesfout

Basis `a6d1607be4a5daa7a69a57be816ffded8b2b3cbb`. Na bevestigde opslag van een reisitem kan het opnieuw lezen mislukken. Het bestaande beheerblad behoudt dan de geselecteerde reis, ingestuurde invoer en vervolgwerk. Een blijvende melding met **Opnieuw ophalen** herhaalt uitsluitend de bestaande leesroute; de betreffende toevoegknop blijft uitgeschakeld. Een herhaalde leesfout laat opnieuw herstel toe. Pas wanneer de bron dezelfde reis en het bevestigde item bevat, wordt het blad vernieuwd en worden uitsluitend ongewijzigde ingestuurde velden gewist.

De leesgrens weigert expliciete fouten, ongeldige JSON en ontbrekende reis-/onderdeellijsten voordat zij het bestaande boek vervangen. Op het bevestigde itempad worden ook een verdwenen geselecteerde reis en een ontbrekend item geweigerd. Een laat herstelantwoord voor een andere openbeurt vervangt het inmiddels gekozen werkstuk of zijn Edge-context niet. De bronwriter, autorisatie en opslag blijven ongewijzigd; dit voegt geen serveridempotentie, revisies of duurzame conceptopslag toe.

De browserproef faalde vóór de wijziging op de ontbrekende herstelknop. De definitieve proef doorloopt HTTP-uitval, een expliciet negatief antwoord, een onvolledige bron, een ontbrekende geselecteerde reis, een ontbrekend bevestigd item en ongeldige JSON. Herhaald ophalen geeft geen extra schrijfverzoek; de echte bron bevat de toegevoegde items precies eenmaal. Vervolgtekst, een ander formulier en selectie/Edge-context blijven behouden, ook bij een laat herstelantwoord na wisselen van reis.

Op de herbouwde bron slagen **28 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. De gerichte reeks omvat Reisboek-invoer en -schermen, bestaande reisconcepten en aanvragen, antwoordverlies/bronopslag, catalogus en afbouwinventaris. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen nieuwe visuele of menselijke gebruiksmeting.

CURE: schuldreductie sluit onbruikbaar herstel en invoerverlies na bevestigde itemopslag met falende herlezing. Consolidatie gebruikt dezelfde leesroute, formulieren en openbeurtcontrole. Retirement vervangt onvoorwaardelijke bronacceptatie en de voor het dialoog onbereikbare herstelactie door gevalideerde herlezing in datzelfde blad. De architectuurvoorcontrole houdt contextonbekenden. Reis aanmaken/verwijderen, itemverwijdering, alle gelijktijdige mutaties, duurzaam conceptherstel en de volledige reis-/widgetkwalificatie blijven open. Geen merge of uitrol.

De Experience-bronhash is bijgewerkt voor deze productcode, gevolgd door de afgeleide Experience-invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en **6 inventaristoetsen** slagen. Geen kwalificatie of gereedheidsstatus is verhoogd.

De volledige lokale PR-voorbereiding op `71ef51ca443a7855b37be3de0cdf153fd3f17eb7` kon niet starten: een andere checkout (`github-nieuwe-rtg-website-2/repo`, proces 45279, gestart 30 december 2026 om 04:39:43 UTC) had het gedeelde voorbereidingsslot inmiddels in gebruik. Het slot is intact gelaten. Het impactplan telt **536 unit- en 46 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. Het aanwezige `VOORBEREID`-rapport hoort nog bij `68fbe47c5369ecbad87f44cfc6b659256cd42d97` en geldt niet voor deze wijziging.

## Zevenendertigste bouwronde: dezelfde reis bij aanmaken en verwijderen

Basis `6739ff2e35ef94aca3830af29896a572eb40d8eb`. Aanmaken en verwijderen van reizen en verwijderen van onderdelen gebruiken nu dezelfde bevestigings- en herstelbediening als toevoegen. Iedere bewerking hoort bij de oorspronkelijke reis en openbeurt. Een laat antwoord na navigeren of sluiten vervangt de nieuwe selectie, invoer of Edge-context niet. Tijdens een lopende bewerking blijven de mutatieknoppen van die openbeurt uitgeschakeld; bij reisverwijdering ook de invoervelden. Navigeren en sluiten blijven mogelijk. Dit is afstemming binnen dit beheerblad, geen server- of apparaatoverschrijdende grendel.

Na expliciete bevestiging wordt de bron opnieuw gelezen. Aanmaken vereist aanwezigheid van de bevestigde reis, verwijderen vereist afwezigheid van de betreffende reis of het onderdeel. Een oude of onvolledige bron houdt de bestaande herstelbediening zichtbaar en geeft geen vervolgmutatie vrij. **Opnieuw ophalen** schrijft niets. Bij reisverwijdering staat de melding direct bij de verwijderknop. Een negatieve bevestiging wordt niet als succes getoond. Bestaande aanvragen bij het reisbureau blijven bij hun eigen bron.

Bij aanmaken opent het bevestigde draaiboek wanneer de ingestuurde velden ongewijzigd zijn. Heeft de gebruiker ondertussen een volgende reis ingevuld, dan blijft die vervolgtekst in het aanmaakformulier staan en verschijnt de bewaarde reis in de lijst. Alleen ongewijzigde ingestuurde velden worden gewist. Bij onderdeelverwijdering blijven alle formulierconcepten staan. Het bestaande beheerblad bezit nog steeds selectie en weergave; `reisboek-bewerkingen.js` bezit de bewerkingen, bevestigingscontrole en herlezing binnen dezelfde HTML-ingang. Geen nieuw appregister, opslag, rechten of backendroute.

De nieuwe browserproef faalde vóór de correctie doordat een laat aanmaakantwoord de invoer in een inmiddels gekozen reis wiste. Op de definitieve herbouwde bron slagen **29 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. De proef omvat echte bronmutaties, vervolgwerk tijdens aanmaken, negatieve verwijderbevestiging, oude bronstanden na aanmaken/verwijderen, herstel zonder extra schrijfverzoek, behoud van andere formulieren en een laat verwijderantwoord na reiswisseling. De eerdere Reisboek-invoerproef en bestaande scherm-, concept-, aanvraag-, catalogus- en inventaristoetsen blijven groen. Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De herstelmelding bij reisverwijdering is visueel gecontroleerd; dit is geen menselijke gebruiksmeting.

CURE: schuldreductie sluit verloren selectie/vervolgwerk en onbevestigde verwijderclaims op deze paden. Consolidatie brengt de verspreide browsermutaties en herstelcontrole bij één Reisboek-verantwoordelijkheid met bestaande bronroutes. Retirement vervangt de ongebonden aanmaak-/verwijderhandlers en verplaatst de eerdere itemherstelcode zonder tweede schrijver of algemene uitvoeringslaag. De statische bronproef volgt beide bestanden van dezelfde eigenaar. De architectuurvoorcontrole houdt contextonbekenden.

Nog open: verloren of onzekere schrijfbevestiging, duurzaam conceptherstel na sluiten, sessie-/rechtenwijzigingen tijdens alle nieuwe paden, gelijktijdige mutaties buiten deze openbeurt, apparaatwisseling, volledige reisketen en alle appfamilies. Deze ronde kwalificeert bevestigd schrijven met gecontroleerde herlezing; geen serveridempotentie, complete widgetkwalificatie, merge of uitrol.

De Experience-bronhash is bijgewerkt, gevolgd door de Experience-invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en **6 inventaristoetsen** slagen. Alleen de bronhashverwijzingen veranderen; kwalificaties blijven gelijk.

De volledige PR-voorbereiding kon deze keer starten op de schone kandidaat `638fbfd204df59e02c34896a1a1a23197b5f59fb`. Van de **18 uitgevoerde bronstappen slagen er 17**; `normverval` faalt door **acht bestaande, op 29 december 2026 verlopen afspraken**: zeven voor `toetsenNietGemeten` (stand 467 tegenover vereiste teruggangen 338, 303, 302, 300, 298, 300 en 313) en één voor `rollbackUitzonderingen` (stand 2, vereist 1). `NORM.json` is sinds de basis van deze ronde ongewijzigd. Geen norm of vervaldatum is verruimd. Het rapport staat `GEZAKT`; de verdere uitvoerende voorbereiding is niet gestart. Het impactplan telt **536 unit- en 47 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. Deze verslagaanvulling verandert geen productbron en maakt de afgekeurde voorbereiding niet groen.

## Achtendertigste bouwronde: verloren schrijfbevestiging terugvinden in het Reisboek

Basis `bfff60a8f3ab9c9a41f2ae5377ecd4e62ef7f2c8`. Bij een verloren of onvolledig schrijfantwoord blijven de mutatieknoppen van dezelfde openbeurt geblokkeerd. Het blad zegt expliciet dat bevestiging ontbreekt en biedt **Opnieuw ophalen**. Deze herstelactie herhaalt geen schrijfverzoek. Bekende afwijzingen blijven van een onzekere uitkomst onderscheiden; invoer en vervolgwerk blijven behouden.

Aanmaken van een reis of onderdeel draagt een met de bestaande RTGId-helper gemaakte `aanmaakVerzoek`-verwijzing. De bestaande domeinschrijver bewaart die bij het aangemaakte bronrecord, binnen dezelfde duurzame collectiecommit. De verwijzing is begrensd en optioneel voor oudere aanroepers. Een wijziging van een bestaande reis overschrijft haar oorspronkelijke verwijzing niet. Herstel zoekt precies één overeenkomst in het eigen Reisboek, bij onderdelen bovendien binnen de oorspronkelijke reis en lijst. Een ontbrekende, dubbele of elders aangetroffen verwijzing geeft de bediening niet vrij. Matching op vrije tekst of een tijdelijk onthouden transportantwoord geldt niet als bewijs.

Bij verwijderen gebruikt herstel de actuele afwezigheid van het oorspronkelijke doel; dit is bewijs van de gewenste bronstand, niet van welke aanroeper die stand heeft veroorzaakt. Als opslag pas later zichtbaar wordt, kan een volgende leesactie haar alsnog terugvinden. Er wordt niets automatisch opnieuw uitgevoerd. De verwijzing is correlatie bij de bron, geen nieuw ontvangstregister of serveridempotentiecontract; herhalen van schrijfverzoeken buiten dit blad is hiermee niet gekwalificeerd.

De nieuwe browserproef faalde vooraf op de ontbrekende herstelactie na een verloren echt schrijfantwoord. Op de definitieve herbouwde bron slagen **31 gerichte toetsen, 0 mislukt en 0 overgeslagen**, plus **27 taalbewijstoetsen**. De proef bewaart werkelijk, verliest het antwoord en herstelt aanmaken, toevoegen en verwijderen met precies één browser-schrijfverzoek per handeling. Zij beproeft ook nog niet uitgevoerde en later uitgevoerde opslag, oude bronstanden, dubbele verwijzingen, een verwijzing bij een andere reis en behoud van vervolgwerk/andere formulieren. De bestaande JSON-commitproef toont dat de verwijzing bij reis en onderdeel een harde serverstop overleeft; schrijfverlies bevestigt niets. Een kernproef bewaakt invoerbegrenzing, eigen bronbezit, behoud bij wijzigen en oudere aanroepers. Dit is geen PostgreSQL-proef met meerdere processen.

Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen nieuwe visuele of menselijke gebruiksmeting. CURE: schuldreductie vervangt vrijgegeven schrijfbediening na een onzekere uitkomst door brongebonden herstel. Consolidatie gebruikt dezelfde Reisboek-records, bronlezer, duurzame schrijver en browserherstelbediening. Retirement vervangt de onvoorwaardelijke foutafronding; vrije-tekstvergelijking, herhaald schrijven en een tweede ontvangstregister worden niet toegevoegd. De architectuurvoorcontrole houdt contextonbekenden.

Nog open: bewaren van de lopende herstelcontext na sluiten/herladen, apparaatwisseling, alle sessie-/rechtenwisselingen, serveridempotentie en gelijktijdige mutaties buiten deze openbeurt, PostgreSQL-ketens en volledige widget-/releasekwalificatie. Een bron die geen uitsluitsel geeft blijft onzeker; deze ronde belooft geen veilige automatische heruitvoering. Alle 313 oorspronkelijke ingangen blijven onderdeel van de afbouw. Geen merge of uitrol.

De Experience-bronhash is bijgewerkt, gevolgd door de Experience-invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en **6 inventaristoetsen** slagen. Alleen bronhashverwijzingen veranderen; kwalificaties blijven gelijk.

De volledige PR-voorbereiding op `90544b195ce72267fc7a849f8b2d878d303dac84` kon niet starten door het gedeelde slot van checkout `kan-je-de-repo-van-nieuwe/repo` (proces 87906, gestart 30 december 2026 om 05:13:48 UTC). Het slot is intact gelaten. Het impactplan telt **536 unit- en 48 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. De eerdere afkeur op acht verlopen normafspraken hoort bij kandidaat `638fbfd204df59e02c34896a1a1a23197b5f59fb` en is niet met deze ronde opgelost of opnieuw gekwalificeerd. Geen groen voorbereidings- of releasebewijs voor de nieuwe kandidaat.

## Negenendertigste bouwronde: Reisboek-herstel behouden bij heropenen

Basis `973e6f60e1f2110d678785e3df6ca033f65ef8a9`. Sluiten van het beheerblad of wisselen van reis wist een lopende, onzekere of nog niet teruggelezen bewerking niet meer. De bestaande bewerkingen-eigenaar bewaart haar tijdelijk per oorspronkelijke reis (en afzonderlijk voor aanmaken) in het geheugen van dezelfde geladen pagina. Terugkeren herstelt de invoer, de geblokkeerde mutatieknoppen en **Opnieuw ophalen**. Een nieuwe openbeurt krijgt een nieuw ticket, zodat een oud schrijf- of leesantwoord het nieuwe blad niet kan afronden. Herstel blijft uitsluitend lezen via de bestaande broncontrole; er wordt geen schrijfverzoek herhaald.

De invoeropname omvat ook uitgeschakelde velden. Dat voorkomt verlies bij onzekere reisverwijdering, waarbij alle invoer tijdelijk geblokkeerd is. Na bewezen herstel of een bekende afwijzing in de actieve openbeurt wordt de tijdelijke herstelcontext verwijderd. De bestaande eigenaar van selectie, formulieren, Edge-context, bronlezer en bronwriter blijft behouden. Een ontbrekende reis met nog lopend herstel wordt niet als een nieuwe reis weergegeven.

De nieuwe browserproef faalde vooraf op de verdwenen herstelknop na sluiten. Op de definitieve herbouwde bron slagen **32 gerichte toetsen, 0 mislukt en 0 overgeslagen**, en **27 taalbewijstoetsen**. De proef omvat verloren echte schrijfantwoorden, sluiten en heropenen, reiswisseling, behoud van vervolgwerk en andere formulieren, falende herlezing, sluiten terwijl het schrijfantwoord nog onderweg is, negeren van het late antwoord en herstel van verwijderen. De browser verstuurt exact één mutatie per handeling. De eerdere proef voor aanmaken wacht nu ook na terugkeren eerst op bronherstel voordat zij een volgende reis aanmaakt. De bestaande Reisboek-, concept-, aanvraag-, catalogus- en inventarisproeven blijven groen.

Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen nieuwe visuele of menselijke gebruiksmeting. CURE: schuldreductie sluit verlies van lopend herstel bij wisselen van openbeurt. Consolidatie gebruikt dezelfde bewerkingen-eigenaar en broncontrole. Retirement vervangt de wegwerpcontext per openbeurt door tijdelijk reisgebonden herstel; geen tweede bronwriter of algemene intent-opslag. De architectuurvoorcontrole houdt contextonbekenden.

De bestaande intent-opslag is onderzocht: zij bewaart uitsluitend begrensde, expliciet gekozen reis-/eetintenties en is geen formulier- of mutatieherstelarchief. Deze ronde voegt daarom geen blijvende opslag van reisinvoer toe. **Herladen van de pagina, browserherstart, apparaatwisseling en herstel na account-/rechtenwisseling blijven open.** Ook gewone, niet bij een lopende bewerking behorende formulierconcepten vallen buiten deze ronde. Een bron zonder uitsluitsel blijft onzeker. Geen nieuwe serveridempotentie, PostgreSQL-kwalificatie, volledige widgetkwalificatie, merge of uitrol. De volledige afbouwscope van 313 ingangen blijft behouden.

De Experience-bronhash is bijgewerkt, gevolgd door de Experience-invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en **6 inventaristoetsen** slagen. Alleen bronhashverwijzingen veranderen; kwalificaties blijven gelijk.

De volledige PR-voorbereiding op `0b11c59359776d727ea6c4a6a7eb861ec44953c0` kon niet starten door het gedeelde slot van checkout `kan-je-de-repo-van-nieuwe/repo` (proces 67326, gestart 30 december 2026 om 05:21:44 UTC). Het slot is intact gelaten. Het impactplan telt **536 unit- en 49 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. De eerdere afkeur op acht verlopen normafspraken hoort bij kandidaat `638fbfd204df59e02c34896a1a1a23197b5f59fb` en is hiermee niet opgelost of opnieuw gekwalificeerd. Geen groen voorbereidings- of releasebewijs voor de nieuwe kandidaat.

## Veertigste bouwronde: herladen hervat broncontrole; aansluiting op de schermen-PR

Basis `cf6a9c61e8500c53f3dffde6981b9ee328477598`. Het Reisboek bewaart vóór een schrijfverzoek een minimale herstelverwijzing in de huidige browsertab, gebonden aan de ingelogde sessie en, waar aanwezig, het bestaande werkvensterbereik. Zij bevat alleen soort bewerking, oorspronkelijke reis/lijst, verzoekverwijzing of te verwijderen onderdeel. Geen naam, bestemming, documentgegevens, formuliertekst of credential wordt daarin opgenomen. Maximaal 32 lopende verwijzingen; een volle of onleesbare opslag verdringt geen eerdere bewerkingen en geeft geen nieuw schrijfverzoek vrij.

Na herladen laadt het blad de verwijzingen en haalt het de eigen bron opnieuw op. Het eerste lopende herstel kan daarna worden geopend; ook een inmiddels ontbrekende reis houdt een herstelbediening via het overzicht. De bestaande broncontrole bepaalt de uitkomst. Herstel herhaalt geen mutatie. Na bewezen bronherstel wordt de verwijzing verwijderd. Een andere inlogsessie neemt haar niet over. De melding benoemt expliciet dat niet-opgeslagen formulierinvoer na herladen niet beschikbaar is; de tijdelijke invoerbescherming van ronde 39 blijft binnen dezelfde geladen pagina werken.

De browserbaseline faalde vooraf op ontbrekend herstel na herladen. Op de definitieve herbouwde bron slagen **37 gerichte toetsen, 0 mislukt en 0 overgeslagen**, en **27 taalbewijstoetsen**. De nieuwe browserproef bewaart werkelijk, verliest het antwoord en herlaadt bij aanmaken, toevoegen en verwijderen. Een ontbrekende bronovereenkomst blijft geblokkeerd, een ander account ontvangt geen oude herstelverwijzing, formuliertekst/credential ontbreken in de tabopslag en geweigerde opslag verstuurt geen mutatie. Vier kernproeven bewaken veldselectie, opruimen per werkstuk, sessie-/werkvensterscheiding, beschadigde opslag, ongeldige verwijzingen en de limiet zonder verdringing. Eerdere Reisboek-, concept-, aanvraag-, catalogus- en inventarisproeven blijven groen.

Build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen nieuwe visuele of menselijke gebruiksmeting. De herstelbediening gebruikt bestaande DS-componenten. CURE: schuldreductie sluit verlies van broncorrelatie bij pagina-herladen. Consolidatie houdt de bestaande bewerkingen-eigenaar, bronlezer en bronwriter leidend; de kleine domeinhelper bewaart uitsluitend verwijzingen in de browser, geen domeinwaarheid of ontvangstbewijs. Retirement vervangt uitsluitend vluchtige correlatie; de algemene intent-opslag blijft ongewijzigd. De architectuurvoorcontrole houdt contextonbekenden.

Op verzoek van de eigenaar is ook PR #821 gelezen, inclusief de relevante DS-shell, Edge-contextadapter, widgetcomponent en schermverantwoording, op commit `0a4f57c54dbbf0860997c69096d0e85093fc6716`. Het afbouwplan bevat nu A1: één centraal ontwerpcontract voor widgets, werkvensters, schermen, Edge, Rahul-bediening, meldingen en herstel. De compacte wereldwidgets hebben al een centrale DS-component; resterende werkruimtestijlen worden niet als nieuw systeem uitgebouwd. #821 is de integratiebasis voor de schermverfijning. De daar gemelde 316/330 productroutes zijn niet dezelfde noemer als de 313 widget-ingangen en zijn hier niet opnieuw gekwalificeerd. De gezamenlijke reis-hoofdtaak moet op één gecombineerde kandidaat worden getoetst met bronstatus, actuele acties/rechten, thema's, containerbreedte en focus. De PR is alleen gelezen; geen code uit #821 gekopieerd of gemerged.

Nog open: blijvende formulierconcepten, tabsluiting/browserherstart, herstart van de omvattende werkruimte, apparaatwisseling, alle rechtenwisselingen, conflicterende gelijktijdige mutaties en een handmatige afhandelroute voor blijvend onduidelijke of beschadigde herstelgegevens. Het getoetste herladen gebruikt dezelfde tab en inlogsessie; browseropslag is geen duurzame serverontvangst. De volledige gezamenlijke DS-/widgetkwalificatie, PostgreSQL-ketens en releasekwalificatie blijven open. Geen merge of uitrol; de volledige afbouwscope blijft behouden.

De Experience-bronhash is bijgewerkt, gevolgd door de Experience-invoerhash in de afbouwinventaris. **19 Experience-register- en matrixdekkingstoetsen** en **6 inventaristoetsen** slagen. Alleen bronhashverwijzingen veranderen; kwalificaties blijven gelijk.

De nadere vergelijking met #821 levert een concreet integratiepunt: de gelezen schermenbranch gebruikt `RTGDs.edgeContext(acties)` als functie, terwijl deze checkout een object met `lees`, `toon`, `ververs` en `bij` heeft dat door `edge-scherm.js` wordt gebruikt. De shell-laadvolgorde verschilt eveneens. A1 vereist nu expliciet behoud van de bestaande Edge-werkbladen en Rahul-concepthost naast de nieuwe presentatie en themakeuze, met één compatibel contextcontract en gezamenlijke proeven. Er is geen gecombineerde kandidaat gemaakt en geen defect in de afzonderlijke schermenbranch vastgesteld.

De volledige PR-voorbereiding kon starten op de schone kandidaat `6790d076c8a112570aa73a6f0d0a2d1bc8f50288`. Van de **18 uitgevoerde bronstappen slagen er 17**; `normverval` faalt door **acht bestaande, op 29 december 2026 verlopen afspraken**: zeven voor `toetsenNietGemeten` (stand 467 tegenover vereiste teruggangen 338, 303, 302, 300, 298, 300 en 313) en één voor `rollbackUitzonderingen` (stand 2, vereist 1). `NORM.json` is sinds de basis van deze ronde ongewijzigd. Geen norm of vervaldatum is verruimd. Het rapport staat `GEZAKT`; de verdere uitvoerende voorbereiding is niet gestart. Het impactplan telt **537 unit- en 50 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. Deze verslag-/planaanvulling verandert geen productbron en maakt de afgekeurde voorbereiding niet groen.


## Eenenveertigste bouwronde: gedeeld Edge-contextcontract voor widgets en schermen

Widgetbasis `a625ec2947a5f16975f983fff4cfd75f44d7b5f3`; PR #821 opnieuw gelezen op `04de365aa9d21a1ab6a0941b8ce7698e576a55df`. Sinds de vorige lezing zijn onder meer Office-schermen en wereldcontext toegevoegd. Een geïsoleerde proefmerge gaf **79 conflicterende bestanden**, niet uitsluitend DS-bestanden. De proef is afgebroken met `git merge --abort`; geen bronbranch of main samengevoegd. De resterende contractproef staat afzonderlijk in `../widget-scherm-integratie`, op dezelfde widgetbasis, met alleen de gewijzigde contextadapter, de contracttoets en het originele `edge-modi.js` uit de genoemde #821-commit.

`RTGDs.edgeContext` is nu een functie met dezelfde bestaande schermmethoden. De projectie uit #821 is bij deze bestaande eigenaar aangesloten; het actiemenu gebruikt haar vóór de bestaande Appmenu-aanvulling. Het adaptieve register blijft eigenaar van context, bindingsgeldigheid, verhindering, bevestiging en uitvoering. Een oude keuze voert niets uit na wisselen van werkstuk of actor, of na herdeclaratie van de actie. De schermlezer, focusbediening, verversing, luisteraars, werkbladen en Rahul-concepthost blijven behouden. Geen tweede actieregister, runtime, stijlbron of uitvoerrecht.

De nieuwe contracttoets faalde op de oude objectexport. Na reparatie slagen **53 gerichte toetsen, 0 mislukt en 0 overgeslagen**, serieel op de herbouwde bron: de nieuwe vijf contractproeven, bestaande Edge/Appmenu/Rahul/continuïteit/gewicht/shellproeven en browserketens voor het Edge-scherm, reisaanvraag, reisconcept en Reisboek-herladen. De vijf contractproeven slagen ook afzonderlijk met de ongewijzigde actiebediening uit #821. De eerste opstelling gebruikte een alleen op de widgetbranch geëxporteerde helper; de proef bedient nu het daadwerkelijk geregistreerde actiemenu van beide branches. Die opstellingsfout is geen productdefect in #821.

**27 taalbewijstoetsen**, build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. De DS-controle meet op deze branch 89 gemigreerde schermen; dat is geen herbevestiging van de andere noemer op #821. Geen nieuwe visuele of menselijke gebruiksmeting. Logs van deze ronde: `/tmp/rtg-widget-edge-*`; de conflictinventaris staat in `/tmp/rtg-widget-integratie-conflicten.txt`.

CURE: schuldreductie sluit de concrete onverenigbaarheid van de twee contextinterfaces. Consolidatie verbindt beide presentatieconsumenten aan het bestaande register. Retirement vervangt de objectexport door een functie met behoud van zijn methoden; geen bronactie of werkblad verwijderd. De brongebonden voorcontrole blijft exitcode 2 door contextonbekenden, waaronder ontbrekende route-/toetswaarneming; geen groene architectuurkwalificatie.

De volledige schermintegratie is **niet af**. Volgende stap: shell-laadvolgorde en thema-/presentatie-eigenaren verenigen met behoud van één Edge, de Rahul-concepthost en ingebedde werkbladen; daarna de conflicterende schermfamilies en bronoverlap afwerken en de volledige reis-hoofdtaak op één gezamenlijke kandidaat toetsen. Alle overige open punten uit A–G en alle 313 oorspronkelijke ingangen blijven gelden. Geen merge, deployment of releaseclaim.

De Experience-bronhash en bijbehorende inventarisverwijzing zijn vernieuwd; **25 Experience-/inventaristoetsen** slagen zonder gewijzigde kwalificaties. De volledige PR-voorbereiding op schone kandidaat `be41bf812ba588741470179d5a3e5ec796202c60` eindigt **GEZAKT**: 17 van 18 bronstappen slagen, `normverval` faalt opnieuw op dezelfde acht verlopen afspraken (zeven `toetsenNietGemeten`, stand 467; één `rollbackUitzonderingen`, stand 2). Normen en vervaldata zijn niet aangepast. De verdere uitvoerende voorbereiding start niet. Het impactplan telt **538 unit- en 50 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. Rapport: `.release/pr-voorbereiding/rapport.json`, ronde `1d61360d-d0bd-4f6c-abab-e95d625c81f1`. Deze verslagaanvulling verandert geen productbron en maakt de afkeur niet groen.


## Tweeënveertigste bouwronde: één themavoorkeur voor schermen en werkbladen

Basis `d21d66f38825f47f95aa63bdf12cc05fda74b6b2`; PR #821 herlezen op `4bd331e16a479fe0ab1ad713dd0a49a216cb6eac`. De schermbranch gebruikt `weergave.zet/open`, sleutel `rtg.ds.weergave` en waarde `bordeaux`; onze Edge-voet gebruikte `weergave()`, sleutel `rtg_ds_weergave` en waarde `rtg`. De bestaande shell is nu één eigenaar voor beide aanroepvormen, met behoud van toepassing in de head. De bestaande Edge-voet levert dezelfde keuzecomponent aan het menu. Alle zichtbare keuzeknoppen volgen de actuele stand, ook bij een wijziging in een andere tab.

De nieuwe sleutel is leidend. Een geldige oude keuze wordt overgenomen; de oude sleutel verdwijnt pas na geslaagde bewaring of wanneer al een geldige nieuwe voorkeur bestaat. Bij geweigerde opslag blijft de oude keuze behouden en werkt een nieuwe keuze voor de huidige pagina. Ongeldige standen en storage-events uit een andere opslag of voor andere gegevens wijzigen geen thema. `bordeaux` wordt naar de bestaande `rtg`-DOM-stand vertaald; kleuren, tokens en CSS blijven bij hun huidige eigenaar. De gast in de leden-app kleurt alleen zijn aangewezen DS-vlakken.

De vijf nieuwe kernproeven faalden vooraf. Op de herbouwde bron slagen **59 gerichte toetsen, 0 mislukt en 0 overgeslagen**. De browserproef bedient het menu en de Edge-voet, neemt een oude voorkeur over, synchroniseert een tweede tab en een ingebed DS-werkblad, controleert echte achtergrondkleuren, gedrukte knoppen, behoud van invoer en focus, herladen en afwezigheid van een tweede Edge. Bestaande Edge-, Rahul-, continuïteit-, shell-, reisaanvraag-, reisconcept- en Reisboek-herstelproeven blijven groen. Dezelfde nieuwe browserproef slaagt afzonderlijk in `../widget-scherm-integratie` met de originele `edge-modi.js` uit de genoemde #821-commit en de verenigde shell/voet/context; dit is een gerichte combinatie, geen volledige mergekandidaat.

**27 taalbewijstoetsen**, build, broncontrole, deltapoort, ontwerpsysteemcontrole en `git diff --check` slagen. Geen nieuwe visuele of menselijke gebruikskwalificatie. Logs: `/tmp/rtg-weergave-*`. De DS-controle meet hier 89 gemigreerde schermen, geen volledige aansluiting van de 313 widget-ingangen.

CURE: schuldreductie sluit de incompatibele themainterfaces en achterblijvende weergave in open DS-werkbladen. Consolidatie gebruikt de vroege shell-eigenaar en de bestaande keuzecomponent; geen extra stylesheet, themamotor, voorkeurregister of inklapengine. Retirement migreert de oude voorkeurssleutel gecontroleerd en vervangt lokaal bijwerken van één rij door het bijwerken van alle aanwezige DS-keuzeknoppen. De voorcontrole blijft exitcode 2 door contextonbekenden. Bestaande Edge-standen, laadvolgorde, Rahul-concepthost en niet-DS-hostgrenzen blijven behouden.

Nog open: de brede CSS-/schermintegratie van #821, afhandeling van de overige bron-/backendoverlap, volledige reis-hoofdtaak op één gezamenlijke kandidaat, appfamilies zonder complete DS-aansluiting en de overige eisen in A–G. De eerdere 79 mergeconflicten zijn gemeten op #821 `04de365...`, niet opnieuw op de nieuwste commit. Geen volledige kwalificatie, merge of uitrol.

De Experience-bronhash en inventarisverwijzing zijn vernieuwd; **25 Experience-/inventaristoetsen** slagen zonder gewijzigde kwalificaties. De volledige PR-voorbereiding op `0bceb2246680b901b08f811a2008b877073c65b2` kon niet starten door het gedeelde slot van checkout `kan-je-de-repo-van-nieuwe/repo` (proces 90709, gestart 30 december 2026 om 06:46:59 UTC). Het slot is intact gelaten. Het impactplan telt **539 unit- en 51 browserbestanden**, boven de lokale grens van 80; volledige CI blijft vereist. De eerdere afkeur op acht verlopen normafspraken hoort bij kandidaat `be41bf812ba588741470179d5a3e5ec796202c60` en is niet opgelost of op deze kandidaat opnieuw gemeten. Geen groen voorbereidingsbewijs.

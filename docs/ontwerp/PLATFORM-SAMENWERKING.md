# Platformbrede samenwerking van het RTG Design System

31 december 2026. Uitvoeringsvoorstel op basis van broninspectie bij `0b55c3d0c`. Dit document beschrijft de volgende ontwikkeling; het verklaart geen nieuwe runtimefunctie of releasepoort voltooid.

**Actuele widgetstand na de vervolgronde:** 185 van 313 ingangen hebben een
bronpreview; 128 missen die nog. Van de oorspronkelijke 279 zijn er 151
bijgekomen. Geen ingang is al volledig gekwalificeerd op alle zeven eisen.
De eerdere aantallen in de uitvoeringssecties hieronder horen bij hun eigen
meetmoment.

## Gewenst resultaat

Een gebruiker werkt aan een reis, afspraak, document of werktaak. Scherm, widget, Edge en Rahul blijven bij dezelfde bron en context. Een verandering wordt relevant gepresenteerd, een handeling wordt bij de bestaande eigenaar uitgevoerd en de bevestigde uitkomst werkt terug naar de betrokken weergaven. De gebruiker hoeft gegevens niet opnieuw in te voeren of tussen onderdelen te reconstrueren.

Het Design System bezit vorm en interactiepresentatie. Het kent een vaste presentatie voor beschikbaar, bezig, bevestigd, verouderd, geblokkeerd en herstelbaar. Het besluit niet over bevoegdheid, capaciteit, betaling of de waarheid van een resultaat. Niet ieder domein hoeft dezelfde volledige toestandsmachine te krijgen; adapters vertalen bestaande domeinbetekenissen expliciet en zonder informatieverlies.

## Bestaande bouwstenen en hun grens

| Bouwsteen | Bron | Taak in de samenwerking |
|---|---|---|
| DS-contract, schermtypen en nadrukken | `public/ds/contract.json` | Dezelfde visuele betekenis, wereldgebonden compositie en toegankelijk gedrag. |
| Schermeigenaarschap | `SCHERMEIGENAAR.json` | Een capability houdt één implementatie-eigenaar; andere oppervlakken openen of presenteren die. |
| Acties en contextbinding | `public/shared/adaptief/register.js`, `public/shared/objectverwijzing.js` | Verwijzingen en expliciete handelingen doorgeven; een verouderde context mag niet ongemerkt uitgevoerd worden. |
| Experience en bestaande uitvoering | `server/kern/experience/broker.js` en bijbehorende adapters | De broker controleert de intents die hij daadwerkelijk ondersteunt; overige domeinen behouden hun bestaande uitvoeringspoort totdat een adapter volledig bewezen is. Geen universele dekking claimen. |
| Authority en persoonlijke compositie | `server/kern/personalos/index.js`, `catalog.js`, `engine.js` | Eerst toegestane capabilities bepalen, daarna ordenen; ordening verleent nooit rechten. |
| Edge en Rahul | `public/ds/edge-context.js`, `edge-vraag.js`, `edge-werelden.js` | Dezelfde gekozen context en bestaande gesprekseigenaar gebruiken; voorstellen onderscheiden van uitvoering. |
| Meldingen | `public/ds/edge-bronnen.js`, `edge-activiteit.js` | Relevante veranderingen presenteren met sessiegrens, prioriteit, herhalingbeperking en een ingang naar de bron. |
| Voorkeuren | `public/ds/weergave.js`, `edge-voorkeur.js`, bestaande workspace-voorkeur | Visuele voorkeur, indeling en toegankelijkheid samenhangend projecteren zonder tweede voorkeurenopslag. |
| Leren en terugkoppeling | `server/kern/loop-fabric/index.js` | Bestaande bronadapters, observaties, beslissingen, change receipts en recall gebruiken voor expliciet aangesloten verbeterlussen. Geen automatische platformbrede UI-herschrijving. |

## Geconstateerde aansluitpunten

1. `edge-context.js` filtert alle verhinderde acties weg. Daardoor komt hun bestaande verhindering niet in deze presentatie. Onderzoek per actiesoort wat toonbaar is: een toegestane maar tijdelijk onbeschikbare handeling kan uitleg verdienen; een niet-toegestane capability mag hierdoor niet alsnog onthuld worden.
2. De DS-acties combineren verschillende bronnen en ontdubbelen deels op label (`edge-context.js`, `edge-modi.js`). Maak de aansluiting waar mogelijk op canonieke actie-identiteit en contextbinding. Identieke tekst bewijst geen identieke handeling. Verschillende bestaande ids mogen evenmin zonder expliciete mapping worden samengevoegd.
3. `edge-bronnen.js` leest drie vaste ledenbronnen: mail, gesprekken en dienstmeldingen. Widgets en oproepen hebben eigen aansluitingen. Ontwikkel de bestaande adaptergrens door tot een gecontroleerde registratie van bronverwijzing, gebeurtenisidentiteit, sessie/context, relevantie, verval en openingsactie. Geen willekeurige endpointregistratie en geen tweede gebeurtenisarchief.
4. `weergave.js` bewaart thema en dichtheid lokaal; PersonalOS kent reeds versiegebonden voorkeuren. Leg eerst eigenaarschap en prioriteit vast voordat synchronisatie wordt toegevoegd: expliciete keuze, toegankelijkheidsbehoefte, apparaatomstandigheid en wereldstandaard. Een bronantwoord mag actieve invoer of focus niet vervangen.
5. De browserobjectverwijzing en de Loop Fabric-verwijzing hebben verschillende vormen. Behoud hun eigen doelen. Voor uitvoering of overdracht is een expliciete bron- en versieresolutie nodig; maak de kleine UI-verwijzing niet tot een kopie van een dossier.
6. Er zijn bestaande controles voor onderdelen. Platformbrede juistheid vereist aanvullende ketenproeven: dezelfde context, hetzelfde resultaat, geen dubbele uitvoering en geen late gegevens uit een vorige sessie.

Deze bevindingen tonen aansluitwerk, geen bewijs dat alle genoemde systemen al gezamenlijk actief zijn op iedere route.

## Aanvullend platformcontract

De eigenaar heeft contextcontinuïteit, uniforme handelingsstatus, gedeeld herstel, voorspelbare prioritering, standaard aansluiting en platformbrede kwaliteitsbewaking aan de richting toegevoegd. Onderstaande verplichtingen concretiseren dat besluit; uitvoering en bewijs worden per aansluiting apart geregistreerd.

### Contextcontinuïteit tussen apparaten en oppervlakken

Een contextoverdracht verwijst naar de bestaande capability, bronobjecten en bronversies, het toegestane actor-/organisatiebereik en de bij de eigenaar bewaarde voortgang. De ontvangende interface autoriseert opnieuw. Een verwijzing of checkpoint is geen bevoegdheid en bevat geen sessietoken of gekopieerd dossier. Overname door een andere persoon is een afzonderlijke bevoegdheid, geen gevolg van apparaatcontinuïteit.

Onderscheid navigatiecontext, niet-verzonden concept en reeds uitgevoerde handeling. Niet ieder concept mag of kan synchroniseren. Wanneer de eigenaar geen bevoegde duurzame opslag biedt, meldt de interface eerlijk dat voortzetting op een ander apparaat niet beschikbaar is. Bij gelijktijdige wijzigingen wordt een versieconflict getoond; de laatste netwerkreactie mag niet stilzwijgend het nieuwste werk overschrijven.

### Uniforme handelingsstatus

Dit concretiseert de bestaande Experience-eis `truth` en de taaklevenscyclus: een gedeelde presentatietaal op domeinstatussen, geen nieuwe centrale uitvoeringsdatabase of tweede statusregister:

| Presentatiestatus | Betekenis en bediening |
|---|---|
| Voorgesteld | Nog geen effect; een voorstel is geen opdracht of toestemming. |
| Wacht op bevestiging | De vereiste bevoegde bevestiging ontbreekt; bind deze aan actuele context en bronversie. |
| In uitvoering | De eigenaar heeft de uitvoering aanvaard; voorkom onbedoelde dubbele bediening. |
| Uitkomst nog onbekend | Bijvoorbeeld antwoord verloren; raadpleeg de bestaande eigenaar/resultaatreferentie voordat opnieuw wordt uitgevoerd. |
| Bevestigd | De eigenaar bevestigt het passende resultaat; toon bron en vervolg waar toegestaan. |
| Mislukt | De eigenaar bevestigt dat het bedoelde resultaat niet is bereikt; behoud bruikbare invoer en geef een passende herstelweg. |
| Geblokkeerd of vervallen | Rechten, context, capaciteit of geldigheid staan de handeling niet toe; alleen toegestane uitleg tonen. |

Deze statussen vormen geen verplicht lineair pad. Een domein kan gedeeltelijke resultaten hebben: bewaar hun details en toon niet de gehele handeling als mislukt of voltooid. Geannuleerd en teruggedraaid volgen uitsluitend uit bevestiging door de eigenaar. Een verzoek om annulering is nog geen annulering.

### Gedeeld herstel

Het oorspronkelijke uitvoerings- of idempotentiekenmerk blijft leidend. Een andere interface kan via de bevoegde eigenaar de bestaande uitvoering raadplegen en hervatten waar dat wordt ondersteund. Een nieuwe interface maakt niet automatisch een nieuwe opdracht. Herstel begint bij vaststellen wat duurzaam is gebeurd, daarna ontbrekende stappen uitvoeren, en ten slotte het resultaat opnieuw lezen.

`public/ds/edge-levensloop.js` biedt al het hostcontract voor suspend, checkpoint, resume en dispose. De eerste productieadapter staat nu in `edge-notities.js`: het bevestigde notitiebord wordt ontladen en opnieuw vanuit de eigenaar geladen. Open werk weigert ontladen. De overige appowners blijven afzonderlijk aan te sluiten; deze eerste adapter bewijst geen platformbrede productiehervatting. Lifecycle-checkpoints en uitvoeringsbewijzen zijn afzonderlijke begrippen en mogen niet als hetzelfde receipt worden behandeld.

### Voorspelbare prioritering

PersonalOS ordent binnen toegestane capabilities; Edge presenteert toegestane aandachtssignalen. Tijdgebonden, noodzakelijke handelingen kunnen voorrang krijgen op suggesties. De precieze rangschikking komt uit bestaande bronurgentie, expliciete gebruikersvoorkeuren en een verklaarbare regel, niet uit een tweede verborgen score per scherm.

Groepeer dezelfde brongebeurtenis, laat verlopen informatie verdwijnen en behoud het actieve werkvlak, de focus en vaste navigatie. Herordening gebeurt op geschikte overgangen of na een gebruikerskeuze, niet onder de vinger tijdens bediening. Prioritering van interface-informatie verleent geen prioriteit op zorg, geld, toelating of schaarse capaciteit.

### Standaard aansluiting van nieuwe functies

Ontwikkel de bestaande registraties, sjablonen en CI-poorten door. Een nieuwe capability declareert eigenaar, toegestane context, acties, statusprojectie, fout-/herstelweg, lifecycle waar van toepassing, toegankelijk gedrag en bewijsproeven. Verklaringen verwijzen naar bestaande implementaties; een onbekende koppeling wordt geen standaard werkende fallback.

Automatiseer de volledigheidscontrole en de toepasselijke contractproeven. Ontbrekende verplichte aansluiting blokkeert kwalificatie voor die capability. Niet-toepasselijke onderdelen krijgen een expliciete reden. Bestaande functies krijgen dezelfde controle stapsgewijs met zichtbare dekking; een generator maakt ze niet met terugwerkende kracht aangesloten.

### Drie kwaliteitsverantwoordelijkheden, één kandidaat

| Verantwoordelijkheid | Te bewaken bewijs | Huidige basis en grens |
|---|---|---|
| CURE 3.0 | Functionaliteit, compatibiliteit, technische schuld en regressies. | Rol genoemd in `VELOCITY-EDGE.md`; bestaande huisregels, ontwerpratel en functie-/ketenproeven zijn concrete aansluitpunten. Geen afzonderlijk volledig platformprogramma geverifieerd in deze inspectie. |
| VELOCITY | Processen, netwerk, rendergedrag, resources en herstel na lifecyclewissels. | `edge-levensloop.js`, `test/edge-velocity.test.js` en `.github/workflows/edge-velocity.yml` bestaan. De tests met gecontroleerde owners en apparaatheuristiek zijn geen gemeten productieadapterbudgetten. |
| RTG ONE | Identiteit, capabilities, domein-/tenantgrenzen, context- en sessiewissels. | Verantwoordelijkheid vastgelegd in `VELOCITY-EDGE.md`; aansluiten op bestaande eigenaar-, Authority- en grensproeven. De interne werkdagapp `rtgone` is niet op zichzelf bewijs voor deze platformbewaking. |

Alle drie leveren concrete uitslagen voor dezelfde kandidaat en de aangesloten capabilities. Geen overkoepelend groen oordeel wanneer een verplicht bewijs ontbreekt of verouderd is. `scripts/performance-debt.js` en de bestaande kwalificatieketen blijven eigenaar van hun meetgrenzen; geen concurrerend releaseoordeel toevoegen. Een gedeelde wijziging maakt aantoonbaar afhankelijke bewijzen opnieuw toetsbaar; onbekende afhankelijkheden vragen bredere regressiecontrole.

RTG ONE bewaakt de samenwerking en domeingrenzen; het Design System maakt de toegestane samenwerking begrijpelijk en bedienbaar. Deze taakverdeling is de gewenste norm en geen claim dat alle aansluitingen al gekwalificeerd zijn.

## Twaalf eisen: bestaande techniek verfijnen en afdwingen

Deze eisen gelden als richting voor aangesloten capabilities. Een vermelde bron betekent dat de bouwsteen is geïnspecteerd, niet dat de eis overal bewezen is. Geen tweede runtime, contextopslag, notificatiedienst, AI-infrastructuur of kwaliteitsplatform toevoegen. `experience-architecture/coverage-contract.json` en `scripts/lib/experience/qualification-planning.js` bevatten al de kwalificatiecriteria, cohortregels en bewijsgrenzen; dit document koppelt het werk daaraan en introduceert geen tweede score.

| Eis | Bestaand aansluitpunt | Te leveren of te vernieuwen bewijs |
|---|---|---|
| 1. Universeel gedrag | DS-componenten; Experience `states`, `interactionChecks` en taaklevenscyclus; bestaande domeinstatussen | Per toepasselijke component laden, wachten, verwerken, toegestane beschikbaarheid, gedeeltelijke/verouderde gegevens, uitkomst onbekend, dubbel bedienen, annuleren en herstellen. Niet elke decoratieve component krijgt een uitvoeringsmachine. |
| 2. Contextuele adaptiviteit | PersonalOS, DS-nadrukken, weergave-/workspacevoorkeuren, toegankelijkheidsprofiel | Expliciete voorkeuren blijven leidend. Slechte verbinding kan ondersteunde media beperken; ondersteuning en actuele toestand worden gemeten. Geen verborgen vaardigheidsscore of verplaatsing van actieve bediening. |
| 3. Handelingsgrammatica | `public/shared/adaptief/grammatica.js`, `register.js`, bestaande gewicht- en uitvoeringspoorten | Actie-identiteit en actuele context behouden over iedere presentatie. Bevestiging toont gevolgen waar vereist, eenvoudige omkeerbare handelingen krijgen geen overbodige bevestiging. Terugdraaien bestaat alleen waar de eigenaar dat ondersteunt. |
| 4. Ingebouwde toegankelijkheid | `scripts/a11ykeuring.js`, `raakvlakkeuring.js`, Experience-accessibility en bestaande componentproeven | WCAG 2.2 AA als minimaal doel voor de gehele vrij te geven pagina’s en processen. Toetsenbord, schermlezer, vergroting, contrast, motorische bediening, verminderde beweging en begrijpelijkheid met passende menselijke proeven. Geen conformiteitsclaim op alleen een scanneruitslag. |
| 5. Rustige aandacht | `edge-activiteit.js`, `edge-bronnen.js`, Experience-attention en PersonalOS | Gedeelde gebeurtenisidentiteit, prioriteit, verval en sessiegrens. Geen herhaalde aandacht voor dezelfde gebeurtenis; geen focusdiefstal of tegenstrijdige urgentie. |
| 6. Componentkosten | Bestaande VELOCITY-lifecycle en performance-/Experience-budgetten | Kosten van renderen, interactie, netwerk, animatie en verborgen werk per ondersteund apparaatprofiel; herhaalde montage/afbouw zonder resourcegroei. Component- en ketenkosten samen meten. Energie/batterij vereist geschikte toestelmeting; CPU-tijd of requestaantal is alleen een expliciet benoemde proxy. |
| 7. Gecontroleerde evolutie | Ontwerpsysteem-laadgraaf, Experience-bronbindingen, CI en bewijslaag | Afhankelijke functies opnieuw toetsen op gedrag, beeld, toegankelijkheid en prestaties. Dynamische afhankelijkheden expliciet registreren of breder hertoetsen; een statische graaf bewijst niet alle runtime-afhankelijkheden. |
| 8. Consolidatie | `SCHERMEIGENAAR.json`, `scripts/schermfunctie.js`, ontwerpratel en DS-contract | Dubbelen automatisch signaleren, daarna betekenis, bron, rechten en workflow vergelijken. Geen automatische samenvoeging op alleen een naam of visuele gelijkenis. Een extra componentvariant vraagt een aantoonbare ontbrekende behoefte. |
| 9. Internationale bruikbaarheid | Bestaande taalproeven, logische DS-eigenschappen en `server/kern/tijdzone-format.js` | Lange tekst, RTL, getal-/valutanotatie, kalender/tijdzone en relevante lokale verwachtingen door de vrijgegeven taken testen. De volledige 114-talenvrijgave blijft onbewezen; talen en taken krijgen afzonderlijk bewijs. |
| 10. Menselijke regie over Rahul | `edge-vraag.js`, gekozen context, bestaande stuur-/EAP-/domeinpoorten en `scripts/menstaalproef.js` | Gebruikte context, voorstel, uitvoering en bevestigd resultaat herkenbaar scheiden. Geen modeltoestemming; intrekking en gewijzigde context opnieuw toetsen vóór een effect. Rechtstreekse bediening blijft bruikbaar zonder model. |
| 11. Eigen wereldkarakter | DS-schermtypen, nadrukken, thema’s en ontwerpcontract | TravelOS met beleving en fotografie, WorkOS met precisie, LivingOS met rust en persoonlijkheid, Foundation met begrijpelijkheid en vertrouwen. Gedeeld gedrag, ruimte voor verschillende composities; menselijke beeldreview naast regressies. |
| 12. Meetbare gebruikerskwaliteit | Bestaande Experience `premiumExperienceGate`, taakfamiliebudgetten en cohortprotocol | Beginners en ervaren gebruikers afzonderlijk beoordelen op taakafronding, noodzakelijke handelingen, tijd, begrip, herstel en voortzetting. Meet rust en vertrouwen met de bestaande menselijke rubric. Geen extra handeling verwijderen als daarmee noodzakelijke toestemming of begrijpelijkheid verdwijnt. |

Normatieve toegankelijkheidsbron: [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). De norm dekt niet iedere individuele behoefte; passende gebruikerstesten blijven nodig. Een AA-doel is geen verklaring dat RTG nu conformeert.

SecurityOS blijft, zoals beschreven in [de bestaande Edge-architectuur](../edge-universal-context-execution.md), de samenhang van bestaande identiteit-, beleids-, toestemmings- en risicopoorten. De DS-adapters nemen die beslissingen niet over. CURE 3.0, VELOCITY, RTG ONE, SecurityOS, Rahul en Loop Fabric leveren ieder hun toepasselijke bewijs aan de bestaande gezamenlijke releasekwalificatie.

Voor iedere uitbreiding wordt in de bestaande wijzigingsverantwoording genoemd: het concrete probleem, de bestaande eigenaar, wat wordt hergebruikt of vereenvoudigd, toepasselijke proeven en de resterende meetgrens. Het aantal routes of apps wordt uit de actuele inventaris gehaald; het ambitiegetal 114 is geen bewezen dekkingsmaat.

### Eerste uitgevoerde verfijning: actie-identiteit

`edge-context.js` en `edge-modi.js` gebruikten knoplabels om handelingen uit meerdere bronnen te ontdubbelen. Drie nieuwe proeven tonen op de oude code aan dat verschillende geregistreerde acties met dezelfde tekst verdwijnen, en dat dezelfde actie met een andere tekst dubbel kan verschijnen.

De bestaande adapter houdt hoofdscherm en geopend werkblad als afzonderlijke eigenaren en vergelijkt binnen die grens geregistreerde ids wanneer beide bronnen die leveren. De actuele contextbinding blijft eigenaar van uitvoering. Voor legacy-bronnen zonder id blijft de bestaande labelterugval gelden; hun volledige semantische consolidatie is hiermee niet bewezen. De gemigreerde handeling krijgt geen extra bevoegdheid of alternatieve uitvoeringsroute.

Lokale verificatie: de drie nieuwe proeven faalden vóór de wijziging; daarna 34/34 contractproeven en 10/10 continuïteits- en Chromium-proeven geslaagd, inclusief bestaande Pay-bediening. Dit is bewijs voor deze begrensde wijziging, geen platform- of Safari-vrijgave. De test is onderdeel van de bestaande Edge-VELOCITY-workflow; er is geen nieuwe kwaliteitsworkflow toegevoegd. De DS-contractcontrole en build slagen; de websitebeelden blijven volgens de bestaande herkomstcontrole ongewijzigd.

## Werkpakketten in volgorde

### 1. Inventaris en bindende identiteit

Breid de bestaande eigenaar- en actieregisters gericht uit. Leg per aangesloten capability de bron, actie-id, contextbinding, uitvoeringspoort, resultaatverwijzing en bewijsproef vast. Genereer de dekkingsweergave uit deze bronnen; geen handmatig tweede overzicht dat onafhankelijk waarheid gaat bepalen.

Acceptatie: elke aansluiting verwijst naar een bestaande eigenaar en implementatie. Dubbele namen, ontbrekende adapters en niet-ondersteunde acties zijn zichtbaar in ontwikkelcontrole. Geen fictieve knoppen.

### 2. Gedeelde betekenis in DS-presentaties

Gebruik bestaande componenten voor laden, geen gegevens, actuele informatie, verouderde informatie, bevestiging, verhindering en herstel. Behoud reden en bron waar de sessie deze mag zien. Houd taakuitvoering bij de eigenaar; de DS-adapter vertaalt uitsluitend presentatie en bediening.

Acceptatie: dezelfde taakstatus heeft op scherm, widget en Edge dezelfde betekenis. 'Verstuurd' of 'opgeslagen' verschijnt pas na passende bronbevestiging. Ontbrekende leveranciers of capaciteit krijgen geen boekbare presentatie.

### 3. Context en continuiteit

Verbind bestaande objectverwijzingen, RTGAdaptief-bindingen, gekozen Rahul-context en de werkruimte. Een zichtbare wereld of geopende pagina is op zichzelf geen toestemming om gegevens met Rahul of een andere wereld te delen.

Acceptatie: wisselen van object, rol, sessie of bronversie maakt oude voorstellen en nog lopende antwoorden ongeldig waar nodig. Concept, focus, scroll en terugkeer blijven bij de taak. Privé-, werk- en Foundation-contexten blijven gescheiden.

### 4. Gebeurtenissen en rustige aandacht

Breid de bestaande Edge-bronadapters uit voor aangesloten domeinen. Hergebruik gebeurtenisidentiteit en bronstatus; definieer eerste lezing, nieuwe gebeurtenis, verval, prioriteit, gelezen, geannuleerd en offline herstel. Bestaande realtimetransporten en polling blijven transportkeuzes van de bron; de presentatie krijgt geen zelfstandig feitenmodel.

Acceptatie: één gebeurtenis wordt niet door meerdere widgets opnieuw gemeld. Een melding opent het juiste bronobject waar dat ondersteund is. Een uitgelogde of gewijzigde sessie ontvangt geen late persoonlijke inhoud. Ruststand en voorkeuren gelden consequent. Achtergrondpush is een afzonderlijke capability, geen gevolg van deze uitbreiding.

### 5. Persoonlijke compositie en merk

Verbind PersonalOS en workspace-voorkeuren met de DS-projectie waar deze capabilities werkelijk ondersteund worden. Reizen kan fotografie en een tijdlijn krijgen, documenten een rustig werkvlak, WorkOS compacte operationele regels. Het gedeelde systeem bewaakt betekenis, navigatie, contrast, invoer, focus en herstel; niet elke pagina wordt hetzelfde raster.

Acceptatie: licht, donker en bordeaux, informatiedichtheid en toegankelijkheidsvoorkeuren blijven coherent over de aangesloten oppervlakken. Kunst en beweging verstoren geen tekst, invoer of aanwijzing. Automatische rangschikking verplaatst geen bediening onder een actieve gebruiker.

### 6. Bewijs en leren

Koppel ketenproeven aan bestaande APPWERKT-, ontwerp- en releasecontroles. Gebruik Loop Fabric alleen voor expliciet aangesloten, toegestane observaties en gecontroleerde verbeteringen. Leg geen ruwe berichten, dossiers of toetsaanslagen vast als generieke UX-telemetrie.

Acceptatie: een verbeterbesluit heeft bronbewijs, scope, versie, uitvoeringsbewijs en een controle achteraf. Een bruikbare terugdraai- of herstelweg wordt per wijziging beoordeeld. Geen autonome wijziging van rechten, geld, publicaties of interfaces op grond van uitsluitend klikgedrag.

## Eerste complete keten

Voorwaarde: sluit een echte eigenaar aan op het bestaande lifecyclecontract. Bewijs bewaren, pauzeren, hervatten en opruimen, inclusief geweigerde of mislukte opslag. Voeg apparaatoverschrijdend herstel pas toe wanneer de bron daarvoor bevoegde duurzame opslag en een versiecontract biedt.

Begin met een bestaande reisaanvraag: openen in TravelOS, gekozen context in Edge/Rahul, bestaande uitvoering bevestigen en het werkelijke resultaat heropenen. Voeg agenda, documenten en meldingen alleen toe voor zover hun eigenaar de koppeling werkelijk ondersteunt. Een ontbrekende koppeling wordt de volgende begrensde adapter, geen nagebootst succes.

Bewijs minimaal: twee oppervlakken met dezelfde bronstatus; bevestiging bij de bestaande eigenaar; dubbel klikken levert geen tweede resultaat; verloren antwoord kan worden hersteld; een contextwissel verwerpt een oud antwoord; geweigerde toegang onthult geen broninhoud; de bediening werkt op mobiel met toetsenbord en in WebKit. Daarna hetzelfde patroon toepassen op berichten/documenten, WorkOS-taken en Foundation binnen hun eigen contextgrenzen.

## Vrijgave

Per keten opleveren met bronmapping, implementatie, fout- en herstelproef en visuele beoordeling. Nieuwe code krijgt geen platformbrede claim op basis van één aangesloten domein. De bestaande Safari/Pay- en financiële bewijsblokkades en de overige releasepoorten blijven afzonderlijk gelden.


## Gebouwde keten — 31 december 2026

De uitvoering gebruikt de bestaande Notities-owner, Module SDK, Workspace Action Broker,
Identity Runtime, auditowner en Edge-lifecycle. Geen tweede uitvoeringslaag of opslag.

- **Notities → Edge:** alleen een volledig herstelbaar standaardbord mag verdwijnen.
  Concepten, zoekwerk, archief, terugdraaiacties en onbekende resultaten houden het document
  vast. Pauzeren verwijdert het veilige appframe daadwerkelijk; hervatten leest opnieuw
  bij de bron. Een mislukte eerste mount blijft opruimbaar.
- **Widgets → bron → activiteit → audit:** een taak is alleen bevestigd bij `ok:true`.
  Identieke gelijktijdige taakmutaties delen één verzoek; een tegengestelde mutatie wacht.
  Bij een onbekende uitkomst blijft opnieuw schrijven geblokkeerd in die ownerinstantie.
  Controle in de bron en opnieuw openen zijn expliciete stappen, geen automatische retry
  of claim dat de eerdere opdracht ongedaan is gemaakt.
- **Broker:** afwijzen en annuleren publiceren geen voltooiing. Verbindingsverlies na
  dispatch kan `unknown` opleveren in het bestaande begrensde auditspoor. Sluiten tijdens
  bevestiging verhindert uitvoering; late antwoorden activeren geen nieuwe context.
- **Identiteit:** native aanvragen en gedeelde rechtenlezingen blijven aan hun startsessie
  gebonden. Een nieuwe accountcontext leent geen oude rechten of antwoordgegevens.
  Geïnjecteerde domeintransports blijven verantwoordelijk voor hun eigen autorisatie.
- **Aandacht en bediening:** dubbele taakbediening levert één lopend Edge-item.
  Onbekende uitkomsten hebben een eigen melding en geen succesvink. De taakbediening
  houdt toetsenbordfocus vast; achtergrondverversing wacht tijdens actieve bediening.
  Licht, donker en bordeaux gebruiken hetzelfde gedrag.
- **Bestaande CI:** de regressies zijn toegevoegd aan `edge-velocity.yml`, waaronder
  echte eigenaarherstart, taakuitkomsten, focus, sessiecontinuïteit en broker/auditgedrag.

Bewijsbronnen: `test/edge-notities.e2e.js`, `test/edge-velocity.test.js`,
`test/world-widget-actions.test.js`, `test/world-widget-focus.test.js`,
`test/world-widget-family.test.js`, `test/edge-moment.e2e.js`,
`test/edge-werkblad.e2e.js`, `test/workspace-action-outcome.test.js`,
`test/workspace-session-continuity.test.js` en `test/workspace-platform.test.js`.

**Resterende scope blijft open:** de overige productieowners, duurzame conceptherstart,
de volledige reisaanvraagketen, gedeelde meldingsidentiteiten over alle bronnen,
accountbrede thema-/dichtheidssynchronisatie, componentbudgetten op echte toestellen,
volledige internationale en toegankelijkheidskwalificatie, menselijke taakproeven en
releasebewijs voor dezelfde kandidaat. Deze implementatie sluit die twaalf platformdoelen
niet als geheel af; de bovenstaande aansluitingen zijn de werkelijk gebouwde dekking.

## Uitrol van gedeeld widgetgedrag — 31 december 2026

De uitrol volgt de bestaande catalogus en owners, niet het ambitiegetal 114.
De huidige widgetcatalogus bevat **313 ingangen**. Daarvan hebben **18** een
expliciet aangesloten live-bron; **295** zijn app-ingangen zonder live-preview.
De gedeelde `world-widget-live` geldt voor zowel de wereldschermen als Edge.
Nieuwe live-bronnen moeten dezelfde hersteltoets doorlopen; de bestaande
Edge VELOCITY-workflow voert deze uit.

Voor alle 18 live-bronnen geldt nu:

- Bij een tijdelijke leesfout blijft de laatste inhoud staan, met een zichtbare
  melding dat verversen niet lukt. De oorspronkelijke ophaaltijd blijft staan.
- Herstel gebruikt de bestaande leesactie en voert geen taakmutatie uit.
- Een 401/403 wist eerdere inhoud onmiddellijk; focus beschermt nooit gegevens
  tegen een ingetrokken sessie of recht.
- Actieve bediening wordt niet vervangen door een achtergrondverversing.
- Verborgen widgets en achtergrondtabs doen geen periodieke leesverzoeken.
  Terugkeer naar de tab of herstel van de verbinding probeert zichtbaar werk
  opnieuw te lezen; actieve bediening blijft beschermd.
- Een andere agendaweek erft geen inhoud of versheidsclaim uit de vorige week.
- Opruimen verwijdert timers en listeners en negeert late antwoorden.

Aangesloten bronnen: agenda, attenties, bestanden, comm, foodcourt,
foundation-agenda, foundation-leren, foundation-schrijven, geld, kantoor,
mijn-isolatie, notities, reisboek, reizen, table, training, veilig en verificatie.
De overige catalogusdeuren blijven `capability`, starten geen bronverzoek en
claimen geen live gegevens. De toets loopt over de werkelijke catalogus.

De geselecteerde account-/gezinsnaam blijft ook op gemigreerde DS-schermen
zichtbaar naast de paginatitel. Foundation houdt zijn eigen geselecteerde
profiel; een aanwezig ledentoken vervangt dat profiel niet.

### Bewijs en grenzen

`world-widget-recovery.test.js` beproeft alle 18 live-bronnen en de overige
295 catalogusdeuren; samen met de focus-, actie- en familieproeven slagen
38 tests. `edge-widget-recovery.e2e.js` beproeft echte servergegevens, tijdelijke
uitval, herstel en ingetrokken toegang vanuit LivingOS, TravelOS en WorkOS:
4/4 in Chromium en 4/4 in WebKit. De bestaande thema-, werkblad- en
Foundation-identiteitsproeven slagen met 5/5.

Dit is een brede aansluiting van het **gedeelde widgetgedrag**, geen claim dat
313 volledige apps hun lifecycle of productiepoort hebben gehaald. Het veilig
ontladen en hervatten van een volledige app is nog uitsluitend voor Notities
bewezen. De eerdere resterende platformtaken blijven staan, waaronder
accountbrede voorkeuren, domeineigen checkpoints, gedeelde gebeurtenisidentiteit,
apparaatmetingen, gebruikerstesten en kwalificatie van één releasekandidaat.

## Besluit: iedere app wordt een levende widget

De catalogus telt **313 ingangen**, geen 313 zelfstandige applicaties. Iedere
huidige en nieuwe ingang valt onder hetzelfde verplichte widgetcontract.
`scripts/world-widgets.js` leidt voor elke ingang capability, canonieke eigenaar
én rol af uit `SCHERMEIGENAAR.json`. Een ontbrekende eigenaar blokkeert de
catalogusgeneratie. De catalogus bevat één gedeelde set verplichtingen; een
app kan daarvan geen eigen, zwakkere variant kiezen. `L0` blijft de
catalogusstatus totdat de daadwerkelijke aansluiting afzonderlijk bewezen is.

Dit is een uitbreiding van de bestaande catalogus en RTGModuleSDK. Geen nieuwe
widgetruntime, contextopslag, gebeurtenisarchief of uitvoeringsautoriteit.

| Verplichting | Bestaande aansluiting | Vereist bewijs per domein |
|---|---|---|
| `owner-data` | `RTGWidgetData`, oorspronkelijke leespoort | Eigen actuele bron, lege/deel-/verouderde gegevens en betekenisvolle compacte presentatie; geen demo als werkelijkheid. |
| `owner-actions` | SDK Action Broker, bestaande domeinpoort | Relevante handeling, dubbelklikken, bevoegdheidswijziging en onbekende uitkomst; openen alleen is onvoldoende. |
| `work-continuity` | Edge-aansluitingen en lifecyclebeheer | Selectie en bevestigde voortgang behouden; concepten en lopende handelingen blokkeren onveilig opruimen. Hervatten en opnieuw autoriseren bewijzen. |
| `access-boundary` | IdentityRuntime, Authority, domeinautorisatie | Actor, organisatie, profielwisseling, uitloggen, ingetrokken toegang en late antwoorden. |
| `rahul-context-consent` | Expliciete Edge-context en SDK-assistantcontract | Alleen gekozen, toegestane bronverwijzingen; geen automatische overdracht van hele postvakken/dossiers. Voorstel is geen uitvoering. |
| `bounded-background-work` | Gedeelde widgetzichtbaarheid, VELOCITY-lifecycle | Verborgen werk beperken, verzoeken bundelen, bronnen opruimen; kosten en herhaalde cycli meten. |
| `adaptive-surface` | Bestaande DS-thema's, dichtheid en surfaces | Compact/ruim, mobiel/desktop, toetsenbord, lange tekst en verminderde beweging; menselijke visuele beoordeling. |
| `candidate-evidence` | Bestaande CURE/RTG ONE/VELOCITY/Experience- en releasepoorten | Dezelfde kandidaat, daadwerkelijke domeinscenario's, prestaties en herstel. Contractmetadata is geen bewijs. |

### Eerste uitbreiding na het besluit

RTMail gebruikt nu het eigen `/api/member/rtmail/vak`, maximaal drie
inboxberichten. De server bepaalt het postvak uit de aangemelde eigenaar;
widgetinvoer kan geen ander adres of endpoint kiezen. Onderwerp, afzender,
leesstatus en eventuele niet-geverifieerde afzender worden als tekst getoond.
De preview markeert niets gelezen en verstuurt niets. Openen gaat naar de
bestaande RTMail-app in Edge. Mail en gesprekken genereren vanuit de preview
geen tweede melding naast hun bestaande Edge-aandachtbron.

Daarmee zijn **19 bronpreviews en 294 app-ingangen zonder bronpreview**
aangesloten op het gedeelde gedrag. Dit zijn uitdrukkelijk **geen 19 volledig
gekwalificeerde levende widgets**. RTMail heeft hiermee nog geen bewezen
widgetmutatie, checkpoint/hervatting of expliciete Rahul-contextoverdracht.
Notities heeft de eerder geteste lifecycle-aansluiting; de volledige norm
blijft ook daarvoor aan actuele kandidaatkwalificatie gebonden.

### Uitrolvolgorde en acceptatie

1. Maak Notities, Agenda en RTMail tot complete referenties van lezen, handelen,
   werkbehoud en herstel. Elke ontbrekende eigenaarsfunctie wordt daar gebouwd.
2. Sluit communicatie, bestanden, reizen en werkobjecten aan per bestaande
   capability-eigenaar. Meerdere catalogusingangen van één eigenaar delen de
   adapter, maar behouden hun eigen selectie en doelgroep.
3. Sluit Foundation-profielen en organisatie-/beheerfuncties aan met afzonderlijke
   rolscenario's. Een ledenbron mag nooit automatisch als vervanging dienen.
4. Neem de overige eigenaarsfamilies over met dezelfde contractproeven. Een
   afgeleide ingang telt pas mee als zijn eigen context en rechten bewezen zijn.
5. Kwalificeer het geheel met de bestaande releasepoorten. Bronpreviewdekking,
   contractdekking en volledige gebruikerskwalificatie blijven afzonderlijke
   cijfers; geen hoger migratieniveau op basis van alleen aanwezigheid.

De bestaande Edge VELOCITY-workflow draait catalogus-, sessie-, herstel-,
actie- en browserproeven. De catalogusproef voorkomt ongemerkte nieuwe ingangen
zonder eigenaar of zonder gedeelde verplichtingen. Nog ontbrekende
gebruikersscenario's blijven open werk; het toevoegen van deze norm sluit ze
niet administratief af.

### Volwassenheid: zeven bewijzen per ingang

`coverage-contract.json#livingWidgetChecks` is de gedeelde norm. Het bestaande
Experience-register bevat onder `widgetMaturity` alle catalogusingangen, met
zeven afzonderlijke uitkomsten. De bestaande releasekwalificatie kan niet
sluiten zolang deze widgetkwalificatie ontbreekt. Een bronpreview telt als
`SOURCE_PREVIEW`, niet als `QUALIFIED`.

| Eigenschap | Te bewijzen gebruikersgedrag |
|---|---|
| Actuele brongegevens | Gegevens komen van de oorspronkelijke eigenaar; lege, gedeeltelijke en verouderde gegevens zijn herkenbaar. Een vernieuwingsfout wordt niet als actuele lege bron getoond. |
| Correcte toegangsrechten | Eigen actor, rol en organisatie worden afgedwongen; accountwisseling, ingetrokken toegang en late antwoorden lekken geen gegevens. |
| Directe handelingen | Een relevante domeinhandeling werkt vanuit de widget, inclusief dubbele bediening en een onbekende uitkomst. Alleen de app openen is onvoldoende. |
| Behoud van onvoltooid werk | Concept, selectie en voortgang blijven behouden bij openen van de app en wisselen van interface. Onveilig opruimen wordt voorkomen. |
| Herstel na onderbreking | Verbindingsverlies, sessieverloop en hervatten herstellen zonder dubbele uitvoering of verloren werk. |
| Gecontroleerde Rahul-context | Alleen expliciet gekozen, toegestane context wordt overgedragen. Intrekking werkt; voorstel en uitvoering blijven onderscheiden. |
| Begrensd resourceverbruik | Verzoeken, timers, geheugen en renderwerk blijven binnen vastgelegde budgetten, ook na herhaald verbergen, hervatten en opruimen. |

Ieder bewijs is gebonden aan de exacte ingang, eigenschap, bronhash en
kandidaatversie. Het register hergebruikt de bestaande artefact- en
uitvoeringscontrole: een zelf ingevuld groen veld of een geïmporteerd
bewijsbestand krijgt geen uitvoeringsgezag. Bewijs voor een eigenaar wordt
niet automatisch aan alle afgeleide ingangen toegekend. Ontbrekend bewijs
blijft `NOT_TESTED`; verlopen en geblokkeerde bewijzen behouden hun status.
Een ontbrekende inventaris blokkeert de kwalificatie.

De nieuwe meetlat bevat nu **313 × 7 = 2.191 bewijsverplichtingen**. Er zijn
**108 bronpreviews**, **205 ingangen zonder bronpreview** en **0 volledig
gekwalificeerde widgets** onder deze gezamenlijke norm. Dat laatste is een
bewijsstatus, geen uitspraak dat alle bestaande widgetfuncties ontbreken.
De vijftien nieuwe previews betreffen Cellier, Garderobe, Maison, Entourage,
Cercle, Hangar, Logboek, Mecenaat, Nalatenschap, Doelen, Medicijnen, Voeding,
Gedachten, Onderhoud en Loopbaan. Zij lezen expliciet geselecteerde velden
uit hun bestaande domeinpoorten en tonen maximaal drie items.

De zeven volledige, getypeerde domeinscenario's moeten nog per aansluiting
worden uitgevoerd en aan de bestaande bewijsuitvoerder worden gebonden.
De huidige bron-, herstel- en protocoltests vervangen die kwalificatie niet.
Het toevoegen van deze meetlat levert daarom geen nieuwe groene widgetclaims
op. Ook visuele acceptatie, toegankelijkheid en de overige bestaande
releasevoorwaarden blijven gelden.


### Uitrol van de resterende ingangen: bron- en identiteitsgrenzen

De uitbreiding van 34 naar 85 bronpreviews gebruikt dezelfde widgetruntime:
21 ledeningangen, 13 gezinsingangen, 12 zaakingangen en 5 kantooringangen
zijn toegevoegd. De oorspronkelijke 279 zijn daarmee **niet allemaal gereed**:
51 hebben nu een expliciete bronprojectie; 228 missen die nog. Ook deze
51 blijven onvolledig totdat de zeven gedragsbewijzen bestaan.

Zaak- en kantoorwidgets gebruiken de bestaande IdentityRuntime met hun eigen
tokensleutel. Ze vallen nooit terug op een ledentoken. De server bepaalt de
bevoegdheid; gewijzigde sessies blokkeren cache en late antwoorden. De widget
vermeldt de zakelijke of kantoorcontext naast de broninhoud. Gezinspoorten
ondersteunen de oorspronkelijke GET- en POST-contracten, zonder profieltoken
in de URL. DS Edge gebruikt deze service ook zonder een desktophost; de
Foundation-werkruimte mengt geen leden- of zaakwidgets door het gezin.

Zakgeld had een leesroute die vervallen weekgeld boekte. Dezelfde eigenaar
biedt nu binnen die route een expliciet, zuiver leesoverzicht. Een widget leest
de opgeslagen stand en meldt eventueel dat bijwerken nodig is; openen van
Zakgeld behoudt de oorspronkelijke boekingsfunctie. De widget verwerkt geen
geld op de achtergrond. Andere routes die tijdens lezen werkorders aanmaken
of gegevens opschonen krijgen niet automatisch een bronkoppeling.

Alle projecties kiezen vaste velden en maximaal drie regels. Ze sturen niets
naar Rahul en voeren geen domeinmutaties uit. Een app openen telt nog steeds
niet als bewijs voor directe bediening of behoud van onvoltooid werk.


### Vervolgronde op de 228: zestien bronpreviews

Elf ledeningangen (Tijdlijn, Sociaal, Reisbureau, Overheid, Festival-gast,
Sport, Mijn relaties, Lifestyle, LivingOS, Mijn post en Bewijsmap) en vijf
zaakingangen (Leverancier-service, Leverancier-aanvragen, Horeca-bezorg,
Redactie en Redactie-PDA) gebruiken nu hun bestaande leespoort.
De actuele stand is 101 bronpreviews en 212 resterende ingangen.

Samengestelde bronnen behouden hun onvolledigheidsmelding. Een ontbrekende
bewijsbron wordt niet als leeg, volledig overzicht gepresenteerd; bewijsstatus
en gelezenstatus blijven expliciet onderscheiden. Redactie gebruikt 409 voor
ontbrekende werkvormbevoegdheid: uitsluitend dat broncontract wordt naar
intrekking vertaald, zodat de bestaande widgetruntime oude inhoud wist.
Eigen redactieconcepten worden met een echte zaaksessie getest; artikelinhoud
wordt niet in de compacte projectie opgenomen. Geen van deze aansluitingen
levert automatisch volledige zevenledige kwalificatie op.


### Vervolgronde op de 212: werkoverzichten en persoonlijke lijsten

Zeven aanvullende previews brachten de toenmalige stand op 108 van 313 ingangen;
205 blijven zonder bronpreview. Wie betaalt wat toont de eigen groepen, Media
uitsluitend de namen van eigen lijsten, en Lab-fonds open voorstellen.
Payroll leest loonrunmetadata zonder bedragen of loonstroken te projecteren.
RTG ONE, Project Room en Decision Room gebruiken de bestaande kantoorpoort
met expliciet het RTG-huis, inclusief gedeelde gegevens; die grens staat ook
in de widget. De RTF-keuze van de volledige app is nog geen widgetvoorkeur.

De bestaande fondsleespoort ondersteunt voor de compacte preview nu
`overzicht: true`: opgeslagen gegevens lezen zonder startlocaties aan te
maken of gekoppelde onderzoeksstaat op te halen. De gewone fondsweergave en
schrijfhandelingen behouden hun bestaande gedrag. De bestaande Payroll-lijst
gebruikt de eigen leesfunctie zonder een ontbrekende collectie aan te maken.
Geen nieuwe geldstroom, media-afspeelfunctie of besluitbevoegdheid toegevoegd.
Volledige gedragskwalificatie blijft afzonderlijk vereist.


### Vervolgronde op de 185: kluismappen, onderhoud, werkopdrachten en zaakoverzichten

Tien bronpreviews toegevoegd: Memo, Scanner, Woningdossier, Wonen, Theater,
Commerce, OVControl, OVdienst, OVroutes en Sportclub. De stand is 138 van 313;
175 ontbreken nog. Volledige kwalificatie op de zeven eigenschappen blijft
per ingang afzonderlijk vereist: de teller volledig gekwalificeerd blijft 0.

De kluisprojectie leest uitsluitend de bestaande eigen appmap en maximaal
vier metadataregels, zonder bytes, delen, andere kluizen of automatische
prullenbakverwijdering. De drie mapkeuzes hebben afzonderlijke cache-identiteiten.
Wonen toont expliciet open woningonderhoud; Home Kit-demoapparaten worden
hiervoor niet aangemaakt. Theater gebruikt de bestaande werkplekkoppeling,
behoudt de ledenpoort en toont ontbrekende videos eerlijk. De verklaring
van een medewerker wordt niet als gemeten kijkgedrag gepresenteerd.
Retouren berekenen de bestaande vervalregel zonder een statusovergang,
betaalhandeling of opruimactie uit te voeren. OV toont de eigen opgeslagen
lijnen; Sportclub uitsluitend teammetadata, zonder trainers of spelers.
De bestaande genrepoorten blijven gelden, inclusief het wissen van oude
widgetinhoud bij een zakelijke 409 die dit broncontract als intrekking duidt.

Contextlabels werken nu ook voor persoonlijke widgets. Kluisdatums worden
met de bestaande taalcontext leesbaar weergegeven. Alle kaarten gebruiken
de gedeelde widgetruntime en het bestaande designsysteem; geen nieuwe
opslaglaag, notificatieroute of bevoegdheid toegevoegd.


## Vervolgronde: persoonlijke gewoonten en rust

Life en Rust krijgen een begrensde bronpreview. De stand is 140 van 313,
met 173 ontbrekende bronpreviews en 0 volledig gekwalificeerde widgets.
Life toont uitsluitend maximaal vier eigen, niet gestopte gewoonten en of
ze vandaag zijn gedaan. Redenen, daghistorie en prestatiereeksen blijven
buiten de preview. De context benoemt expliciet dit onderdeel van Life.
Rust toont de huidige stand en eindtijd. Een verlopen stand wordt in de
preview als uit weergegeven zonder de opgeslagen stand te wijzigen.
Persoonlijke notities gaan niet mee. Bestaande volledige applezingen en
mutaties behouden hun eigen contract; widgets kunnen geen eigenaar of
mutatie via invoer kiezen. Ongeldige bronvormen worden niet als leeg getoond.
Beide gebruiken de bestaande sessie, widgetruntime en DS-presentatie.
Directe domeinhandelingen en de overige kwalificatie-eisen zijn hiermee
niet als voltooid geregistreerd.

Validatie: 303 gerichte widget- en eigenaartests, 17 Experience-registertests
en 27 taaltests slagen. De mobiele proef met acht persoonlijke bronwidgets
slaagt in Chromium en WebKit. Dit is bewijs voor deze uitbreiding, geen
platformbrede productie- of visuele kwalificatie.


## Doorlopende aansluiting van achttien bronnen

De stand is nu **158/313 bronpreviews, 155 ontbrekend en 0 volledig
gekwalificeerd**. Aangesloten: Thuiswacht, Vitale check-in, Connect, Home,
Klankwerk, Handel, Gevoel, Geld & Later, Geven, Buurtruil, Klimaatfonds,
Navigatie, Marketing, Boardroom, Clips, Browser, Bank en Gereedschap.

De nieuwe lezingen gebruiken de bestaande eigenaar en sessiepoort. Ze maken
geen lege broncollecties, demoapparaten, akkoord of transacties aan. Ze
versturen geen alarm, voeren geen scene uit en publiceren geen inhoud.
Beschadigde opslag wordt niet als een succesvol leeg overzicht weergegeven.

- Wachten en timers tonen opgeslagen instellingen met de grens dat een
  verstreken tijd geen bezorgde melding bewijst.
- Connect toont feiten uit het eigen leerdossier, geen beoordeling. Home toont
  uitsluitend opgeslagen scenes. Klankwerk en Clips tonen eigen metadata,
  zonder media, noten, posters of beschikbaarheidsclaim voor toestelbestanden.
- Handel hergebruikt de koper-, gunnings- en genrepoort. Marketing behoudt de
  managerpoort en laat conceptteksten, ontvangers en uitvoeringsdiensten weg.
- Gevoel vraagt opnieuw toestemming en weigert met 403 na intrekking. Alleen
  het eigen gevoel van vandaag wordt opgehaald; geen notitie of historie.
  Geld & Later leest de bestaande spaardoelen zonder zakgeld te boeken.
- Geven en Buurtruil lezen de eigen plannen en aanbiedingen. Klimaatfonds
  toont actieve duurzaamheidsprojecten uit open steden; geen gifttoezegging.
- Navigatie toont gekozen kaartgebieden, ook verdwenen keuzes, zonder een
  serverpakket te verwarren met een kaartdownload op het toestel.
- Boardroom toont opgeslagen eigen functievoorkeuren met bestaande
  platform- en werkgeversbeperkingen. Bank toont rekeningmetadata zonder
  saldo, IBAN of stilzwijgende instemming; een gesloten bank blijft benoemd.
- Browser leest alleen gepubliceerde RTG-sites, zonder bezoektellers bij te
  werken. Gereedschap leest eigen timers en ingeschakelde wekkers.

De Edge-kiezer gebruikt nu het broncontract voor de scheiding tussen
leden- en gezinswidgets, niet de wereldnaam. Een ledenbron in Foundation is
daardoor vanuit de ledenwerkruimte bereikbaar; een gezinswerkruimte krijgt
er geen ledenrechten bij. De bestaande lifecycle, focusbescherming,
verversing en sessiegebonden cache gelden ook voor deze bronnen.

Dit is een uitbreiding van de leesprojecties. Directe domeinhandelingen,
volledige werkcontinuiteit, gecontroleerde Rahul-context en gemeten
resourcebudgetten blijven afzonderlijke bewijseisen. Geen aantallen omzetten
in een claim dat alle widgets of alle zeven eigenschappen zijn afgebouwd.


Validatie van deze aansluiting: 385 widget- en eigenaartests geslaagd in de
brede gerichte ronde; na toevoeging van Bank en Gereedschap slagen 198
bron-, route-, herstel-, kwalificatie- en klokproeven en afzonderlijk 32
bank-/routeproeven. Deze overlappende rondes worden niet bij elkaar opgeteld.
De eindronde bevat 36 geslaagde proeven voor de twee mobiele gebruikersstromen,
het Experience-register en de Marketingroutes; beide mobiele stromen slagen
ook in WebKit. De ledenstroom controleert twintig widgets, de gezinsstroom
controleert de eigen rechten en het gesloten gevoelsdagboek. Geen skips.
De productiebuild en 27 taalproeven slagen; de volledige 114-talenvrijgave
blijft onwaar.

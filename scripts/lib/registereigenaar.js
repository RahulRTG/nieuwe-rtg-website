/* WIE BEZIT DIT REGISTER?

   DE AANLEIDING IS EEN FOUT VAN 13 SEPTEMBER 2026. Er kwam een nieuwe meter bij
   die zijn uitslag naar BEREIK.json schreef. Dat bestand bestond al sinds
   652f76b2 en is het SCHERMBEREIK-register: "schermen zonder zichtbare klikroute
   vanaf /apps/app.html, mag alleen krimpen", gelezen door test/bereikbaar.test.js
   en genoemd in scripts/check.js. Het werd stil overschreven -- de nieuwe inhoud
   was geldige JSON, alleen over iets anders.

   NIETS HIELD DAT TEGEN, en dat is het gat dat dit bestand dicht doet.
   scripts/versheid.js kent de lijst registers en scripts/lib/metingen.js kent hun
   ratels, maar geen van beide vraagt WIE er schrijft. En de scan die er wel op
   lijkt (`schrijvers()` in test/versheidsdekking.test.js) vindt VERMELDINGEN en
   geen schrijfacties: hij telt ook elke lezer mee, en hij mist elk register dat
   met de hand wordt onderhouden. BEREIK.json is allebei -- geen enkel script
   schrijft hem programmatisch.

   TWEE DINGEN, EN ZE ZIJN MET OPZET GESCHEIDEN

     EIGENAAR   een VERKLARING: wie bezit dit register? Een besluit van een mens,
                zoals WETTEN.json en scripts/lib/ijking.js dat ook zijn.
     detecteer  een MEETING: welk script schrijft aantoonbaar naar een register?

   De toets legt die twee naast elkaar. Schrijft een script naar een register dat
   iemand anders bezit, dan is dat rood -- ongeacht of het bestand er al stond.

   DE DETECTIE IS EEN ONDERGRENS, en dat hoort hier te staan (LAT.md regel 13).
   Zij vindt `writeFileSync` met een doel dat als letterlijke artefactnaam in de
   aanroep staat of via een `const`, `let` of `var` in hetzelfde bestand te
   herleiden is. Een script dat zijn pad over drie regels opbouwt of via een
   helper schrijft, valt erbuiten.

   HET BEREIK IS .json EN .md, en dat is een uitbreiding van 16 september 2026.
   Afgeleide waarheid woont in dit huis in twee bestandssoorten: ARCHITECTUUR.md,
   BEWIJS.md en FUNCTIES.md worden net zo goed gegenereerd als DEKKING.json. Bij
   de samenvoeging met main van 15 september waren 5 van de 19 conflicten precies
   zulke documenten, en ze vielen buiten elk eigenaarsysteem omdat
   `wortelregisters()` op .json filtert. Gemeten: 25 van de 137 wortelregisters hebben zo'n herleidbare
   schrijver. Daarom is de VERKLARING leidend en de detectie de controle erop --
   niet andersom.

   WAT ONBEKEND BETEKENT. Een register dat hier niet staat, heeft geen verklaarde
   eigenaar. Dat is een open post en geen fout: niemand heeft het opgeschreven, en
   het getal hoort te dalen doordat er eigenaren bijkomen. test/registereigenaar.test.js
   houdt die vloer vast. */
'use strict';
const fs = require('fs');
const path = require('path');
const { zonderCommentaar } = require('./bron');

const WORTEL = path.join(__dirname, '..', '..');

/* De verklaarde eigenaren. `schrijver` is een scriptpad; `handmatig` betekent dat
   er geen programma is en dat een mens of een keuring hem onderhoudt -- dan hoort
   er een LEZER bij te staan, want een register dat niemand leest is geen register. */
const EIGENAAR = {
  'docs/widget-inventaris.json': { soort: 'FRAGMENTEN', schrijver: 'scripts/widget-afbouw.js',
    waarom: 'De historische onderzoeksnulmeting is bron; alleen het afbouwfragment wordt door widget-afbouw.js geschreven. De bestaande widget-afbouwtoets bewaakt het behoud van alle historische velden en de reproduceerbaarheid van dat fragment.' },
  'WIDGETS-BOUWSTATUS.md': { soort: 'BRON',
    waarom: 'Handgeschreven begrenzing van de widgetimplementatie en haar open kwalificatie; geen gegenereerd meetrapport of bewijs van volledige voltooiing.' },
  'WIDGETWERKPLEKKEN.md': { soort: 'BRON',
    waarom: 'Handgeschreven widgetbouwplan met oorspronkelijke onderzoeksbaseline en scope; een generator mag die oorspronkelijke opdracht niet herschrijven.' },
  /* Vier verklaringen van 18 oktober 2026, elk nagelopen in de bron en geen
     daarvan uit detecteer() overgenomen. */
  'ENVELOP.json': { schrijver: 'scripts/envelopvelden.js',
    waarom: 'Twee meters delen dit register met opzet en zonder elkaar te overschrijven: scripts/envelopvelden.js ' +
      'schrijft veldenZonderHuis en envelopVelden, scripts/actorvormen.js schrijft actorVormen (met ' +
      'actorDuplicaten en actorSessies onder gemeten), en allebei lezen ze eerst het bestaande bestand en ' +
      'zetten alleen hun eigen velden erin (stand(nu, oud)). Het register is het ene envelopregister dat ' +
      'TAKEN.md 4.71 en 4.72 noemen; twee bestanden zouden de lezer (scripts/samenhang.js) twee waarheden geven.' },
  'BELOFTE.json': { handmatig: true, lezer: 'scripts/belofte.js',
    waarom: 'De toezeggingen zelf, met de hand bijgehouden ("Bewerk BELOFTE.json, niet dit bestand" staat boven ' +
      'de afdruk BELOFTE.md); scripts/belofte.js kijkt per belofte na of de dekking bestaat en schrijft de afdruk.' },
  'SLO.json': { handmatig: true, lezer: 'scripts/slo.js',
    waarom: 'De servicedoelen als gegevens, met de hand vastgesteld; scripts/slo.js drukt ze af in SLO.md en ' +
      'server/kern/command/slo.js leest ze als norm. Een generator zou hier een besluit genereren.' },
  'CODECREDENTIALS.json': { handmatig: true, lezer: 'scripts/codecredentials.js',
    waarom: 'De inventaris van alle code-deuren (schema 1, per deur status en classificatie), met de hand ' +
      'bijgehouden na de productie-audit; scripts/codecredentials.js leest hem als releasepoort en schrijft nooit.' },
  /* LibraryOS en de RTG Loop Fabric (#502, 6 oktober 2026). Die tak bracht
     acht gegenereerde registers en tien handgeschreven documenten mee zonder
     te zeggen wie ze schrijft; bij de samenvoeging van alle open PR's stonden
     ze daardoor alle achttien op ONBESLIST. De schrijvers zijn hier niet
     geraden: elk script staat als `writeFileSync` op dit bestand in zijn bron,
     en de --controle-stand ervan houdt het register tegen een verse meting. */
  /* Vier registers uit de samenvoeging van #542, elk met zijn eigen meter. */
  'GEMEENSCHAPSPROEF.json': { schrijver: 'scripts/gemeenschapsproef.js',
    waarom: 'De gemeenschapsproef van FoundationOS (#558): npm run gemeenschapsproef:vast meet de keten en legt hem vast.' },
  'GROEPVORM.json': { schrijver: 'scripts/groepvorm.js',
    waarom: 'Een afdruk van de groepsvormen uit de code; npm run groepvorm:vast herschrijft hem.' },
  'ROMEPROEF.json': { schrijver: 'scripts/romeproef.js',
    waarom: 'De Rome-keten door alle vier de werelden (#561); npm run romeproef:vast meet en legt vast.' },
  'SCHILHERSTART.json': { schrijver: 'scripts/schilherstart.js',
    waarom: 'Hoeveel van de schil bij een tik opnieuw opstart (#586, WERKRUIMTE.md par. 12); gemeten in een browser.' },
  'LOOP-FABRIC-COVERAGE.json': { schrijver: 'scripts/loop-fabric-coverage.js',
    waarom: 'npm run loopfabric:coverage schrijft het; test/loop-fabric-coverage.test.js eist dat het reproduceerbaar is.' },
  'LOOP-FABRIC-EXECUTION-MATRIX.json': { schrijver: 'scripts/loop-fabric-execution.js',
    waarom: 'npm run loopfabric:execution schrijft het; test/loop-fabric-execution.test.js eist dat het reproduceerbaar is.' },
  'LOOP-FABRIC-SOURCE-FLOWS.json': { schrijver: 'scripts/loop-fabric-source-flows.js',
    waarom: 'npm run loopfabric:flows schrijft het; --controle houdt het tegen de bron.' },
  'LOOP-FABRIC-DECISION-DOSSIERS.json': { schrijver: 'scripts/loop-fabric-decisions.js',
    waarom: 'npm run loopfabric:decisions schrijft het samen met RTG-LOOP-FABRIC-DECISION-DOSSIERS.md.' },
  'RTG-LOOP-FABRIC-DECISION-DOSSIERS.md': { schrijver: 'scripts/loop-fabric-decisions.js',
    waarom: 'de leesbare vorm van LOOP-FABRIC-DECISION-DOSSIERS.json, uit dezelfde ronde.' },
  'LOOP-FABRIC-UNLOCK-ROADMAP.json': { schrijver: 'scripts/loop-fabric-unlock.js',
    waarom: 'npm run loopfabric:unlock schrijft het samen met RTG-LOOP-FABRIC-BLOCKER-REDUCTION.md.' },
  'RTG-LOOP-FABRIC-BLOCKER-REDUCTION.md': { schrijver: 'scripts/loop-fabric-unlock.js',
    waarom: 'de leesbare vorm van LOOP-FABRIC-UNLOCK-ROADMAP.json; test/loop-fabric-unlock.test.js vergelijkt hem byte voor byte.' },
  'RTG-LEARNING-CONSTITUTION.json': { schrijver: 'scripts/loop-fabric-constitution.js',
    waarom: 'npm run loopfabric:constitution schrijft het; test/loop-fabric-constitution.test.js houdt het tegen de bron.' },
  /* Twee registers die elk op hun eigen tak net onder de vloer van toets 4
     vielen en samen eroverheen gingen: de contextmeting van Fase 2 (#482) en
     het Trust & Evidence-manifest (#447). Beide schrijven ze zelf. */
  'CONTEXTDOORGIFTE.json': { schrijver: 'scripts/contextdoorgifte.js',
    waarom: 'npm run contextdoorgifte schrijft het (met de ratel onder `ratel`); test/contextdoorgifte-server.test.js houdt een deelronde ertegen.' },
  'TRUST_EVIDENCE_PLANE.json': { schrijver: 'scripts/trust-evidence-plane.js',
    waarom: 'npm run trust:manifest schrijft het; keuringsregel 74 (scripts/check.js) eist dat het bij de uitvoerbare kern hoort.' },
  'SECURITYOS.json': { schrijver: 'scripts/securityos.js',
    waarom: 'npm run securityos:inventaris schrijft hem en --controle vergelijkt hem byte voor byte met een verse inventaris; ' +
      'het pad loopt daar via een hulpfunctie, dus de detectie ziet de schrijver niet' },
  'CRYPTOGRAFIE.json': { schrijver: 'scripts/cryptografie.js',
    waarom: 'npm run cryptografie schrijft het uit de bron en scripts/lib/cryptografie-indeling.js; keuringsregel 79 (scripts/check.js) eist dat het gelijkloopt en dat elk gebruik een regel in die indeling heeft.' },
  'TOEZEGKLASSEN.json': { handmatig: true, lezer: 'scripts/lib/toezegklassen.js',
    waarom: 'Handgeschreven besluitbestand van de inventaris (AFBOUWPROGRAMMA.md): afgewezen en extern zijn een oordeel en geen markering. scripts/lib/toezegklassen.js leest het en schrijft het niet; test/toezegklassen.test.js houdt elk citaat tegen zijn document.' },
  'ONTWERPSYSTEEM.md': { soort: 'BRON', waarom: 'Handgeschreven eigenaarsbesluit en architectuur van het RTG Design System (19 oktober 2026); scripts/ontwerpsysteem.js en test/ontwerpsysteem.test.js leveren het bewijs.' },
  'SYSTEEMWETTEN.md': { soort: 'BRON', waarom: 'Handgeschreven technische nulmeting en architectuur van het gedeelde systeemwetten-fundament (gezag, frictie, droogloop, idempotentie, zegelketen); test/systeemwetten-fundament.test.js levert het uitvoerbare bewijs.' },
  'TRAVELOS-MIGRATIE.md': { soort: 'BRON', waarom: 'Handgeschreven werkdossier van de TravelOS-migratie (nulmeting, batches, open punten); de browsertoetsen per scherm leveren het bewijs.' },
  'KOPPELPOORT.md': { soort: 'BRON', waarom: 'Handgeschreven architectuur- en partnerplan voor externe ontwikkelaars (OAuth 2.1 + PKCE, capabilities, 0% commissie); goedgekeurd als bronplan in PR #801.' },
  'WIDGETWERKPLEKKEN.md': { soort: 'BRON', waarom: 'Handgeschreven bouwplan en nulmeting van de widgetwerkplekken; de uitvoering staat in WIDGETS-BOUWSTATUS.md.' },
  'WIDGETS-BOUWSTATUS.md': { soort: 'BRON', waarom: 'Handgeschreven voortgang van de widgetwerkplekken met de nog open eisen; een generator kent die status niet.' },
  'OPEN-PLANNEN.md': { soort: 'BRON', waarom: 'Handgeschreven hoofdindex van nog niet uitgevoerde plannen in de repository; de gelinkte bronbestanden worden bewaakt door test/adressen.test.js.' },
  'TRAVELOS-UITVOERING.md': { soort: 'BRON', waarom: 'Handgeschreven uitvoeringsbijlage bij REIZEN.md en TRAVELCOMMERCE.md met contractgrenzen en open kwalificatiepunten; geen generator schrijft dit document en het vervangt geen uitvoeringsbewijs.' },
  'ONTWERPSTANDAARD-METING.md': { soort: 'BRON', waarom: 'Handgeschreven meetverslag van website tegenover app (#585), op een genoemde commit; verandert geen code.' },
  'TRAVELOS-SPATIAL-VERTICAL-SLICE.md': { soort: 'BRON',
    waarom: 'Handgeschreven implementatiepassport voor de eerste TravelOS Spatial-proef; het beschrijft een voorstel en bestaand bronbewijs, geen generator schrijft dit document.' },
  'LIBRARYOS.md': { soort: 'BRON', waarom: 'Handgeschreven ontwerp van LibraryOS (#502); de kernel- en HTTP-toetsen leveren het bewijs.' },
  'LIBRARYOS-RESULTAAT.md': { soort: 'BRON', waarom: 'Handgeschreven opleververslag van LibraryOS (#502).' },
  'GEMEENSCHAP.md': { soort: 'BRON', waarom: 'Handgeschreven richtingsdocument van FoundationOS als Human & Social Infrastructure.' },
  'MARKETING.md': { soort: 'BRON', waarom: 'Handgeschreven richtingsdocument voor een marketingteam per zaak in WorkOS (#764); verandert geen code.' },
  'GEMEENSCHAP-FASE0.md': { soort: 'BRON', waarom: 'Handgeschreven uitkomst van fase 0 van FoundationOS; de meting eronder is GROEPVORM.json.' },
  'LIBRARYOS-STUDIO-READER.md': { soort: 'BRON', waarom: 'Handgeschreven ontwerp van Studio en de private Reader (#502).' },
  'LIBRARYOS-STUDIO-READER-RESULTAAT.md': { soort: 'BRON', waarom: 'Handgeschreven opleververslag van Studio en Reader (#502).' },
  'RTG-LEARNING-LOOPS-ARCHITECTUURONDERZOEK.md': { soort: 'BRON', waarom: 'Handgeschreven architectuuronderzoek naar de leerlussen (#502).' },
  'RTG-LOOP-FABRIC-CODEBASE-COVERAGE.md': { soort: 'BRON', waarom: 'Handgeschreven toelichting bij LOOP-FABRIC-COVERAGE.json (#502); geen script schrijft dit document.' },
  'RTG-LOOP-FABRIC-EXECUTION-MATRIX.md': { soort: 'BRON', waarom: 'Handgeschreven toelichting bij LOOP-FABRIC-EXECUTION-MATRIX.json (#502); geen script schrijft dit document.' },
  'RTG-LOOP-FABRIC-COMPLETION.md': { soort: 'BRON', waarom: 'Handgeschreven afbouwverslag van de Loop Fabric (#502).' },
  'RTG-LOOP-FABRIC-FINAL-AFBOUW.md': { soort: 'BRON', waarom: 'Handgeschreven eindverslag van de Loop Fabric-afbouw (#502).' },
  'RTG-LOOP-FABRIC-VERTICAL-SLICE.md': { soort: 'BRON', waarom: 'Handgeschreven beschrijving van de verticale slice (#502).' },
  'MENSGROND.json': { schrijver: 'scripts/mensgrond.js',
    waarom: 'De gesloten lijst mensgronden woont in scripts/lib/mensgrond.js; deze meter legt hem naast de effecten, de bodem, de mandaatgrammatica en de herstelregisters, en is de enige schrijver.' },
  /* Verklaard op 22 december 2026. Tot de proefdraai van de Slotsuite schreef
     scripts/slotsuite.js dit bestand zelf in de wortel, en detecteer() vond
     die schrijver. Sindsdien landt het rapport in de map van de ronde, buiten
     de repository, zodat een ronde de werkboom niet vuil achterlaat; het
     bestand in de wortel is het geheugen dat de volgende ronde terugleest, en
     komt er alleen als een mens het rapport van een ronde daar neerzet en
     vastlegt. De inhoud blijft dus van de Slotsuite, maar een meting van de
     bron ziet de schrijver niet meer: vandaar verklaard en niet gemeten. */
  'RAPPORT-SLOTSUITE.md': { schrijver: 'scripts/slotsuite.js',
    waarom: 'Het rapport van een ronde van de Slotsuite (schrijfRapport), door een mens uit de map van de ronde in de repository gezet als geheugen voor de volgende ronde; scripts/slotsuite.js schrijft de inhoud en leest hem terug (GEHEUGEN), maar schrijft niet meer in de werkboom.' },
  /* Uit ONVERKLAARDE_BOTSING gehaald op 28 september 2026, toen een verse
     outputproef voor het eerst een instrument in zijn stempel droeg. De reden
     staat in de kop van scripts/outputband.js zelf en is hier niet verzonnen. */
  'OUTPUTPROEF.json': { schrijver: 'scripts/outputproef.js',
    waarom: 'outputband.js is "GEEN TWEEDE METING": de selectie (kiesKandidaten) en de meting (meetEen) komen allebei uit outputproef.js; de band bepaalt alleen wie wat wanneer meet en houdt EEN schrijver op het register. De meetronde draait outputproef.js, en die zet zich in de stempel.' },
  'DPIA-GEZIN.md': { soort: 'BRON',
    waarom: 'Handmatig opgestelde DPIA voor de gezinslaag van FoundationOS (5 oktober 2026); de weging is een voorstel en de vaststelling is mensenwerk. Het bewijs staat in test/gezinseigenaar.test.js.' },
  'KETENS.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden norm en bereik van operationele ketens; scripts/operationeel.js verzamelt vers uitvoerbaar bewijs en bewaart onbekende grenzen.' },
  'DESKTOP-STANDAARD.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden contract voor de goedgekeurde desktop- en mobiele compositie; desktop-audit en de wereld- en fototoetsen leveren het uitvoerbare bewijs.' },
  'SALOON.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden implementatie- en bereikbeschrijving van Saloon; bron-, integratie- en schermtests leveren het afzonderlijke bewijs.' },
  /* Twee registers uit de afbouw van APPWERKT (24 september 2026). Beide zijn
     een bron voor een bewijs en worden via versheid() gelezen, dus hun eigenaar
     staat hier en niet alleen in de detectie. */
  'LUSPROEF.json': { schrijver: 'scripts/lusproef.js',
    waarom: 'lusproef.js --vastleggen schrijft het na een volledige keten tegen een wegwerpserver; APPWERKT leest het als bron voor voltooibaar van Ontdekken (scripts/lib/appcontract.js).' },
  'VOLTOOIPROEF.json': { schrijver: 'scripts/voltooiproef.js',
    waarom: 'voltooiproef.js --vastleggen schrijft het na alle scenario\'s in de testwereld (wegwerpdata, postvanger, herstart en crash); APPWERKT leest het als bron voor voltooibaar, persistent en herstelbaar (scripts/lib/appcontract.js).' },
  'CONCIERGEPROEF.json': { schrijver: 'scripts/conciergeproef.js',
    waarom: 'conciergeproef.js --vastleggen schrijft het na een volledige lus tegen een wegwerpserver; APPWERKT leest het als bron voor voltooibaar van het Privékantoor (scripts/lib/appcontract.js).' },
  'LIEGRONDE.json': { schrijver: 'scripts/liegronde.js',
    waarom: 'liegronde.js --vastleggen schrijft het na een browserronde met de liegpoort over elke rij van MAPPEN; APPWERKT leest het als bron voor waarheidsgetrouw (ALGEMEEN in scripts/lib/appcontract.js).' },
  'BEVOEGD.json': { schrijver: 'scripts/bevoegdronde.js',
    waarom: 'bevoegdronde.js --vastleggen stelt de ledenrijen samen uit IDOR.json en ROLPROEF.json en loopt een kruisproef over de gezinsschermen; APPWERKT leest het als bron voor bevoegd (ALGEMEEN in scripts/lib/appcontract.js).' },
  'WORLD-DESKTOP.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden ontwerp- en bereikbeschrijving van de desktopwerelden; uitvoerbare toetsen leveren het afzonderlijke bewijs.' },
  'WEBSITE-STORYLINE.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden ontwerp en inhoudelijke grenzen van de publieke websites; geen automatisch gegenereerde meting.' },
  /* De taalproef schrijft alle drie rapporten via dezelfde begrensde namenlijst,
     pas na geslaagde tests en een vergelijking van de bronafdrukken. De lexicale
     schrijverscan kan die dynamische writeFileSync niet tot een naam herleiden. */
  'LANGUAGECAPABILITY.json': { schrijver: 'scripts/language-proof.js',
    waarom: 'language-proof.js schrijft de namenlijst pas na browserbewijs; --check weigert afwijkende bronafdrukken. Dit is werkboombewijs, geen productieattest.' },
  'MEANINGPARITY.json': { schrijver: 'scripts/language-proof.js',
    waarom: 'language-proof.js schrijft de namenlijst pas na geslaagde betekenisproeven; --check bewaakt de bronafdrukken en de gemeten reikwijdte blijft expliciet.' },
  'LANGUAGEFAILOVER.json': { schrijver: 'scripts/language-proof.js',
    waarom: 'language-proof.js schrijft de namenlijst pas na de geisoleerde HTTP-uitvalproef; --check bewaakt de bronafdrukken. Dit simuleert geen productiebewijs.' },
  'WORLD-HOMES.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden ontwerp- en implementatienotitie voor de drie goedgekeurde homes, met de daadwerkelijk uitgevoerde proeven en hun grenzen.' },
  'LANGUAGE.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden architectuur- en bereikbeschrijving; de drie taalrapporten dragen het afzonderlijke uitvoerbare bewijs.' },
  'VRIJHEID.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (RTG Vrijheid: tijd, rust, vrijheid en eerlijkheid); de machineleesbare lusstand staat in server/kern/vrijheid/lus.js en wordt door test/vrijheid-lus.test.js tegen de boom gehouden, er is geen generator die het schrijft.' },
  'CONCIERGE.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (de conciërgelus rond één wens); de tellingen erin zijn met de hand gedaan en dragen de graad vermoed, er is geen generator die het schrijft.' },
  'WORLDNETWORK.md': { soort: 'BRON',
    waarom: 'Handmatig beschreven contract, architectuur en grenzen van World Network; de uitvoerbare netwerk- en praktijkproeven leveren afzonderlijk bewijs, geen generator schrijft dit document.' },
  'TOESTEL.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (AI op het toestel van het lid); de gerepareerde herkomst staat in test/ai-herkomst.test.js, er is geen generator die het schrijft.' },
  'RELEASEKANDIDAAT.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven blocker-matrix voor de release candidate V1 met de besluiten van de eigenaar; de getallen erin zijn met de hand uit productie-status, golive en de releasepoort overgenomen, er is geen generator die het schrijft.' },
  'RTG-V1-RELEASE-READINESS-AUDIT.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven release-readiness-audit met de remediatiestatus per bevinding; de getallen erin zijn met de hand uit toetsen, poorten en de onafhankelijke herkeuring overgenomen, er is geen generator die het schrijft.' },
  'AUTHORITY.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (RTG Authority Engine); de bronverwijzingen zijn met de hand nagelopen, er is geen generator die het schrijft.' },
  'BENOEMING.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (RTFoundation Roles & Governance 2.0); de bronverwijzingen erin zijn met de hand nagelopen, er is geen generator die het schrijft.' },
  'POLITIEK.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (DemocratieOS en de partij); de bronverwijzingen erin zijn met de hand nagelopen, er is geen generator die het schrijft.' },
  'ACADEMY.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtings- en bouwdocument (RTG Academy, het leerhuis); de blokkades erin worden door test/leerhuis-lus.test.js tegen scripts/leerhuisproef.js gehouden, er is geen generator die het schrijft.' },
  'PERSONEEL.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (de werkervaring van RTG, van eigenaar tot kantine); de bronverwijzingen erin zijn met de hand nagelopen, er is geen generator die het schrijft.' },
  'DESKTOP-STANDAARD.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven ontwerpstandaard (de ene desktopindeling); scripts/desktop-audit.js meet de schermen ertegen, er is geen generator die het schrijft.' },
  'BEWIJSLUS.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (de terugweg van productie naar bewijs); de namen en bronverwijzingen erin zijn met de hand gemeten, er is geen generator die het schrijft.' },
  'CIVILIS.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven besluit van de eigenaar (18 oktober 2026, RTG als universele infrastructuur); er is geen generator die het schrijft.' },
  'CIVILIS-UITVOERING.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven traceerbare uitvoeringsaudit en ketenarchitectuur voor CIVILIS; de afzonderlijke tests en registers leveren het uitvoerbare bewijs, er is geen generator die dit document schrijft.' },
  'PERSONALOS.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven architectuur- en afbouwdocument voor de persoonlijke compositielaag; de PersonalOS-, Authority- en browserproeven leveren het afzonderlijke bewijs, er is geen generator die dit document schrijft.' },
  'CONSOLIDATIE.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven besluit van de eigenaar (12 oktober 2026, het opruimen van RTG); er is geen generator die het schrijft.' },
  'AGENTS.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven projectregels voor elke agent (Codex leest dit rechtstreeks, Claude Code via CLAUDE.md); de blokken komen woordelijk uit de oude CLAUDE.md en test/agentinstructies.test.js houdt vast dat er geen verdween, er is geen generator die het schrijft.' },
  'CLAUDE.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven ingang voor Claude Code die AGENTS.md importeert; sinds ARCHITECTOPDRACHT.md fase 1 draagt hij geen getalmerktekens meer (die staan in DOCUMENTENKAART.md), er is geen generator die het schrijft.' },
  'ARCHITECTOPDRACHT.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven uitvoeringsopdracht voor de Architect (CODE.md par. 8, besluiten 5 en 6); de getallen erin zijn met de hand gemeten op 6 oktober 2026, er is geen generator die het schrijft.' },
  'NAVIGATIE.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven richtingsdocument (de plaats-these boven PLAATS.md en KAARTEN.md); de bronverwijzingen en de nulmeting van par. 6.2 zijn met de hand in de code gelezen, er is geen generator die het schrijft.' },
  /* De nulmeting van de universele bodem (SAMENLEVING.md par. 11). De meting is
     afgeleid; de indeling van functies in werkwoorden is een VERKLARING in
     scripts/lib/onvervreemdbaar-verklaring.js en nog door geen mens afgetekend. */
  'ONVERVREEMDBAAR.json': { schrijver: 'scripts/onvervreemdbaar.js' },
  /* De gast als twee mensen (SAMENLEVING.md par. 11.4, stap 5). */
  'GASTSPLITSING.json': { schrijver: 'scripts/gastsplitsing.js' },
  /* Geen commerciele druk binnen de bodem (SAMENLEVING.md par. 6, eis 5). */
  'BODEMDRUK.json': { schrijver: 'scripts/bodemdruk.js' },
  'SAMENLEVING.md': { soort: 'BRON',
    waarom: 'Handmatig geschreven grondwet (de universele bodem en SAM-01 t/m 07); de meetgetallen erin komen uit ONVERVREEMDBAAR.json en zijn met de hand overgenomen, er is geen generator die het schrijft.' },
  'LANGUAGE-AUDIT.md': { soort: 'BRON',
    waarom: 'Handmatig beoordeelde bevindingen en resterende taalgrenzen; geen automatisch gegenereerd register.' },
  'ZERO.md': { soort: 'BRON',
    waarom: 'de grondwet van het Zero-Debt-programma: besluiten en de ontleding van golf 0, met de hand geschreven; ' +
      'de getallen erin zijn een gedateerde nulmeting en geen register' },
  /* De aanleiding zelf. Er is geen schrijvend script: de lijst wordt met de hand
     onderhouden en mag alleen krimpen. */
  /* De consolidatieronde van 23 september 2026: de meting (welke schermen
     roepen dezelfde paden aan) en het besluit (wie is eigenaar per capability)
     zijn twee bestanden, en alleen de eerste heeft een schrijver. */
  'SCHERMFUNCTIE.json': { schrijver: 'scripts/schermfunctie.js' },
  'EXPERIENCEWERKT.json': { schrijver: 'scripts/experience-coverage.js' },
  'APPWERKT.json': { schrijver: 'scripts/appwerkt.js',
    waarom: 'scripts/appwerkt.js bezit en schrijft de volledige browsermeting. scripts/appwerkt-samenstellen.js ' +
      'ververst uitsluitend de bewijshelften uit reeds bestaande, verse registers en bewaart de echte browserwaarneming; ' +
      'beide gebruiken hetzelfde contract en hetzelfde register zodat er geen tweede APPWERKT-waarheid ontstaat.' },
  'SCHERMEIGENAAR.json': { handmatig: true, lezer: 'test/schermeigenaar.test.js',
    waarom: 'het eigenaarsregister is een BESLUIT per capability en per overlappend paar; de toets houdt het ' +
      'tegen een verse meting van scripts/schermfunctie.js, en wie het uit die meting genereert laat de toets ' +
      'met zichzelf vergelijken' },
  'RELEASEKETEN.md': { handmatig: true, lezer: 'test/releaseketenwacht.test.js',
    waarom: 'voorstel voor de releaseketen (A-P0-01); het document is een besluit en geen meting, en de toets leest ' +
      'het workflow waar het over gaat' },
  'BANKINGOS.md': { soort: 'BRON',
    waarom: 'met de hand geschreven: de regels van BankingOS en wat er van een volledige bank wel en niet is' },
  'AUDITOPSLAG.md': { handmatig: true, lezer: 'test/auditopslag-pg.test.js',
    waarom: 'legt de PG-stand van de auditopslag vast (A-P1-05); een besluit en geen meting, en de toets leest het document' },
  'AUDITBOEK.md': { handmatig: true, lezer: 'test/auditboek.pg.test.js',
    waarom: 'legt het PostgreSQL-auditboek en zijn externe verankering vast; een besluit en geen meting, en de toets ' +
      'eist dat elk gebeurtenistype van de gesloten lijst in het document staat' },
  'BEREIK.json': { handmatig: true, lezer: 'test/bereikbaar.test.js',
    waarom: 'schuldlijst van schermen zonder klikroute; wordt met de hand bijgehouden en mag alleen krimpen. ' +
      'Precies daarom kon een nieuw script hem stil overschrijven zonder dat een schrijverscan iets zag.' },
  /* De 9+-investeerdersronde (7 december 2026). Het baselinebestand en de twee
     begeleidende documenten zijn besluiten en werkhypothesen, geen door de
     bouw afleidbare metingen. scripts/9plus.js leest het JSON-dossier en
     controleert de vorm en de bewijsverwijzingen; het schrijft niets terug.
     EXECUTION_MAP staat hier apart als echte projectie met een generator. */
  '9PLUS-BASELINE.json': { handmatig: true, lezer: 'scripts/9plus.js',
    waarom: 'Bestuurlijk 9+-programma- en risicodossier met expliciete IN UITVOERING-statussen; ' +
      'scripts/9plus.js leest en valideert de domeinen en bewijsverwijzingen, maar genereert geen score.' },
  'BANKINGOS.md': { soort: 'BRON',
    waarom: 'met de hand geschreven: de regels van BankingOS en wat er van een volledige bank wel en niet is' },
  'PLAN-9PLUS-RTG-2026-12-07.md': { soort: 'BRON',
    waarom: 'Handgeschreven plan voor investeerders- en partnergereedheid; het beschrijft doelen en gates, ' +
      'en wordt niet door een generator samengesteld.' },
  'WAARDERING-INVESTEERDERS-2026-12-07.md': { soort: 'BRON',
    waarom: 'Handgeschreven indicatieve waardering met expliciete beperkingen; de bedragen zijn een menselijk ' +
      'oordeel en geen reproduceerbare runtime-meting.' },
  'EXECUTION_MAP.json': { schrijver: 'scripts/executionmap.js',
    waarom: 'De capability-kaart is een projectie van ROUTEBRON, IDEMPROEF, beleid, VERTROUWEN en de gezagsnoemer; ' +
      'scripts/executionmap.js compileert haar en test/executionmap.test.js bewaakt byte-voor-byte herbouw.' },

  /* De internationale laag. Beide hebben een eigen ratel (scripts/lib/metingen.js)
     en worden door precies een script geschreven; ze staan hier zodat het getal
     van toets 4 daalt doordat er eigenaren bijkomen, en niet stijgt doordat er
     registers bijkomen zonder dat iemand zegt wie ze bezit. */
  /* HET VERANDERBEREIK. Een schrijver, een ratel (veranderbereikZonderBereik in
     scripts/lib/metingen.js) en een ijkproef in test/meterijk.test.js. Hij staat
     hier om dezelfde reden als de twee hieronder: het getal van toets 4 hoort te
     dalen doordat er eigenaren bijkomen, niet te stijgen doordat er registers
     bijkomen zonder dat iemand zegt wie ze bezit. */
  'VERANDERBEREIK-KENNIS.json': { schrijver: 'scripts/veranderbereik.js' },
  'VERANDERBEREIK-RONDE.json': { schrijver: 'scripts/veranderbereik.js' },
  'KENNISINDEX.json': { schrijver: 'scripts/kennisindex.js',
    waarom: 'kennisindex.js knipt de documenten per kop op voor de registerblik; server/kern/registerblik/kennis.js leest het via bronnen.js, want de runtime-AI leest registers en nooit een .md (CODE-AI-001).' },
  /* DE EDGE (EDGE.md par. 9). Twee meters en elk zijn eigen bestand: de kaart
     leest de BRON (wie schrijft, beslist en leest), de dekking een echte
     BROWSER (welk veld heeft elk scherm, en waar komt het vandaan). Hun ratels
     staan in scripts/norm.js; dat de meters kunnen uitslaan in test/meterijk.test.js. */
  'EDGEKAART.json': { schrijver: 'scripts/edgekaart.js' },
  'EDGEDEKKING.json': { schrijver: 'scripts/edgedekking.js' },
  'LANDDEKKING.json': { schrijver: 'scripts/landdekking.js' },
  'SOEVEREIN.json': { schrijver: 'scripts/soeverein.js' },
  'DOORBELASTING.json': { schrijver: 'scripts/doorbelasting.js' },
  'STEMPELVEILIGHEID.json': { schrijver: 'scripts/stempelveiligheid.js' },

  /* De persoonlijke laag (NEIGING.md par. 0). Eén schrijver, en hij draagt twee
     ratels in scripts/lib/metingen.js -- staat hij hier niet, dan stijgt het
     getal van toets 4 doordat er een register bijkomt zonder dat iemand zegt wie
     het bezit, en dat is precies wat die toets moet tegenhouden. */
  'NEIGINGVORM.json': { schrijver: 'scripts/neigingvorm.js' },

  /* De planvorm: delen de plandomeinen een datavorm en een planlus? Eén
     schrijver, één ratel in scripts/lib/metingen.js (`planDomeinenGemeten`, het
     BEREIK) met een ijking in test/meterijk.test.js, en een regel in de
     versheidslijst van scripts/versheid.js. Hij staat hier om precies de reden
     die bij NEIGINGVORM.json hierboven staat -- en dat is hier geen theorie: hij
     is er bij het bouwen op omgevallen. Toets 4 ging van 146 naar 147 en zei
     erbij wat de bedoeling is: het getal hoort te dalen doordat er eigenaren
     bijkomen, niet te stijgen doordat er registers bijkomen zonder eigenaar. De
     vloer oprekken zou die zin precies omdraaien. */
  'PLANVORM.json': { schrijver: 'scripts/planvorm.js' },
  'PLAATSVORM.json': { schrijver: 'scripts/plaatsvorm.js',
    waarom: 'A0a uit NAVIGATIE.md par. 14.1: wat RTG onder een plaats verstaat, per afgeleid domein, over vorm, ' +
      'woordenschat en aspecten. Bewaakt door test/plaatsvorm.test.js en scripts/norm.js (plaatsDomeinenGemeten omhoog).' },

  /* De officevorm: is er een `RTGObject` onder document, taak, betaling en de
     andere subtypen die het voorstel voor RTG Office Next noemt (OFFICE.md par.
     0)? Zelfde vorm als de planvorm hierboven: een schrijver, een ratel op het
     BEREIK, een ijking en een regel in de versheidslijst. */
  'OFFICEVORM.json': { schrijver: 'scripts/officevorm.js' },

  /* De overgangsvorm: is er EEN overgang onder FoundationOS? Zelfde vorm als de
     officevorm hierboven, met drie ratels in plaats van een. */
  'OVERGANGSVORM.json': { schrijver: 'scripts/overgangsvorm.js' },

  /* De spiegel van STILSPOOR: lezers die een onleesbaar bewijs als een afwezig
     bewijs behandelen. Vier tanden in scripts/lib/metingen.js, en de detectie
     hieronder vindt hem niet (het doel staat in een `const DOEL` die via
     path.join is opgebouwd) -- precies de ondergrens die de kop beschrijft. */
  'STILLEZING.json': { schrijver: 'scripts/stillezing.js' },

  /* Foundation Connect (CONNECT.md par. 1). Hij meet of de ontdekkingsdomeinen
     de lus DELEN, en op die nul rust het besluit dat kern/connect/ een
     projectie wordt en geen gedeeld inhoudstype. Een eigen ratel in
     scripts/lib/metingen.js (`connectDomeinenGemeten`, het BEREIK) met een
     ijking in test/meterijk.test.js. */
  'CONNECTLUS.json': { schrijver: 'scripts/connectlus.js' },
  /* De classificatie van afgeleide waarheid zelf. Hij leest EIGENAAR hierboven,
     dus hij hoort er ook zelf in te staan -- een register dat anderen indeelt
     en zichzelf overslaat, is de eerste plek waar het contract scheurt. */
  'AFGELEID.json': { schrijver: 'scripts/afgeleid.js' },

  /* De proef die bij dat eigenaarschap hoort: draai die eigenaar, en komt er
     hetzelfde uit? Hij hoort hier om dezelfde reden als AFGELEID.json hierboven
     -- een laag die over eigenaarschap gaat en haar eigen uitvoer niet verklaart,
     is de eerste plek waar het contract scheurt. Toets 4 van
     test/registereigenaar.test.js ving dat binnen een CI-ronde: het getal ging
     van 146 naar 147 doordat er een register bijkwam zonder dat iemand zei wie
     het bezit -- precies wat die tand moet vangen, nu op mijn eigen werk. */
  'HERBOUWPROEF.json': { schrijver: 'scripts/herbouwproef.js' },

  /* DE EERSTE MOMENTOPNAME, en die stand bestond tot nu toe alleen op papier.

     BEWIJSKOSTEN.json meet wat een correcte verandering kost over een BEREIK
     (standaard het aftakpunt van main tot HEAD). Opnieuw draaien op een ander
     bereik geeft terecht een andere uitslag, dus "loopt achter" is er geen
     zinnig oordeel over -- en een ratel eroverheen zou verbeteren door het
     bereik te verkleinen, precies de faalvorm waar `afgeleidMetEigenaar` voor
     bestaat. Daarom MOMENTOPNAME en niet AFGELEID: hij heeft wel een eigenaar
     en geen versheid. */
  'BEWIJSKOSTEN.json': { soort: 'MOMENTOPNAME', schrijver: 'scripts/bewijskosten.js' },

  /* De lagen die in deze tak zijn gebouwd. */
  'CONNECTION_OS.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden bouwspecificatie en architectuurbesluiten voor Connection OS; de uitvoerbare toetsen en CONNECTION_CONSTITUTION.json leveren het afzonderlijke bewijs.' },
  'CONNECTION_OS_FINAL.md': { soort: 'BRON',
    waarom: 'Handmatig onderhouden finale productscope en acceptatiegrenzen voor Vonk en Rendez-vous; geen generator schrijft dit document.' },
  'IDEMIDENTITEIT.json': { schrijver: 'scripts/idemidentiteit.js' },
  'DOCTRINE.json': { schrijver: 'scripts/doctrine.js' },
  'VERBAND.json': { schrijver: 'scripts/verband.js' },
  'GELDING.json': { schrijver: 'scripts/gelding.js' },
  'CONNECTION_CONSTITUTION.json': { schrijver: 'scripts/connection-constitution.js',
    waarom: 'de machinaal afgeleide Connection OS-grondwet: capability-, policy-, consent-, projectie- en ' +
      'productstatebewijzen worden door scripts/connection-constitution.js uit de levende bron en toetsen ' +
      'samengebracht; het bestand wordt niet handmatig onderhouden' },

  /* De dragende registers van de bewijsmachine. */
  'WETTEN.json': { handmatig: true, lezer: 'scripts/wetten.js',
    waarom: 'een wet is een BESLUIT en geen berekening; scripts/wetten.js leest en keurt, hij schrijft niet' },
  'SABOTAGE.json': { schrijver: 'scripts/sabotage.js' },
  'MUTATIES.json': { schrijver: 'scripts/mutatie.js',
    waarom: 'de detectie ziet hem NIET, en dat is een eigenschap van de meter en niet van de motor: ' +
      'scripts/mutatie.js schrijft via een eigen helper (`schrijf(UITSLAG)`) en niet met een ' +
      'writeFileSync waar de naam bij staat. Precies de ondergrens die in de kop hierboven staat. ' +
      'De verklaring is hier dus leidend, en het bestand zelf noemt MUTATIES.json op vier plekken ' +
      'in zijn kop als de uitslag die het bijhoudt.',
    herstellers: { 'scripts/mutationproof-capture.js': 'zet na de vastgelegde meting de OORSPRONKELIJKE bytes ' +
      'terug (gecontroleerd op hash) en schrijft zelf geen uitslag; een hersteller is geen tweede schrijver' } },
  'GRENZEN.json': { schrijver: 'scripts/grenslijst.js',
    waarom: 'scripts/grensmeld.js schrijft er ook naar, maar alleen om een geknelde naam BIJ te schrijven; ' +
      'de lijst zelf is een besluit dat grenslijst.js opstelt' },
  /* MIJN EIGEN VERKLARING WAS FOUT, en deze wachter betrapte hem binnen een
     minuut: BEWIJSSCHULD.json wordt wel degelijk geschreven, door
     scripts/bewijsschuld.js. Ik had hem als handmatig opgeschreven omdat
     test/versheidsdekking.test.js hem zo noemt -- en dat gaat over de VERSHEID,
     niet over de schrijver. Twee registers met bijna dezelfde vraag geven bijna
     hetzelfde antwoord, en dat is precies waarom de meting naast de verklaring
     staat. */
  'BEWIJSSCHULD.json': { schrijver: 'scripts/bewijsschuld.js' },

  /* NORM.json is met OPZET gedeeld: elke meter schrijft zijn eigen getal in de
     ratel. Dat is geen botsing maar de vorm van dat register. */
  /* ONTWERPNORM.json is de per-bestand-ratel op de CSS-erfenis: --vastleggen
     zet hem alleen strakker en weigert bij elke schending. Een vuile boom maakt
     hier niets onherhaalbaar: de lat wordt nooit losser, alleen een getal
     lager, en de controle meet er bij elke CI-ronde vers tegen. */
  'ONTWERPNORM.json': { schrijver: 'scripts/ontwerpsysteem.js',
    waarom: 'de ratel op de CSS-erfenis (ONTWERPSYSTEEM.md); --vastleggen kan alleen strakker zetten en ' +
      'weigert bij een schending, dus een eisSchoneBoom-poort voegt niets toe; --controle meet in CI vers.' },
  'NORM.json': { schrijver: 'scripts/norm.js',
    waarom: 'de ratel is gedeeld bezit: elke meter schrijft zijn eigen getal erin (dekking, samenhang, ' +
      'schermen, wetten). norm.js is de eigenaar van de VORM, niet van elke waarde.' },

  /* DEZE WACHTER BETRAPTE ZIJN EIGEN BOUWER, en dat is het punt van de vloer.
     NAMENSVORM.json kwam er op 14 september bij zonder verklaring, en toets 4
     zakte op 147 terwijl de vloer op 146 staat -- terwijl `npm run check`,
     `npm run registerklopt` en `npm run norm` alle drie lokaal groen stonden.
     LAT.md regel 17 in het klein: een poort bewijst alleen zijn eigen bereik. */
  'NAMENSVORM.json': { schrijver: 'scripts/namensvorm.js',
    waarom: 'de meting achter REPRESENTATIE.md par. 0: delen de zeven manieren van ' +
      'namens-iemand-handelen een vorm en een woordenschat? Geschreven met --vastleggen, ' +
      'gelezen door test/namensvorm.test.js, scripts/norm.js (de ratel namensMechanismenGemeten) ' +
      'en scripts/getallen.js (zeven levende getallen in het document).' },
  'BEDRIJFSMAAT.json': { schrijver: 'scripts/bedrijfsmaat.js',
    waarom: 'het bedrijfsmaatregister: per maat over RTG als onderneming of hij bestaat en welk element ' +
      'ontbreekt, met de ketens en de groepsgrens. De catalogus woont in server/kern/bedrijfsmaat/; ' +
      'geschreven met --vastleggen, gelezen door test/bedrijfsmaat.test.js.' },
  'SPOORVORM.json': { schrijver: 'scripts/spoorvorm.js',
    waarom: 'de convergentiematrix achter REPRESENTATIE.md par. 8.1: hoeveel van de zeven ' +
      'mechanismen halen de vier spoor-eigenschappen die kern/vertegenwoordiging/handelen.js ' +
      'definieert? Geschreven met --vastleggen, gelezen door test/spoorvorm.test.js en ' +
      'scripts/norm.js (de ratel spoorConvergent, die alleen omhoog mag).' },
  'POSITIESTROOM.json': { schrijver: 'scripts/positiestroom.js',
    waarom: 'de bron-helft van de grondwetmeter uit NAVIGATIE.md par. 6.4: waar de positie van een mens ' +
      'blijft staan, aan welke sleutel en met welke termijn. Geschreven met --vastleggen, gelezen door ' +
      'test/positiestroom.test.js en scripts/norm.js (positieZonderTermijn en positieNietVergeten omlaag, ' +
      'positieStromenGezien omhoog).' },
  'POSITIEPROEF.json': { schrijver: 'scripts/positieproef.js',
    waarom: 'de opslag-helft van de grondwetmeter uit NAVIGATIE.md par. 6.6: een echte doorloop met ' +
      'herkenbare coordinaten en daarna de hele opslag gelezen. Bewaakt door test/positieproef.test.js en ' +
      'scripts/norm.js (positieNavBlijft, positieNaTaak, positiePassages en aankomstUitPositie omlaag).' },
  /* DE ONDERNEMERSLUS. Hij staat hier omdat toets 4 dat zo bedoelt: het aantal
     registers zonder eigenaar hoort te dalen doordat er eigenaren bijkomen, en
     niet te stijgen doordat er registers bijkomen. Een nieuw register zonder
     regel hier zou die vloer optillen, en dat is precies de beweging die de
     ratel moet tegenhouden -- ook (juist) als het je eigen register is. */
  'ONDERNEMERSLUS.json': { schrijver: 'scripts/ondernemerslus.js' },

  /* Om dezelfde reden als hierboven: dit register komt met de tak die hem meet,
     dus de vloer optillen zou hier het goedkoopst zijn en het minst verdiend. */
  'KETENBEREIK.json': { schrijver: 'scripts/ketenbereik.js' },
  'PAKTEBETEKENIS.json': { schrijver: 'scripts/paktebetekenis.js' },
  'MANDAATPROEF.json': { schrijver: 'scripts/mandaatproef.js' },
  /* De Magnaat-grondwet komt met de tak die hem meet; zie MAGNAAT.md. */
  'MAGNAATGRONDWET.json': { schrijver: 'scripts/magnaatgrondwet.js' },
};

/* EEN CONSTANTE NAAR DE ARTEFACTNAAM HERLEIDEN, HOOGUIT TWEE SCHAKELS DIEP.

   Een schakel was niet genoeg, en scripts/executionmap.js laat zien waarom:

       const UIT = 'EXECUTION_MAP.json';
       const pad = path.join(WORTEL, UIT);
       fs.writeFileSync(pad, nieuw);

   `pad` draagt geen letterlijke naam, dus de detector gaf op -- en meldde het
   register als "geen aanwijsbare schrijver" terwijl de naam twee regels hoger
   letterlijk staat. Dat is precies de faalvorm die deze hele meting aan het
   licht bracht: een generator die bestaat en die de machine niet kan aanwijzen.

   Twee schakels en niet meer, met opzet: dieper wordt het een halve
   interpreter, en dan bewijst een treffer niets meer over wat er werkelijk
   gebeurt. Wat daarbuiten valt, hoort een VERKLARING te krijgen. */
function herleid(code, naam, diepte) {
  if (diepte <= 0) return null;
  const m = code.match(new RegExp('\\b(?:const|let|var)\\s+' + naam + '\\s*=([^;\\n]{0,200})'));
  if (!m) return null;
  const rechts = m[1];
  const letterlijk = rechts.match(/'([A-Z][A-Z0-9_.-]*\.(?:json|md))'/);
  if (letterlijk) return letterlijk[1];
  for (const v of rechts.matchAll(/\b([A-Za-z_$][\w$]*)\b/g)) {
    if (v[1] === naam || ['path', 'join', 'require', 'process', 'env'].includes(v[1])) continue;
    const dieper = herleid(code, v[1], diepte - 1);
    if (dieper) return dieper;
  }
  return null;
}

/* HET EERSTE ARGUMENT, GEBALANCEERD GELEZEN.

   Hier stond `([^,]{0,80}?)\s*,` -- alles tot de EERSTE komma. Dat werkt voor
   `writeFileSync(DOEL, ...)` en breekt op de vorm die dit huis het vaakst
   gebruikt:

       fs.writeFileSync(path.join(WORTEL, 'COMMERCE.json'), ...)

   Daar staat de eerste komma BINNEN het argument, dus de detector las
   `path.join(WORTEL` als doel en vond niets. Vier generatoren vielen daardoor
   volledig buiten beeld (COMMERCE, MAGNAATLAB, MUTATIESEMANTIEK, OBJECTMODEL) --
   en ze stonden alle vier in de uitslag als "artefact zonder aanwijsbare
   schrijver", wat iets heel anders betekent dan wat er aan de hand was.

   Deze lezer telt haakjes mee en stopt pas bij een komma op diepte nul. Zelfde
   vorm als `blokVanaf()` in scripts/stilspoor.js: een regex kan dit niet. */
function eersteArgument(code, haakIdx) {
  let d = 0;
  for (let i = haakIdx; i < code.length && i < haakIdx + 400; i++) {
    const c = code[i];
    if (c === '(' || c === '[' || c === '{') d++;
    else if (c === ')' || c === ']' || c === '}') { d--; if (d === 0) return code.slice(haakIdx + 1, i).trim(); }
    else if (c === ',' && d === 1) return code.slice(haakIdx + 1, i).trim();
  }
  return null;
}

/* MEETING: welk script schrijft aantoonbaar naar een wortelregister? Ondergrens,
   zie de kop. */
function detecteer() {
  const uit = new Map();
  const loop = (map) => {
    for (const n of fs.readdirSync(map, { withFileTypes: true })) {
      const p = path.join(map, n.name);
      if (n.isDirectory()) { loop(p); continue; }
      if (!n.name.endsWith('.js')) continue;
      /* CODE EN COMMENTAAR ZIJN TWEE DINGEN (BEWIJSMACHINE.md par. 6a.1). Hier
         stond de ruwe bron, en dat was jarenlang onschadelijk tot dit bestand
         zelf een toelichting kreeg waarin 'COMMERCE.json' voorkomt: de detector
         meldde prompt dat scripts/lib/registereigenaar.js een tweede schrijver
         van COMMERCE.json was. Een meter die zijn eigen uitleg meet, vindt een
         botsing die niet bestaat -- en had net zo goed een echte kunnen missen
         doordat een uitgecommentarieerde oude schrijfactie meetelde.
         `regelsHeel` houdt de posities gelijk, wat hier niet nodig is maar ook
         niets kost en de vergelijking met de andere vormlezers bewaart. */
      const code = zonderCommentaar(fs.readFileSync(p, 'utf8'), { regelsHeel: true });
      for (const m of code.matchAll(/writeFileSync\(/g)) {
        const doel = eersteArgument(code, m.index + m[0].length - 1);
        if (doel === null) continue;
        let naam = null;
        const letterlijk = doel.match(/'([A-Z][A-Z0-9_.-]*\.(?:json|md))'/);
        if (letterlijk) naam = letterlijk[1];
        /* DE CONSTANTE HOEFT NIET IN HOOFDLETTERS. Hier stond `/^[A-Z_]+$/`, en
           dat is de huisconventie voor een moduleconstante -- maar niet iedereen
           volgt hem. scripts/capabilities.js schrijft naar `doel` (kleine
           letters, een lokale const in de functie) en viel daardoor volledig
           buiten de detectie, terwijl het bestand er twee regels boven letterlijk
           bij zegt dat het CAPABILITEIT.json schrijft. Een detector die alleen
           de nette helft ziet, meldt de slordige helft als "geen schrijver" --
           en dat is precies de uitslag die iemand zou lezen als "dit artefact
           heeft geen generator". */
        else if (/^[A-Za-z_$][\w$]*$/.test(doel)) naam = herleid(code, doel, 2);
        if (!naam) continue;
        if (!uit.has(naam)) uit.set(naam, new Set());
        uit.get(naam).add(path.relative(WORTEL, p));
      }
    }
  };
  loop(path.join(WORTEL, 'scripts'));
  return uit;
}

/* De registers in de wortel, zonder de twee die geen meting zijn. */
function wortelregisters() {
  return fs.readdirSync(WORTEL).filter(f => f.endsWith('.json') && !f.startsWith('package'));
}

/* GEMETEN BOTSINGEN DIE NIEMAND HEEFT VERKLAARD. Twee scripts schrijven naar
   hetzelfde register en er staat nergens waarom. Dat is een open post en geen
   fout -- maar hij mag niet groeien, want twee schrijvers op een bestand lopen
   een keer uiteen. Wie er een verklaart, haalt hem hier weg en zet de reden in
   EIGENAAR. Het getal hoort te dalen doordat er verklaringen bijkomen.

   Een reden verzinnen is precies wat regel 13 verbiedt; wie er een nagaat,
   haalt hem hier weg. ENVELOP.json stond hier tot 18 oktober 2026 en is toen
   nagelopen: twee meters schrijven elk hun eigen velden na het lezen van het
   bestaande bestand -- zie EIGENAAR. */
const ONVERKLAARDE_BOTSING = {};

module.exports = { EIGENAAR, ONVERKLAARDE_BOTSING, detecteer, wortelregisters, WORTEL };

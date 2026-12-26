#!/usr/bin/env node
'use strict';
/* ============================================================================
   DE BEWIJSLADDER -- welke soorten bewijs levert dit huis, waar draaien ze, en
   wat laten ze achter?

   WAAROM DIT ER IS

   `npm run ci:lokaal` beantwoordt "draait die poort hier ook". Dat is de
   PARITEITSvraag en hij zegt niets over DEKKING: honderd poorten die alle
   honderd hetzelfde soort bewijs leveren, zijn nog steeds een ladder met een
   sport. De vraag hier is de andere: van eenheidstoets tot productieverificatie
   -- welke sport draagt gewicht, welke draagt het maar aan een kant, en welke
   bestaat niet?

   WAT ER GEMETEN WORDT EN WAT ER VERKLAARD IS -- dit onderscheid is het hele
   verschil tussen deze meter en een praatje:

     VERKLAARD  de ladder zelf: welke soorten bewijs er bestaan (LADDER
                hieronder). Een taxonomie komt uit een hoofd; dat valt niet te
                meten en het staat er daarom hardop bij.
     GEMETEN    welke mechanismen er per sport ECHT zijn. De bron is niet deze
                lijst maar de keten en de Slotsuite: elke poort uit
                .github/workflows (scripts/lib/werkstroom.js) en elke stap uit
                scripts/slotsuite.js. Wat daar draait, draait; wat er niet
                staat, bestaat voor deze meter niet.
     BRONPLAN   waar uitvoering is ingericht -- keten, lokaal of allebei.
                Dit bewijst geen geslaagde uitvoering op deze kandidaat.
     GEMETEN    wat hij achterlaat: schrijft dit mechanisme een register in de
                wortel, en draagt dat register een stempel (commit + vuile
                boom, scripts/lib/stempel.js)? Een bewijs zonder stempel hoort
                bij geen enkele commit, en dat is precies het verschil tussen
                een uitslag en een bewijs.

   Elke poort die de keten draait en die geen
   sport heeft, staat in `zonderTrede`. Dat is fail-closed: een nieuw soort
   bewijs verdwijnt niet stil uit dit beeld, het valt eruit en vraagt om een
   plek. test/bewijsladder.test.js zakt zodra die bak groeit.

   WAT DEZE METER NIET DOET

   Hij velt GEEN samengesteld eindoordeel. Er komt geen `PROVEN` boven deze
   tabel -- dat is precies wat LAT.md regel 11, keuringsregel 48 en KEURING.md
   par. 5 verbieden. En hij beslist niet welke sport een BESLUIT van de eigenaar
   vraagt: dat is een oordeel over kosten en risico, geen eigenschap van een
   bestand. De stand hier komt uit drie meetbare feiten en niet uit een mening.

   DRAAIEN
     node scripts/bewijsladder.js              de tabel
     node scripts/bewijsladder.js --json
     node scripts/bewijsladder.js --vastleggen  schrijft BEWIJSLADDER.json
     node scripts/bewijsladder.js --controle    zakt op een gegroeide restbak, en op een
                                                register dat achterloopt op een verse meting
   ========================================================================== */

const fs = require('fs');
const path = require('path');
const W = require('./lib/werkstroom');
const W_RS = require('./lib/runnersluiting');
const KK = require('./lib/ketenklasse');

const WORTEL = path.join(__dirname, '..');
const REGISTER = path.join(WORTEL, 'BEWIJSLADDER.json');
const K = { dim: '\x1b[2m', groen: '\x1b[32m', rood: '\x1b[31m', geel: '\x1b[33m', vet: '\x1b[1m', uit: '\x1b[0m' };

/* ==========================================================================
   DE LADDER -- VERKLAARD, en dat staat er met opzet bij.

   De volgorde is die van een wijziging onderweg naar productie. Elke sport
   noemt PATRONEN, geen bestanden: een patroon vangt ook het mechanisme dat er
   morgen bij komt, een bestandsnaam alleen het mechanisme van vandaag.
   ========================================================================== */
const LADDER = [
  { id: 'snel', naam: 'Snelle bewijzen', wat: 'huisregels, statische analyse, geheimen, het contract van de keten zelf',
    patronen: [/check\.js$/, /ontwerpsysteem\.js$/, /ast-scan\.js$/, /document-fitness\.js$/, /geheimen\.js$/, /ci-keten\.js$/, /releaseketenwacht\.js$/, /ci-lokaal\.js$/,
      /deltapoort\.js$/, /normverval\.js$/, /wetten\.js$/, /getallen\.js$/, /samenhang\.js$/, /keuring\.js$/, /codeql-verdict\.js$/, /^git diff$/,
      /* register tegen code, statisch en in seconden (ZERO.md golf A) */
      /schermfunctie\.js$/,
      /* de instroompoort naast de deltapoort: een nieuwe route komt met een
         toets (ZERO.md par. 7, weer aan sinds 18 oktober 2026) */
      /nieuweroutes\.js$/, /voorbereidingsbewijs\.js"?$/] },
  { id: 'geraakt', naam: 'Wat kan deze wijziging raken', wat: 'de affected-graaf: welk bewijs moet opnieuw',
    patronen: [/impactbereik\.js$/, /veranderbereik\.js$/, /attributie\.js$/, /toetsroutes\.js$/, /verstrengeling\.js$/, /activering\.js$/,
      /pr-ready\.js$/,
      /* De Evidence Engine is dezelfde sport op bewijsniveau: basisbewijs
         vinden, impact classificeren, geselecteerd herbewijzen en fail-closed
         het eindoordeel vellen. Eén familiepatroon voorkomt een nieuwe restbak
         zodra hier nog een smalle evidence-poort bijkomt. */
      /evidence(?:-base|-gate|-control|-calibration)?\.js$/, /outputcollect\.js$/] },
  { id: 'eenheid', naam: 'Eenheid, contract en bevoegdheid', wat: 'de toetssuite zelf, plus de as-proeven per route',
    patronen: [/test-runner\.js$/,
      /* De omgevingswrapper is de testharnas-grens. De proef die hij start,
         staat NIET als eigen mechanisme op deze ladder: scripts/lib/werkstroom.js
         noemt bij `node scripts/lokale-toetsomgeving.js node scripts/<proef>.js`
         de wrapper als doel. De proeven die ronde.yml zo start (de
         stagingrepetitie en die van appbewijs) tellen hier dus alleen via de
         rijen van de wrapper; geen rij van het plan heeft er een als doel
         (nagegaan op 20 december 2026). Hier stond eerst dat ze daarnaast als
         eigen mechanisme in de keten gemeten werden, en dat was niet zo. */
      /lokale-toetsomgeving\.js$/, /pgtoetsen\.js$/, /isolatiepoort\.test\.js$/, /mutatiecontract\.js$/,
      /^test\/native-[a-z-]+\.test\.js$/,
      /(rolproef|invoerproef|idemproef|staatproef|uitvoerproef|auditproef|handelingproef)-route\.js$/, /mutatie\.js$/,
      /wekkers\.js$/, /outputproof\.js$/, /mutationproof\.js$/] },
  { id: 'reis', naam: 'Echte reizen per rol', wat: 'een keten van begin tot eind, met de actor die hem loopt',
    patronen: [/(tafel|rit|toelatings)proef\.js$/, /ketenronde\.js$/, /rolronde\.js$/, /zaakwig\.js$/,
      /ladder\.js$/, /tikken\.js$/, /appwerkt\.js$/, /vindbaar\.js$/, /tredeproef\.js$/, /experience\.js$/] },
  { id: 'grens', naam: 'Tenant, veiligheid en tegenspel', wat: 'isolatie, aanval, gluren, verraad, sabotage, overleving',
    patronen: [/isolatieproef\.js$/, /isolatieschaduw\.js$/, /aanval\.js$/, /gluurronde\.js$/,
      /verraadronde\.js$/, /sabotage\.js$/, /overleving\.js$/, /^npm audit$/] },
  { id: 'storing', naam: 'Storing en herstel', wat: 'chaos, crash, faalpad, terugweg, geheugen',
    patronen: [/chaos\.js$/, /tot-crash\.js$/, /faalproef\.js$/, /herstelproef\.js$/, /herstel\.js$/,
      /heapproef\.js$/, /spreidingsproef\.js$/, /grondwacht\.js$/, /native-rehearsal\.js$/] },
  { id: 'prestatie', naam: 'Prestatiebudgetten', wat: 'de storm, de duurmeting en de gewichten',
    patronen: [/beproeving\.js$/, /prestaties\.js$/, /toetsduur\.js$/, /gewichtdrift\.js$/, /gewichtvoorstel\.js$/,
      /dekkingsvloer\.js$/, /dekking\.js$/, /performance-debt\.js$/, /beproeving-ci-bewijs\.js$/] },
  { id: 'scherm', naam: 'Scherm, toegankelijkheid en browser', wat: 'de schermsuite, de a11y-scan en het oordeel erover',
    patronen: [/e2e\.js$/, /a11y\.js$/, /a11y-oordeel\.js$/, /schermen\.js$/, /schermmutatie\.js$/,
      /desktop-audit\.js$/,
      /* EXPERIENCEWERKT inventariseert alle apps, schermen en toepasselijke
         ervaringsdimensies. Het is de fail-closed schermpoort vóór visuele,
         toegankelijkheids-, prestatie- en menselijke kwalificatie. */
      /experience-coverage\.js$/] },
  { id: 'gegevens', naam: 'Migratie en gegevensintegriteit', wat: 'schemamigraties, bewaartermijnen, de container die opkomt',
    patronen: [/rust-migraties\.js$/, /containerproef\.js$/, /kvwis\.js$/, /normbasis\.js$/, /norm\.js$/] },
  { id: 'releasebewijs', naam: 'Releasebewijs', wat: 'de bronboom gehasht, de stuklijst, de herkomst, de poort ervoor',
    patronen: [/release-bewijs\.js$/, /bron-release-bewijs\.js$/, /imageherkomst\.js$/, /release-gate\.js$/, /ci-pg-bewijs\.js$/,
      /build\.js$/, /zekerheid\.js$/, /bewijsmatrix\.js$/, /vertrouwen\.js$/, /versheid\.js$/, /appwerkt-vers\.js$/, /(?:appbewijs|staging)-ci-bewijs\.js$/, /meetronde\.js$/,
      /envelop\.js$/, /gezag\.js$/, /release-workflow-bewijs\.js$/, /websitewaarheid\.js$/,
      /^npm run afbouw:software$/] },
  { id: 'kandidaat', naam: 'Onveranderlijke kandidaat', wat: 'het image gebonden aan een digest en een handtekening',
    /* kwalificatie.js: de releasekwalificatie test de BYTES van het image en
       legt het image-ID vast; de toetsen draaien op wat uit het image komt, en
       het gepubliceerde image moet hetzelfde ID hebben (release-image.yml). */
    patronen: [/imageherkomst\.js$/, /artefactketen\.js$/, /promotie-teken\.js$/, /external-release-teken\.js$/, /native-release\.js$/,
      /kwalificatie\.js$/] },
  { id: 'uitrol', naam: 'Staging, canary en productieverificatie', wat: 'de repetitie, de uitrol en de sonde erna',
    patronen: [/staging-repetitie\.js$/, /uitrol\.js$/, /productie-status\.js$/, /live-vrijgave\.js$/,
      /sonde\.js$/, /publieke-tls-proef\.js$/, /triage\.js$/, /wetwacht\.js$/, /takken\.js$/] }
];

/* ==========================================================================
   DE MECHANISMEN -- gemeten, uit de keten en uit de Slotsuite.
   ========================================================================== */
function ketenPoorten() {
  const uit = new Map();
  for (const gat of W.poorten()) {
    if (gat.soort !== 'toets' || !gat.doel) continue;
    const r = uit.get(gat.doel) || { doel: gat.doel, keten: new Set(), aanleiding: new Set(), lokaal: false };
    r.keten.add(gat.werkstroom);
    for (const a of gat.aanleiding || []) r.aanleiding.add(a);
    uit.set(gat.doel, r);
  }
  return uit;
}

/* ALLEEN EEN HARDE LAAG (naherstel 2, tegenkeuring). Zakt een stap van een
   zachte laag, dan blijft de ronde groen (`if (!laagOk && laag.hard)` in de
   Slotsuite): wat zo'n laag draait, draait hier dus niet aantoonbaar. Dat gold
   voor ketenPlan en het referentieprofiel, maar slotsuiteDoelen, gelijkvormVan,
   merkSluitingVan, kwalificatieRoute en ci-lokaal gewoneRonde (de bron van
   `gedekt`) lazen elke laag. Nu lezen ze alleen harde lagen; de uitzondering is
   de interne keuring, die geen rij in de keten heeft. */
const harde = lagen => (lagen || []).filter(l => l && l.hard);
function slotsuiteDoelen(lagen) {
  const uit = new Set();
  try {
    for (const laag of lagen || []) if (laag.intern) uit.add('scripts/keuring.js');
    for (const laag of harde(lagen)) {
      if (laag.bouw) uit.add('scripts/build.js');
      for (const stap of laag.stappen || []) {
        const args = (stap[1] && stap[1][1]) || [];
        const js = args.find(a => typeof a === 'string' && a.endsWith('.js'));
        if (js) uit.add(js.replace(/^\.\//, ''));
      }
    }
  } catch (e) { /* geen slotsuite: dan is er lokaal niets, en dat is de strengste lezing */ }
  return uit;
}

/* HET REFERENTIEPROFIEL (eigenaarsbesluit D1, 20 december 2026). Dezelfde commit
   gaf hier alles tussen 35 en 53, naar gelang er docker, PostgreSQL, Redis,
   een browser, een schone boom en origin/main stonden (gemeten met een
   gestubde peiling, alles of niets). Het register gaat over de code en over de
   lokale standaard, niet over de toevallige machine. Een voorziening telt dus
   als aanwezig als een HARDE laag van de Slotsuite haar eist (`eist` in
   scripts/slotsuite.js): zonder die voorziening slaagt geen ronde, want de
   Slotsuite kijkt het zelf na en de laag zakt. PostgreSQL en Redis eist geen
   laag; die tellen hier pas als een harde laag ze eist. Een laag die niet hard
   is, telt niet mee: zonder hem slaagt de ronde toch. */
function referentieprofiel(lagen) {
  const uit = new Set();
  for (const laag of lagen || []) if (laag.hard) for (const naam of laag.eist || []) uit.add(naam);
  return [...uit].sort();
}
function profielOordeel(aanwezig) {
  const er = new Set(aanwezig);
  return naam => er.has(naam) ? { er: true } : { er: false,
    hoe: naam + ' valt buiten het referentieprofiel: geen harde laag van de Slotsuite eist hem (scripts/slotsuite.js, `eist`)' };
}

/* WAT LAAT DIT MECHANISME ACHTER?

   Twee vragen, en ze worden op twee verschillende plekken beantwoord omdat ze
   twee verschillende dingen zijn:

     WELK REGISTER  uit de BRON van het script, en dan niet "welke json-naam
                    komt erin voor" -- dat was de eerste versie, en die schreef
                    BEGROTING.json op naam van samenhang.js (dat hem LEEST) en
                    NORM.json op naam van drie meters tegelijk. Een register dat
                    je leest is geen bewijs dat je aflegt. Dus: waar staat een
                    writeFileSync, en welk pad gaat daarin?
     MET STEMPEL    uit het REGISTER ZELF op schijf, niet uit de bron. Of een
                    meting bij een commit hoort, is een eigenschap van de
                    uitslag en niet van het script dat hem maakte. Dit is
                    meteen de scherpste vraag van deze meter: een register dat
                    niet in de repo staat (ATTRIBUTIE.json) kan per definitie
                    geen bewijs dragen dat bij deze commit hoort. */
function bewijsVan(doel) {
  let bron = '';
  try { bron = fs.readFileSync(path.join(WORTEL, doel), 'utf8'); } catch (e) { return { register: null, stempel: null }; }

  /* Welke variabele draagt welke registernaam? (een `const` met een
     samengesteld pad naar een json in de wortel).

     DE NAAM VAN DAT VOORBEELD STOND HIER EERST UITGESCHREVEN, en dat kostte een
     rode keten: test/versheidsdekking.test.js leest scripts/ op de tekst
     `WORTEL, '<NAAM>.json'` om te zien welke registers er geschreven worden, en
     die scan kijkt niet of hij in code of in een UITLEG staat. Mijn voorbeeld
     declareerde dus een register dat niet bestaat, en de toets eiste terecht
     een versheidsmelding voor een bestand dat niemand ooit schrijft. Een
     voorbeeldpad in commentaar is hier geen illustratie maar een bewering. */
  const vanVariabele = new Map();
  for (const m of bron.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*path\.join\([^)]*?['"]([A-Za-z0-9_.-]+\.json)['"]\s*\)/g))
    vanVariabele.set(m[1], m[2]);

  const geschreven = new Set();
  for (const m of bron.matchAll(/writeFileSync\(\s*([^,]+),/g)) {
    const arg = m[1].trim();
    const direct = /['"]([A-Za-z0-9_.-]+\.json)['"]\s*\)?$/.exec(arg);
    if (direct) { geschreven.add(direct[1]); continue; }
    const naam = /^[A-Za-z_$][\w$]*$/.test(arg) ? vanVariabele.get(arg) : null;
    if (naam) geschreven.add(naam);
  }
  let register = geschreven.size ? [...geschreven].sort()[0] : null;
  let grond = register ? 'schrijft' : null;

  /* DE TWEEDE GROND, en hij is zwakker en dat staat erbij. Een schrijfactie via
     een hulpje (`schrijf(REGISTER)`) ziet de regex hierboven niet, en dan zou
     BEPROEVING.json niet bij beproeving.js horen terwijl dit huis zijn registers
     consequent naar hun meter noemt. Een naam is geen bewijs van eigendom, dus
     hij telt alleen als het register ECHT in de wortel staat, en de grond staat
     in de uitslag zodat niemand hem voor een meting aanziet. */
  if (!register) {
    const naam = path.basename(doel).replace(/\.js$/, '').replace(/-/g, '').toUpperCase() + '.JSON';
    const kandidaat = fs.readdirSync(WORTEL).find(n => n.toUpperCase().replace(/-/g, '') === naam);
    if (kandidaat) { register = kandidaat; grond = 'naam'; }
  }
  if (!register) return { register: null, stempel: null, grond: null };

  /* Draagt het register op schijf een stempel met een commit? Staat hij er
     niet, dan is dat de uitslag en niet een leeg veld. */
  let stempel = null;
  try {
    const inhoud = JSON.parse(fs.readFileSync(path.join(WORTEL, register), 'utf8'));
    const st = inhoud && (inhoud.stempel || inhoud.gemeten || inhoud.meta);
    stempel = !!(st && (st.commit || st.sha));
  } catch (e) { stempel = null; }        // null = het register staat hier niet

  /* IS DE METING JONGER DAN HAAR INVOER? Een gestempeld register zegt bij welke
     commit hij hoort, niet of de registers die zijn meter LEEST nog dezelfde
     zijn. WEKKERS.json is op 18 oktober om 09:37 gestempeld, de ACTIVERING.json
     die scripts/wekkers.js leest om 10:04; de sport `eenheid` stond daarmee op
     `staat` op een meting van een envelop die er niet meer ligt. Dezelfde vraag
     als bij een bouwsel dat ouder is dan zijn bron, en hij hangt niet aan de
     git-geschiedenis: versheid() zegt in een ondiepe kloon van elk register
     "commit bestaat hier niet", en dan zou de ladder per machine verschillen.

     Een register is invoer als de eigen bron van de meter de naam letterlijk
     noemt en het in de wortel staat met een stempel; het telt als nieuwer als
     zijn `op` later valt. Is een van beide tijden niet te lezen, dan zegt dit
     niets: daarover gaat de stempel hierboven al. */
  const verouderdTegen = stempel === true ? nieuwereInvoer(bron, register) : [];
  return { register, stempel, grond, verouderdTegen };
}

function stempelOp(naam) {
  try {
    const inhoud = JSON.parse(fs.readFileSync(path.join(WORTEL, naam), 'utf8'));
    const st = inhoud && (inhoud.stempel || inhoud.gemeten || inhoud.meta);
    const t = st && Date.parse(st.op);
    return Number.isFinite(t) ? t : null;
  } catch (e) { return null; }           // geen tijd te lezen: dan geen uitspraak over volgorde
}

function nieuwereInvoer(bron, register) {
  const eigen = stempelOp(register);
  if (eigen === null) return [];
  return fs.readdirSync(WORTEL).filter(n => /^[A-Z][A-Z0-9_-]*\.json$/.test(n) && n !== register)
    .filter(n => new RegExp("['\"`]" + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "['\"`]").test(bron))
    .map(n => ({ register: n, op: stempelOp(n) }))
    .filter(x => x.op !== null && x.op > eigen)
    .map(x => x.register).sort();
}

/* DE BEWIJSGRAAD VAN EEN SPORT, en waarom die naast de stand staat.

   De stand hieronder zegt of een SOORT bewijs bestaat (staat / stap / jaren).
   Hij zegt niets over hoe hard dat bewijs is, en dat liep op 15 september 2026
   mis: de sport `geraakt` stond op `staat` omdat TWEE van zijn vier mechanismen
   een gestempeld register achterlaten -- terwijl `attributie.js` zijn uitslag
   naar een artefact van vijf dagen schrijft en `impactbereik.js` nergens draait.
   De stand nam de STERKSTE premisse, en dat is precies verkeerd om.

   De graad volgt de zwakste premisse (BETROUWBAARHEID.md).

   GEEN NIEUWE LADDER. Dit huis heeft er een, en die staat in BESTUUR.md par. 3
   als huisregel: onbekend, vermoed, gemeten, bewezen. Een eigen woordenlijst
   hier zou de zesde gezagsladder zijn, en dat is precies wat BEWIJSMACHINE.md
   tegenhoudt. De vier graden worden hier afgeleid uit feiten die het mechanisme
   al draagt en uit niets anders:

     onbekend   er is geen register: we weten niet wat dit mechanisme vond.
     vermoed    er is een register, maar het draagt geen stempel -- de uitslag
                hoort bij geen enkele commit, of de repo kent hem niet.
     gemeten    register plus stempel: er is een uitslag en die hoort bij een
                commit.
     bewezen    dat, en het mechanisme draait aan BEIDE kanten -- de uitslag is
                gedragen en hier na te spelen.

   HERKOMST EN GRAAD ZIJN TWEE ASSEN en worden nooit tot een cijfer verrekend.
   Iets kan in de keten waargenomen zijn (gemeten) zonder daarmee bewezen te
   zijn; dat onderscheid is het halve punt van deze meter. */
const GRADEN = ['onbekend', 'vermoed', 'gemeten', 'bewezen'];

function graadVan(m) {
  // Een bronplan bevat geen waargenomen uitslag van deze kandidaat.
  if (m.meetwijze === 'bronplan') return m.lokaal || (m.keten || []).length ? 'vermoed' : 'onbekend';
  /* DRAAIT HIJ UBERHAUPT? Alleen dan weten we niets, en alleen dan is
     `onbekend` waar. Dit stond hier eerst op "geen register", en dat was
     aantoonbaar onjuist: scripts/check.js schrijft geen JSON en geeft wel
     degelijk een oordeel via zijn exitcode. Tien van de twaalf sporten heetten
     daardoor `onbekend` -- een meter die een poort met een uitspraak gelijkstelt
     aan een poort die nergens draait, meet iets anders dan hij zegt. */
  if (!m.lokaal && !(m.keten || []).length) return 'onbekend';
  /* DRAAGT HIJ ZIJN UITSLAG? Een poort die alleen een exitcode geeft, heeft
     gemeten maar laat niets na dat bij een commit hoort; een register zonder
     stempel net zomin. Beide zijn `vermoed`: er is iets vastgesteld, maar niet
     op een manier die later nog iets bewijst. */
  if (!m.register || m.stempel !== true || (m.verouderdTegen || []).length) return 'vermoed';
  /* Lokaal maar niet volledig is niet "hier na te spelen": hooguit gemeten. */
  if ((m.lokaalNiet || []).length) return 'gemeten';
  return (m.lokaal && (m.keten || []).length) ? 'bewezen' : 'gemeten';
}

function graadSport(mechanismen) {
  if (!mechanismen.length) return { graad: 'onbekend', graadWaarom: 'geen enkel mechanisme draait hiervoor' };
  let zwakste = 'bewezen', drager = null;
  for (const m of mechanismen) {
    const g = graadVan(m);
    if (GRADEN.indexOf(g) < GRADEN.indexOf(zwakste)) { zwakste = g; drager = m; }
  }
  return {
    graad: zwakste,
    graadWaarom: drager
      ? 'de zwakste premisse is ' + drager.doel + ' (' + zwakste + ')'
      : 'elk mechanisme draagt zijn uitslag en draait aan beide kanten'
  };
}

/* DE STAND KOMT UIT DE FEITEN, en uit niets anders. Drie standen en geen
   vierde: of een sport een BESLUIT van de eigenaar vraagt, is een oordeel over
   kosten en risico en geen eigenschap van een bestand -- dat hoort in
   KEURING.md en niet in een register. */
function standVan(mechanismen) {
  const beide = mechanismen.filter(m => m.lokaal && m.keten.length && !(m.lokaalNiet || []).length);
  const gestempeld = beide.filter(m => m.register && m.stempel === true);
  const metBewijs = gestempeld.filter(m => m.meetwijze !== 'bronplan' && !(m.verouderdTegen || []).length);
  if (!mechanismen.length) return { stand: 'jaren', waarom: 'geen enkel mechanisme draait hiervoor' };
  if (metBewijs.length) return { stand: 'staat',
    waarom: metBewijs.length + ' mechanisme(n) draaien aan beide kanten en laten een gestempeld register achter' };
  if (mechanismen.some(m => m.meetwijze === 'bronplan')) return { stand: 'stap',
    waarom: 'bronplan aanwezig; uitvoering en uitkomst op deze kandidaat niet vastgesteld' };
  /* Deels lokaal draait wel aan beide kanten, maar draagt geen `staat`: dan
     hoort de reden dat te zeggen, en niet "maar aan een kant". */
  const deels = mechanismen.filter(m => m.lokaal && m.keten.length && (m.lokaalNiet || []).length);
  if (!beide.length && deels.length) return { stand: 'stap', waarom: 'draait aan beide kanten, maar lokaal maar deels: ' +
    deels.map(m => m.doel + ' (' + m.lokaalNiet.length + ' stap(pen) alleen in de keten)').join('; ') };
  if (!beide.length) return { stand: 'stap',
    waarom: 'draait maar aan een kant: ' + (mechanismen.some(m => m.lokaal) ? 'alleen lokaal' : 'alleen in de keten') };
  if (gestempeld.length) return { stand: 'stap', waarom: 'draait aan beide kanten, maar het gestempelde register is ouder ' +
    'dan een register dat zijn meter leest: ' + gestempeld.map(m => m.doel + ' (' + m.verouderdTegen.join(', ') + ')').join('; ') };
  return { stand: 'stap', waarom: 'draait aan beide kanten, maar laat geen gestempeld register achter' };
}

/* LOKAAL, MAAR NIET VOLLEDIG. Een mechanisme dat lokaal een route heeft die
   minder doet dan de keten, telt als lokaal bereikbaar -- en dan hoort erbij
   te staan WAT lokaal ontbreekt, anders leest "beide" als "gelijkwaardig".
   Zo'n mechanisme haalt nooit de graad `bewezen`: dat vraagt dat de uitslag
   hier na te spelen is, en dat is hij maar voor een deel.

   WAT ONTBREEKT, KOMT UIT HET PLAN (eigenaarsbesluit D2, 20 december 2026), en
   niet uit een lijst hier. Eerst stond hier alleen de kwalificatie, met de
   hand; de toets-routekaart, de dekking en de hele suite van ronde.yml en de
   rest bleven onzichtbaar. Nu is het bij een lokaal doel elke rij van de
   lokale keten die hier niet draait: `niet-lokaal` (een artefact, een geheim,
   een ketenwaarde) of `voorziening` (buiten het referentieprofiel). Daar gaan
   twee soorten rijen af, en geen andere:
     - een rij die een laag van de Slotsuite in dezelfde vorm draait. Zo'n stap
       noemt het gat (`keten`, gezet door een afleiding *VanKeten in
       scripts/slotsuite.js, die weigert waar de vorm niet te volgen is) en
       draait het doel zelf. Een stap met de hand draagt dat merk niet.
     - bij een doel dat zelf afleidt wat zijn lokale route van een job NIET
       doet (DEELS_LOKAAL), de rijen van die job: daar zegt zijn eigen grens
       wat ontbreekt, ook een rij die het plan `gedekt` noemt omdat de
       Slotsuite hetzelfde script draait.
     - een rij die de route van de kwalificatie in dezelfde vorm speelt
       (kwalificatieRoute, hieronder), ook bij een ander doel.
   Een rij `informatief` telt niet: de keten zakt er zelf niet op (`|| true`),
   er valt lokaal dus geen oordeel te missen. `overgeslagen` evenmin: dat is
   --alleen of --zonder, een keuze en geen grens.

   EN EEN HERSPEELDE JOB (scripts/lib/jobreplay.js, eigenaarsbesluit D4) draait
   hier wel, maar op HEAD: de kandidaat is daar de workflowrevisie, en een
   binding van de checkout aan de kandidaat is lokaal een tautologie. Wat de
   keten daar meer doet (kandidaat X meten met de werkstroom van Y), staat per
   mechanisme en per job een keer in lokaalNiet, soort `kandidaat`, bij elke
   rij van de replay die zo'n waarde gebruikt. Een invoer met zijn
   standaardwaarde speelt de replay niet: dat is een verbreding van D4 die de
   eigenaar nog niet besliste (STANDAARD_MAG in scripts/lib/jobreplay.js), en
   zo'n job blijft keten. Besluit hij het wel, dan staat de invoer per
   mechanisme en per job een keer in lokaalNiet, soort `standaard`, met zijn
   waarde: de keten kan met een andere waarde starten.

   EN DE CHECKOUT (herstelronde 4). Zonder fetch-depth, of met een getal,
   haalt actions/checkout in de keten alleen de laatste commit(s) op, zonder
   tags. Een rij die hier draait (`draait`, `gedekt` door de Slotsuite, of in
   zijn vorm door een laag met het merk van zijn rij), draait in de werkboom
   met de hele geschiedenis: een script dat die leest, ziet hier meer. Zo'n
   rij staat in lokaalNiet, soort `checkout`. Een replay maakt de checkout
   zoals de keten, en staat er niet in; de route van de kwalificatie speelt
   een job die zelf de hele geschiedenis uitcheckt. */
const NIET_HIER = ['niet-lokaal', 'voorziening'];
/* Draait deze rij hier: in het plan (ook in een replay), gedekt door de
   Slotsuite, of in haar vorm door een laag met het merk van de rij (`gelijk`,
   ook de route van de kwalificatie). */
function hierRij(r, gelijk) {
  return ['draait', 'gedekt', 'dubbel'].includes(r.stand) || gelijk.has(r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.doel);
}

/* De diepte van de checkout van deze repo in de job van een rij
   (scripts/lib/werkstroom.js, checkoutDiepte): 0 is de hele geschiedenis,
   null is geen checkout (of geen job die hier te lezen is). */
const checkoutVan = (gat, werkstromen) => W.checkoutDiepte(gat, werkstromen);
/* WAT DE JOB VOOR EEN RIJ INRICHT (herstelronde 5). Hier draait een rij in de
   werkboom met node_modules en op de node van het profiel. In de keten heeft
   de job alleen node_modules als hij voor de rij pakketten installeert
   (npm ci of npm install, in dezelfde werkmap), en alleen een vaste node met
   setup-node; anders de node van de runner. Alleen voor een rij die node of
   npm draait. Geeft terug wat de job niet doet.

   De stap van de rij zoekt hij op zijn regel (herstelronde 6), niet op zijn
   tekst: een matrixbeen of een herleide opdracht staat niet letterlijk in de
   YAML, en dan telden alle stappen als "ervoor", ook een setup-node of npm ci
   NA de rij. Zonder die stap telt er niets als ervoor. De werkmap van een
   installatie leest hij zoals de runner: de stap, anders de standaard van de
   job, anders die van de werkstroom (scripts/lib/werkstroom.js, werkplaatsVan). */
function inrichtingMist(gat, werkstromen) {
  if (!/^(?:node|npm|npx)\s/.test(String(gat.opdracht || ''))) return [];
  const ws = werkstromen.find(w => w.bestand === gat.werkstroom);
  const job = ws && ws.doc && ws.doc.jobs && gat.job ? ws.doc.jobs[gat.job] : null;
  if (!job) return [];
  const stappen = (job.steps || []).filter(Boolean);
  const i = stappen.findIndex(s => s.__regel === gat.regel && typeof s.run === 'string');
  const voor = i < 0 ? [] : stappen.slice(0, i);
  const standaard = d => d && d.defaults && d.defaults.run ? d.defaults.run['working-directory'] : undefined;
  const map = m => {
    const ruw = [m, standaard(job), standaard(ws.doc)].find(v => v !== undefined && v !== null);
    const pad = path.posix.normalize(String(ruw === undefined ? '' : ruw).trim() || '.').replace(/^(?:\.\/)+/, '').replace(/\/+$/, '');
    return pad === '.' ? '' : pad;
  };
  const mist = [];
  if (!voor.some(s => /^actions\/setup-node@/.test(String(s.uses || ''))))
    mist.push('zet geen node met setup-node (in de keten de node van de runner, hier die van het profiel)');
  if (!voor.some(s => typeof s.run === 'string' && map(s['working-directory']) === (gat.werkmap || '') &&
    W.opdrachtenUit(s.run).some(o => /^npm (?:ci|install|i)(?:\s|$)/.test(o.opdracht) && !/\s(?:-g|--global)(?:\s|$)/.test(o.opdracht))))
    mist.push('installeert geen pakketten met npm ci (in de keten zonder node_modules, hier met)');
  return mist;
}
const DEELS_LOKAAL = {
  'scripts/kwalificatie.js': route => ({ werkstroom: 'release-image.yml', job: 'image',
    grens: require('./kwalificatie').lokaalGrens(WORTEL, { afbouw: !!(route && route.afbouw) }) })
};

/* DE ROUTE VAN DE KWALIFICATIE (stap 17). Een laag die scripts/kwalificatie.js
   --lokaal draait, speelt de stappen van zijn route (lokaalRoute) zoals de job
   `image` van release-image.yml ze draait: dezelfde opdracht met alleen de
   ketenwaarden ingevuld, de omgeving van de stap, en met --afbouw de diensten
   van de job. Die rijen draaien hier dus in dezelfde vorm, ook als hun doel
   een ander script is (het herstel met het back-upimage, de afbouw). Wat de
   route niet speelt (een geheim, een script dat de runner leest, de
   publicatie), blijft van de keten; dat weigert de route zelf, en een route
   die niet af te leiden is, laat deze meter zakken. Welke route, staat in de
   argumenten van de laag: zonder --afbouw de korte. De rijen komen uit
   dezelfde lezer als het plan (werkstroom.js, poortenVan); dat ze daar ook zo
   staan, rekent test/ketenlokaal.test.js na. */
const ROUTEWAARDEN = { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' };
function kwalificatieRoute(lagen) {
  const args = harde(lagen).flatMap(l => l.stappen || []).map(s => (s && s[1] && s[1][1]) || [])
    .find(a => a[0] === 'scripts/kwalificatie.js' && a.includes('--lokaal'));
  if (!args) return null;
  const afbouw = args.includes('--afbouw');
  const alle = require('./kwalificatie').lokaalRoute(WORTEL, ROUTEWAARDEN, { afbouw }).stappen.filter(s => s.doel);
  /* Een stap die de route in een andere vorm speelt (`anders`, herstelronde 6:
     wat hij laadt leest een waarde van de runner die in deze job beslist),
     telt niet als dezelfde vorm. Hij staat bij de kwalificatie in lokaalNiet.
     Een stap erna (`na`, tegenkeuring ronde 9) speelt de route wel in zijn
     vorm, maar op wat die andere stap achterliet: de na-controle keurt hier
     een werkboom na een andere afbouw, en draait in de keten niet als die
     afbouw zakt (een stap na een rode stap). Hij staat als eigen rij in
     lokaalNiet, met de stap waar hij op volgt. */
  const stappen = alle.filter(s => !s.anders);
  const eerste = alle.find(s => s.anders);
  return { afbouw, doelen: new Set(stappen.map(s => s.doel)), gelijk: stappen.map(s => 'release-image.yml:' + s.regel + ' ' + s.doel),
    anders: alle.filter(s => s.anders), na: eerste ? stappen.filter(s => s.regel > eerste.regel).map(s => Object.assign({ na: eerste }, s)) : [] };
}
function gelijkvormVan(lagen) {
  const uit = new Set();
  for (const laag of harde(lagen)) for (const stap of laag.stappen || []) {
    const k = stap && stap[2] && stap[2].keten;
    if (k && ((stap[1] && stap[1][1]) || []).includes(k.doel)) uit.add(k.werkstroom + ':' + k.regel + ' ' + k.doel);
  }
  return uit;
}
/* Per merk wat de benen van die rij laden en dat de runner leest, samen. */
function merkSluitingVan(lagen) {
  const uit = new Map();
  for (const laag of harde(lagen)) for (const stap of laag.stappen || []) {
    const k = stap && stap[2] && stap[2].keten;
    if (!k || !((stap[1] && stap[1][1]) || []).includes(k.doel)) continue;
    const sleutel = k.werkstroom + ':' + k.regel + ' ' + k.doel;
    const lijst = uit.get(sleutel) || [];
    for (const l of k.sluiting || []) if (!lijst.some(x => x.bestand === l.bestand && x.naam === l.naam)) lijst.push(l);
    uit.set(sleutel, lijst);
  }
  return uit;
}
function lokaalNietVan(doel, lokaal, rijen, gelijk, route, werkstromen, merkSluiting) {
  if (!lokaal) return [];
  const eigen = DEELS_LOKAAL[doel] ? DEELS_LOKAAL[doel](route) : null;
  const plek = r => r.gat.werkstroom + ':' + r.gat.regel;
  const vanEigen = r => !!eigen && r.gat.werkstroom === eigen.werkstroom && r.gat.job === eigen.job;
  const uit = rijen.filter(r => r.doel === doel && NIET_HIER.includes(r.stand) && !gelijk.has(plek(r) + ' ' + doel) && !vanEigen(r))
    .map(r => ({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht,
      soortReden: r.stand === 'voorziening' ? 'voorziening' : r.soortReden || (r.oordeel || {}).soortReden, waarom: r.waarom }));
  /* De grens van de eigen route (de na-controle, de publicatie): soort
     `grens`, zodat ook deze rijen zeggen van welke soort ze zijn. */
  for (const g of eigen ? eigen.grens : []) {
    const r = rijen.find(x => x.doel === doel && vanEigen(x) && x.gat.opdracht === g.opdracht);
    uit.push(Object.assign({ rij: r ? plek(r) : eigen.werkstroom, soortReden: 'grens' }, g));
  }
  /* DE WEGGEVALLEN RIJEN (herstelronde 6). Een stap met dezelfde sleutel als
     een eerdere valt uit het plan (scripts/ci-lokaal.js): hier is het dezelfde
     opdracht, en die draait een keer. In de keten is het een eigen rij, in een
     eigen job of op een eigen plek, en die stond nergens: ronde.yml:702 (de
     tweede dekkingslezing) ontbrak in lokaalNiet, en welke van twee jobs met
     dezelfde opdracht bleef, hing af van de volgorde in de YAML. Nu telt hij
     als rij van zichzelf: valt zijn eigen oordeel anders uit dan hier, of
     draait zijn tweeling hier niet, dan staat hij erbij met die reden; draait
     zijn tweeling hier wel, dan gaat hij mee in de toetsen hieronder (checkout,
     jobinrichting, runnersluiting), met zijn eigen job. Een been van dezelfde
     regel als zijn tweeling is dezelfde rij en telt niet nog eens. */
  const weg = [], gelijkOok = new Set(gelijk);
  for (const w of (rijen.weggevallen || []).filter(x => x.doel === doel && !vanEigen(x))) {
    const k = rijen.find(r => r.sleutel === w.sleutel);
    if (k && plek(k) === plek(w)) continue;
    const o = W.oordeel(w.gat);
    if (!o.lokaal) { uit.push({ rij: plek(w), stap: w.gat.stap, opdracht: w.gat.opdracht, soortReden: o.soortReden, waarom: o.reden }); continue; }
    if (!k || !hierRij(k, gelijk)) {
      uit.push({ rij: plek(w), stap: w.gat.stap, opdracht: w.gat.opdracht,
        soortReden: !k ? 'weggevallen' : k.stand === 'voorziening' ? 'voorziening' : k.soortReden || (k.oordeel || {}).soortReden,
        waarom: k ? 'dezelfde opdracht als ' + plek(k) + ', en die draait hier niet: ' + k.waarom : 'dubbele sleutel, zonder rij in het plan' });
      continue;
    }
    /* Draait de tweeling hier in de vorm van een laag (het merk), dan deze ook:
       het is dezelfde vorm. */
    if (gelijk.has(plek(k) + ' ' + doel)) gelijkOok.add(plek(w) + ' ' + doel);
    weg.push({ gat: w.gat, doel, stand: k.stand, replay: k.replay, sleutel: w.sleutel });
  }
  rijen = rijen.concat(weg);
  gelijk = gelijkOok;
  /* Een stap die de eigen route in een andere vorm speelt (herstelronde 6): de
     afbouw, die hier niet zakt waar de keten zakt. De na-controle volgt hier
     dus op een andere afbouw dan in de keten. */
  for (const s of eigen && route ? route.anders || [] : [])
    uit.push({ rij: eigen.werkstroom + ':' + s.regel, stap: s.stap, opdracht: s.opdracht, soortReden: 'runnersluiting',
      waarom: 'de route speelt deze stap, maar in een andere vorm dan de keten: ' + s.anders });
  for (const s of route ? (route.na || []).filter(x => x.doel === doel) : [])
    uit.push({ rij: 'release-image.yml:' + s.regel, stap: s.stap, opdracht: s.opdracht, soortReden: 'runnersluiting',
      waarom: 'de route speelt deze stap in dezelfde vorm, maar na release-image.yml:' + s.na.regel + ' (' + s.na.opdracht +
        '), die zij in een andere vorm speelt: waar die stap in de keten zakt, draait deze daar niet, en hier keurt hij wat een andere ' +
        'handeling achterliet. Die andere vorm: ' + s.na.anders });
  /* Hier draait een rij als het plan hem draait (niet in een replay), als de
     Slotsuite hem dekt, of als een laag hem in zijn vorm draait (het merk).
     Een keer per regel van de YAML: de benen van een matrix zijn dezelfde rij. */
  const hier = r => r.stand === 'gedekt' || (r.stand === 'draait' && !r.replay) || (NIET_HIER.includes(r.stand) && gelijk.has(plek(r) + ' ' + doel));
  const ondiep = new Set();
  for (const r of rijen) {
    if (r.doel !== doel || !hier(r) || vanEigen(r) || ondiep.has(plek(r))) continue;
    const d = checkoutVan(r.gat, werkstromen || []);
    if (d === null || d === '0') continue;
    ondiep.add(plek(r));
    uit.push({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht, soortReden: 'checkout',
      waarom: 'ondiepe checkout: de keten haalt in deze job alleen ' + (d === '1' ? 'de commit' : /^\d+$/.test(d) ? 'de laatste ' + d + ' commits' : 'een diepte die een expressie is') +
        ' op (fetch-depth ' + d + ', zonder tags), en hier draait de rij in de werkboom met de hele geschiedenis' });
  }
  const ingericht = new Set();
  for (const r of rijen) {
    if (r.doel !== doel || !hier(r) || vanEigen(r) || ingericht.has(plek(r))) continue;
    const mist = inrichtingMist(r.gat, werkstromen || []);
    if (!mist.length) continue;
    ingericht.add(plek(r));
    uit.push({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht, soortReden: 'jobinrichting',
      waarom: 'de job ' + mist.join(', en ') + ' voor deze rij' });
  }
  /* WAT DE RIJ LAADT, LEEST EEN WAARDE VAN DE RUNNER (herstelronde 6,
     scripts/lib/runnersluiting.js). De rij draait hier, ook in een replay of
     als tweeling, maar een bestand in de sluiting leest CI, GITHUB_* of
     RUNNER_*, en niemand ging na wat die lezing beslist: dat deel kan hier een
     andere tak nemen. Een keer per regel van de YAML, soort `runnersluiting`. */
  /* Een rij die hier alleen in de vorm van een laag draait (het merk), laadt
     wat de benen van die laag laden: een ijking per been, niet de vereniging. */
  const sluitingVan = r => NIET_HIER.includes(r.stand) && (merkSluiting || new Map()).has(plek(r) + ' ' + doel)
    ? merkSluiting.get(plek(r) + ' ' + doel) : r.gat.runnerSluiting || [];
  const geladen = new Set();
  for (const r of rijen) {
    if (r.doel !== doel || !hierRij(r, gelijk) || geladen.has(plek(r)) || !sluitingVan(r).length) continue;
    geladen.add(plek(r));
    uit.push({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht, soortReden: 'runnersluiting',
      waarom: 'wat de rij laadt, leest een waarde die de runner in elke stap zet en die hier niet bestaat: ' +
        W_RS.tekst(sluitingVan(r)) + '; wat die lezing beslist, is niet nagegaan, en hier kan dat deel een andere tak nemen' });
  }
  const reeksen = new Set();
  for (const r of rijen) {
    if (r.doel !== doel || r.stand !== 'draait' || !r.replay || !r.replay.kandidaat.length || reeksen.has(r.replay.reeks)) continue;
    reeksen.add(r.replay.reeks);
    uit.push({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht, soortReden: 'kandidaat',
      waarom: 'kandidaat = workflowrevisie; de binding is lokaal een tautologie (' + r.replay.kandidaat.join(' en ') +
        ' is in de replay van ' + r.replay.reeks + ' HEAD van een wegwerpwerkboom)' });
  }
  /* Per job een keer, met elke invoer die een rij van dit doel daar met zijn
     standaardwaarde speelt. */
  const standaard = new Map();
  for (const r of rijen) {
    if (r.doel !== doel || r.stand !== 'draait' || !r.replay || !(r.replay.standaard || []).length) continue;
    const s = standaard.get(r.replay.reeks) || { r, invoer: new Set() };
    for (const x of r.replay.standaard) s.invoer.add(x);
    standaard.set(r.replay.reeks, s);
  }
  for (const [reeks, { r, invoer }] of standaard)
    uit.push({ rij: plek(r), stap: r.gat.stap, opdracht: r.gat.opdracht, soortReden: 'standaard',
      waarom: 'invoer = standaardwaarde; de keten kan de job ook met een andere waarde starten (' + [...invoer].sort().join(' en ') +
        ' in de replay van ' + reeks + ', de start met de hand waarin niemand iets invult)' });
  return uit;
}

/* DE MAAT VAN LOKAAL (eigenaarsbesluit van 21 december 2026, 's avonds, via
   meerkeuze: "Volledige lokale ronde"). Een mechanisme telt als lokaal als de
   volledige lokale ronde het op het referentieprofiel (D1) draait of de
   Slotsuite het dekt: scripts/ci-lokaal.js met --alle (zoals de optie het
   noemde: ongeveer 2,5 uur; gemeten is die duur niet, zie de grens). Zo
   telde main het altijd (plan({ alle: true })), en zo stond het in D4: de
   herspeelde jobs tellen als lokaal en draaien nooit in de gewone ronde. De
   opdracht staat hier op een plek, VOLLEDIGE_RONDE, en ketenPlan leest geen
   vlag van de Slotsuite. --eis-schoon verandert het plan niet maar de uitslag:
   een rij die bij de start op deze machine zou draaien en niet liep, en een
   boom die de ronde zelf vuil maakte, laten de ronde zakken
   (scripts/ci-lokaal.js eindcode). Een rij die deze ladder op het
   referentieprofiel telt, maar waarvoor hier een voorziening ontbreekt, staat
   bij de start niet als `draait`: hij blijft NIET GEDRAAID, en de ronde
   eindigt ONBEWEZEN met exit 0. De volledige ronde peilt het profiel niet,
   zoals de keten-laag van de Slotsuite dat wel doet (laagMist). Een exit 0
   van die ronde zegt dus niet dat alles wat hier als lokaal telt, ook
   draaide (naherstel 1 van de maat, tegenkeuring).

   DE SLOTSUITE DRAAIT DIE RONDE NIET. Haar keten-laag draait scripts/ci-lokaal.js
   zonder --alle en met de grens van elke andere stap (90 minuten), zoals op
   main (scripts/slotsuite.js KETENSTAP); meer dekt "zoals op main" niet.
   Verder is de laag strenger dan op main, waar ze kaal scripts/ci-lokaal.js
   draaide zonder eisen: --eis-schoon, de eisen die haar rijen vragen, en
   webkit, waarmee het referentieprofiel groeide (referentieprofiel hieronder,
   naherstel 2 van de maat, tegenkeuring). Wat alleen onder --alle draait,
   draait dus in de volledige lokale ronde en niet in de Slotsuite; daarom
   staat het strengere getal ernaast (gewoneRondePlan,
   telling.alleenKetenGewoneRonde). */
const VOLLEDIGE_RONDE = Object.freeze(['scripts/ci-lokaal.js', '--eis-schoon', '--alle']);
const LOKAAL_HIER = ['draait', 'gedekt', 'dubbel'];
function planBasis(lagen, aanwezig) {
  return { gedekt: require('./ci-lokaal.js').gewoneRonde(lagen), voorziening: profielOordeel(aanwezig), register: false };
}
function ketenPlan(lagen, aanwezig) {
  const ci = require('./ci-lokaal.js');
  return ci.plan(Object.assign(ci.planOpties(VOLLEDIGE_RONDE.slice(1)), planBasis(lagen, aanwezig)));
}

/* HET STRENGERE GETAL: ALLEEN DE KETEN-STAP VAN DE SLOTSUITE. De stap van een
   harde laag die scripts/ci-lokaal.js start, geeft de vlaggen (planOpties:
   alleen --alle en --eis-schoon, de rest weigert). Een rij uit het hele plan
   (`vol`, ketenPlan) die niet in die ronde staat, of elke rij als geen harde
   laag ci-lokaal draait, is hier `niet-lokaal`, soort `buiten-de-ronde`. Wat
   de Slotsuite zelf dekt (`gedekt`), draait zij ook zonder ci-lokaal. Alleen
   voor het strengere getal (telling.alleenKetenGewoneRonde, en per sport
   standGewoneRonde met staatGewoneRonde en stapGewoneRonde): de stand, de
   graad en lokaalNiet van een sport lezen dit plan niet. */
function gewoneRondePlan(lagen, aanwezig, vol) {
  const ci = require('./ci-lokaal.js');
  const stappen = lagen.filter(l => l.hard).flatMap(l => l.stappen || [])
    .filter(s => Array.isArray(s[1]) && Array.isArray(s[1][1]) && s[1][1][0] === 'scripts/ci-lokaal.js');
  if (stappen.length > 1) throw new Error('meer dan een harde stap draait scripts/ci-lokaal.js: ' + stappen.map(s => s[0]).join(', '));
  const opties = stappen.length ? ci.planOpties(stappen[0][1][1].slice(1)) : null;
  const alles = vol || ketenPlan(lagen, aanwezig);
  if (opties && opties.alle) return alles;
  const sleutel = r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.sleutel;
  const ronde = new Map((opties ? ci.plan(Object.assign({}, opties, planBasis(lagen, aanwezig))) : []).map(r => [sleutel(r), r]));
  const uit = alles.map(r => {
    const eigen = ronde.get(sleutel(r));
    if (eigen) return eigen;
    if (!LOKAAL_HIER.includes(r.stand) || r.stand === 'gedekt') return r;
    return Object.assign(Object.create(Object.getPrototypeOf(r)), r, { stand: 'niet-lokaal', soortReden: 'buiten-de-ronde',
      waarom: opties ? 'deze rij staat alleen in het hele plan (--alle), en de Slotsuite draait scripts/ci-lokaal.js zonder'
        : 'geen harde laag van de Slotsuite draait scripts/ci-lokaal.js' });
  });
  uit.weggevallen = alles.weggevallen;
  return uit;
}

/* WELKE DOELEN DRAAIEN HIER, met dit plan. Een doel van de Slotsuite
   (`lokaal`), of een doel met een rij die draait, gedekt is of dubbel, of dat
   de route van de kwalificatie speelt. Daarna valt eraf wat de Slotsuite in
   een andere vorm draait dan elke rij van de keten (`andereVorm`, zie meet).
   Een functie, zodat de telling en het strengere getal dezelfde regel lezen. */
function wieLokaal(rijen, { keten, lokaal, gelijk, route }) {
  const bereik = new Set();
  const onherleid = new Set(lokaal);
  const herleidingen = new Map();
  for (const rij of rijen) {
    if (!LOKAAL_HIER.includes(rij.stand) || !rij.doel) continue;
    bereik.add(rij.doel);
    // Een gedekte rij draait niet zelf: de Slotsuite draait dat doel, zonder herleiding.
    const h = rij.stand === 'gedekt' ? [] : (rij.gat && rij.gat.herleiding) || [];
    if (!h.length) { onherleid.add(rij.doel); continue; }
    const lijst = herleidingen.get(rij.doel) || [];
    for (const x of h) lijst.push({ rij: rij.gat.werkstroom + ':' + rij.gat.regel, naam: x.naam, atoom: x.atoom, waarde: x.waarde, vorm: x.vorm });
    herleidingen.set(rij.doel, lijst);
  }
  for (const d of route ? route.doelen : []) { bereik.add(d); onherleid.add(d); }
  const hier = new Set([...keten.values()].filter(r => lokaal.has(r.doel) || bereik.has(r.doel)).map(r => r.doel));
  const alleenHerleid = new Set([...herleidingen.keys()].filter(d => !onherleid.has(d)));
  const eigenRoute = doel => DEELS_LOKAAL[doel] ? DEELS_LOKAAL[doel](route) : null;
  const andereVorm = new Map();
  for (const doel of [...hier]) {
    const eigen = eigenRoute(doel);
    const van = rijen.filter(x => x.doel === doel);
    if (!van.length || van.some(x => hierRij(x, gelijk) || (eigen && x.gat.werkstroom === eigen.werkstroom && x.gat.job === eigen.job))) continue;
    hier.delete(doel);
    andereVorm.set(doel, [...new Map(van.map(x => [x.gat.werkstroom + ':' + x.gat.regel, { rij: x.gat.werkstroom + ':' + x.gat.regel,
      stap: x.gat.stap, opdracht: x.gat.opdracht, soortReden: x.stand === 'voorziening' ? 'voorziening' : x.soortReden || (x.oordeel || {}).soortReden,
      waarom: x.waarom }])).values()]);
  }
  return { hier, andereVorm, herleidingen, alleenHerleid };
}

/* `lagen` is er voor de toetsen: een andere Slotsuite, en dus een ander profiel. */
function meet(opties) {
  const o = opties || {};
  let lagen = o.lagen;
  /* EEN SLOTSUITE DIE NIET LAADT, LAAT DEZE METER ZAKKEN (herstelronde 5).
     slotsuite.js leidt bij het laden veel af uit ci.yml, en elk daarvan kan
     weigeren. Hier stond een catch met een lege lijst lagen: dan meet de
     ladder zonder melding met een leeg profiel, en daalt deelsLokaalRijen. */
  if (!lagen) {
    try { lagen = require('./slotsuite.js').LAGEN; } catch (e) { throw new Error('de bewijsladder kan de Slotsuite niet laden (scripts/slotsuite.js): ' + e.message, { cause: e }); }
    if (!Array.isArray(lagen)) throw new Error('de bewijsladder kan de Slotsuite niet laden (scripts/slotsuite.js): geen LAGEN');
  }
  const keten = ketenPoorten();
  const lokaal = slotsuiteDoelen(lagen);
  for (const doel of lokaal) {
    const r = keten.get(doel) || { doel, keten: new Set(), aanleiding: new Set(), lokaal: false };
    r.lokaal = true;
    keten.set(doel, r);
  }
  for (const r of keten.values()) if (lokaal.has(r.doel)) r.lokaal = true;

  /* Een poort die de keten draait, telt als lokaal bereikbaar als de volledige
     lokale ronde hem draait of de Slotsuite hem dekt: het plan van
     VOLLEDIGE_RONDE (ketenPlan, eigenaarsbesluit van 21 december 2026). Dat is
     niet wat de keten-laag van de Slotsuite draait: die draait
     scripts/ci-lokaal.js zonder --alle, en wat alleen onder --alle draait,
     draait in de volledige lokale ronde. Hoeveel er in alleenKeten zou staan
     als alleen die keten-laag telde, staat ernaast (alleenKetenGewoneRonde).

     GOOIT HET PLAN, DAN ZAKT DEZE METER MEE. Hier stond eerst een catch die dan
     alleen de Slotsuite liet tellen: "strenger", maar stil, en dan springt
     alleenKeten omhoog zonder dat er aan de keten iets veranderde. Een meter
     die zijn invoer niet kan lezen, meet niet streng maar niets
     (BEWIJSMACHINE.md, BM-B: onleesbaar is niet afwezig).

     HET PLAN OP HET REFERENTIEPROFIEL en niet op deze machine: de voorzieningen
     komen uit wat de Slotsuite eist, en de duur van een vorige ronde hier
     (.cilokaal) bepaalt de volgorde niet. */
  const aanwezig = referentieprofiel(lagen);
  let rijen, gewoon;
  try { rijen = ketenPlan(lagen, aanwezig); gewoon = gewoneRondePlan(lagen, aanwezig, rijen); }
  catch (e) { throw new Error('de bewijsladder kan het lokale plan niet afleiden (scripts/ci-lokaal.js): ' + e.message, { cause: e }); }
  const gelijk = gelijkvormVan(lagen);
  const merkSluiting = merkSluitingVan(lagen);
  const route = kwalificatieRoute(lagen);
  const werkstromen = W.werkstromen();
  for (const g of route ? route.gelijk : []) gelijk.add(g);
  /* EEN HERLEIDE RIJ TELT, MAAR ZEGT IN WELKE VORM. Waar scripts/lib/werkstroom.js
     een ketenwaarde herleidt (de lege base.sha van push en workflow_dispatch),
     draait hier de vorm die de keten bij die gebeurtenissen draait, en niet de
     PR-vorm. Dat hoort in het register bij het mechanisme te staan; anders leest
     "lokaal" als "de PR-vergelijking is nagespeeld". `alleenHerleid` houdt bij
     welke doelen hier UITSLUITEND via zo'n rij lokaal zijn.

     EEN STAP VAN DE SLOTSUITE IS NOG GEEN RIJ VAN DE KETEN (herstelronde 5).
     slotsuiteDoelen neemt elk script in een stap mee, in welke vorm ook. Heeft
     een doel rijen in de keten en draait er hier niet een (`hierRij`), dan
     draait de Slotsuite iets anders dan de keten, en het doel telt als keten.
     Die rijen staan bij het mechanisme in `andereVorm`. Zo telden
     scripts/beproeving.js en scripts/toetsroutes.js lokaal terwijl elke rij in
     lokaalNiet stond. Een doel zonder rij in de keten houdt wat het had.
     Beide in wieLokaal, zodat het strengere getal dezelfde regel leest. */
  const { hier, andereVorm, herleidingen, alleenHerleid } = wieLokaal(rijen, { keten, lokaal, gelijk, route });
  for (const r of keten.values()) r.lokaal = hier.has(r.doel);
  /* HET STRENGERE GETAL, uit dezelfde meting: dezelfde doelen, Slotsuite,
     werkstromen en profiel, met het plan van alleen de keten-stap van de
     Slotsuite (gewoneRondePlan). Dezelfde regels voor wat hier draait
     (wieLokaal), voor wat lokaal ontbreekt (lokaalNietVan), voor de stand van
     een sport (standVan) en voor de klasse (KK.deel, hieronder). */
  const strikt = wieLokaal(gewoon, { keten, lokaal, gelijk, route });

  const gebruikt = new Set();
  const sporten = LADDER.map(sport => {
    const mechanismen = [];
    for (const r of [...keten.values()].sort((a, b) => a.doel.localeCompare(b.doel))) {
      if (!sport.patronen.some(p => p.test(r.doel))) continue;
      gebruikt.add(r.doel);
      const bewijs = bewijsVan(r.doel);
      /* `lokaalGewoneRonde` (naherstel 2 van de maat, tegenkeuring,
         eerlijkheid): of het mechanisme ook lokaal telde als alleen de
         keten-stap van de Slotsuite telde (strikt, hierboven). Zonder dit
         stond een mechanisme dat alleen onder --alle draait, kaal als
         "beide". Alleen zichtbaar, net als standGewoneRonde. */
      const m = { meetwijze: 'bronplan', uitvoeringsbewijs: { stand: 'onbekend', bron: null }, doel: r.doel, lokaal: !!r.lokaal, lokaalGewoneRonde: strikt.hier.has(r.doel), keten: [...r.keten].sort(),
        aanleiding: [...r.aanleiding].sort(), register: bewijs.register, stempel: bewijs.stempel, grond: bewijs.grond };
      if ((bewijs.verouderdTegen || []).length) m.verouderdTegen = bewijs.verouderdTegen;
      const niet = lokaalNietVan(r.doel, !!r.lokaal, rijen, gelijk, route, werkstromen, merkSluiting);
      if (niet.length) m.lokaalNiet = niet;
      if (andereVorm.has(r.doel)) m.andereVorm = andereVorm.get(r.doel);
      if (r.lokaal && herleidingen.has(r.doel)) {
        m.herleiding = herleidingen.get(r.doel);
        m.alleenHerleid = alleenHerleid.has(r.doel);
      }
      mechanismen.push(m);
    }
    const { stand, waarom } = standVan(mechanismen);
    /* DE STAND OP DE STRENGERE MAAT staat ernaast (naherstel 1 van de maat,
       tegenkeuring, eerlijkheid): wat de stand zou zijn als alleen de
       keten-stap van de Slotsuite telde. Zonder dit las `staat` in het
       register als "de Slotsuite bewijst deze sport", ook voor een sport die
       alleen staat door rijen die alleen onder --alle draaien. Alleen
       zichtbaar: de stand, de graad en elke norm lezen het niet. */
    const standGewoneRonde = standVan(mechanismen.map(m => {
      const x = Object.assign({}, m, { lokaal: strikt.hier.has(m.doel) });
      const niet = lokaalNietVan(m.doel, x.lokaal, gewoon, gelijk, route, werkstromen, merkSluiting);
      if (niet.length) x.lokaalNiet = niet; else delete x.lokaalNiet;
      return x;
    })).stand;
    /* De graad staat NAAST de stand en vervangt hem niet: de stand zegt of dit
       soort bewijs bestaat, de graad hoe hard het is. Twee assen, nooit een
       cijfer. */
    const { graad, graadWaarom } = graadSport(mechanismen);
    return { id: sport.id, naam: sport.naam, wat: sport.wat, stand, standGewoneRonde, waarom, graad, graadWaarom,
      mechanismen: mechanismen.map((m) => Object.assign({}, m, { graad: graadVan(m) })) };
  });

  /* WAT VAN NATURE ALLEEN IN DE KETEN KAN (eigenaarsbesluit D3, 21 december
     2026, scripts/lib/ketenklasse.js). Een mechanisme dat hier niet draait,
     krijgt `ketenEigen` als zijn rijen een klasse uit de gesloten verzameling
     bewijzen; anders is het lokaliseerbaar. Beide blijven in alleenKeten tellen. De stand
     en de graad lezen dat veld niet: een keten-eigen mechanisme draait hier niet,
     en dat blijft het voor zijn sport. Per doel een keer: een doel kan op meer
     sporten staan, en zijn rijen zijn dezelfde. */
  const nietHier = new Map(sporten.flatMap(s => s.mechanismen).filter(m => !m.lokaal).map(m => [m.doel, m]));
  const klassen = KK.deel([...nietHier.values()].map(m => ({ doel: m.doel, slotsuite: andereVorm.has(m.doel),
    rijen: rijen.filter(x => x.doel === m.doel).concat((rijen.weggevallen || []).filter(x => x.doel === m.doel)) })),
  { werkstromen, profiel: aanwezig });
  for (const s of sporten) for (const m of s.mechanismen) {
    const k = !m.lokaal && klassen.get(m.doel);
    if (k && k.klasse) m.ketenEigen = k;
  }
  /* De klasse op de strengere maat (strikt, hierboven). */
  const striktKlassen = KK.deel([...new Set(sporten.flatMap(s => s.mechanismen).map(m => m.doel))].filter(d => !strikt.hier.has(d))
    .map(doel => ({ doel, slotsuite: strikt.andereVorm.has(doel),
      rijen: gewoon.filter(x => x.doel === doel).concat((gewoon.weggevallen || []).filter(x => x.doel === doel)) })),
  { werkstromen, profiel: aanwezig });
  const striktKeten = m => !strikt.hier.has(m.doel);
  const striktLokaliseerbaar = m => striktKeten(m) && !(striktKlassen.get(m.doel) || {}).klasse;

  const zonderTrede = [...keten.values()].filter(r => !gebruikt.has(r.doel))
    .map(r => ({ doel: r.doel, keten: [...r.keten].sort(), lokaal: !!r.lokaal }))
    .sort((a, b) => a.doel.localeCompare(b.doel));

  /* HET PROFIEL STAAT BIJ DE UITSLAG, en in het register in het stempel
     (registerInhoud hieronder): het getal geldt voor dit profiel, en een ander
     profiel is een besluit en geen andere machine. */
  const profiel = { soort: 'referentie', aanwezig };

  /* Per doel een keer: een doel kan op meer sporten staan. */
  const perDoel = f => new Map(sporten.flatMap(s => s.mechanismen).map(m => [m.doel, f(m)])).values();
  const telling = {
    mechanismen: gebruikt.size,
    sporten: sporten.length,
    staat: sporten.filter(s => s.stand === 'staat').length,
    stap: sporten.filter(s => s.stand === 'stap').length,
    jaren: sporten.filter(s => s.stand === 'jaren').length,
    /* Per GRAAD, naast per stand. Nooit opgeteld: het zijn twee assen. */
    graadBewezen: sporten.filter(s => s.graad === 'bewezen').length,
    graadGemeten: sporten.filter(s => s.graad === 'gemeten').length,
    graadVermoed: sporten.filter(s => s.graad === 'vermoed').length,
    graadOnbekend: sporten.filter(s => s.graad === 'onbekend').length,
    /* De bestaande alleenKeten-velden blijven de volledige noemer tellen.
       Classificatie verklaart ontbrekende lokale routes, zonder de grens te
       veranderen. De uitsplitsing is aanvullend; Totaal blijft een alias. */
    alleenKetenLokaliseerbaar: new Set(sporten.flatMap(s => s.mechanismen.filter(m => !m.lokaal && !m.ketenEigen).map(m => m.doel))).size,
    ketenEigen: new Set(sporten.flatMap(s => s.mechanismen.filter(m => !m.lokaal && m.ketenEigen).map(m => m.doel))).size,
    alleenKeten: new Set(sporten.flatMap(s => s.mechanismen.filter(m => !m.lokaal).map(m => m.doel))).size,
    alleenKetenTotaal: new Set(sporten.flatMap(s => s.mechanismen.filter(m => !m.lokaal).map(m => m.doel))).size,
    vermeldingenAlleenKetenLokaliseerbaar: sporten.reduce((n, s) => n + s.mechanismen.filter(m => !m.lokaal && !m.ketenEigen).length, 0),
    vermeldingenKetenEigen: sporten.reduce((n, s) => n + s.mechanismen.filter(m => !m.lokaal && m.ketenEigen).length, 0),
    vermeldingenAlleenKeten: sporten.reduce((n, s) => n + s.mechanismen.filter(m => !m.lokaal).length, 0),
    vermeldingenAlleenKetenTotaal: sporten.reduce((n, s) => n + s.mechanismen.filter(m => !m.lokaal).length, 0),
    /* WAT alleenKeten ZOU ZIJN ALS ALLEEN DE KETEN-STAP VAN DE SLOTSUITE
       TELDE (eigenaarsbesluit van 21 december 2026). De maat is de volledige
       lokale ronde (VOLLEDIGE_RONDE); wat alleen onder --alle draait, draait
       niet in de Slotsuite, en dit getal zegt hoeveel dat scheelt. Geen
       norm: een zichtbaar getal naast alleenKeten. */
    alleenKetenGewoneRondeLokaliseerbaar: new Set(sporten.flatMap(s => s.mechanismen.filter(striktLokaliseerbaar).map(m => m.doel))).size,
    vermeldingenAlleenKetenGewoneRondeLokaliseerbaar: sporten.reduce((n, s) => n + s.mechanismen.filter(striktLokaliseerbaar).length, 0),
    alleenKetenGewoneRonde: new Set(sporten.flatMap(s => s.mechanismen.filter(striktKeten).map(m => m.doel))).size,
    vermeldingenAlleenKetenGewoneRonde: sporten.reduce((n, s) => n + s.mechanismen.filter(striktKeten).length, 0),
    /* De sporten op die maat (standGewoneRonde per sport). Geen norm. */
    staatGewoneRonde: sporten.filter(s => s.standGewoneRonde === 'staat').length,
    stapGewoneRonde: sporten.filter(s => s.standGewoneRonde === 'stap').length,
    zonderTrede: zonderTrede.length,
    /* Telt als lokaal, maar mist lokaal een deel van de keten (`lokaalNiet`
       bij het mechanisme). Zelf geen norm: een zichtbaar getal, zodat de
       daling van alleenKeten niet leest als volledige gelijkwaardigheid. De
       tand zit op het getal hieronder. */
    deelsLokaal: new Set(sporten.flatMap(s => s.mechanismen.filter(m => (m.lokaalNiet || []).length).map(m => m.doel))).size,
    /* Hoeveel rijen van de keten die mechanismen samen lokaal missen, per
       doel een keer. Dit is wel een norm (bewijsDeelsLokaalRijen in
       NORM.json, alleen omlaag): een mechanisme dat uit alleenKeten naar
       deels lokaal schuift, laat dit getal stijgen, en dat is dan een
       versoepeling met een notitie en geen gratis daling.
       RIJEN EN GEEN REDENEN (tegenkeuring ronde 8). Een rij kan om twee
       redenen hier niet draaien (een ondiepe checkout en een lezing van de
       runner), en dan stond hij er twee keer in. Viel er een reden weg
       terwijl de rij nog steeds niet lokaal draait, dan daalde de ratel. Nu
       telt elke rij (regel en opdracht) per doel een keer; de redenen staan
       ernaast in deelsLokaalRedenen, zodat er niets uit het zicht valt. */
    deelsLokaalRijen: [...perDoel(m => new Set((m.lokaalNiet || []).map(x => x.rij + ' ' + x.opdracht)).size)].reduce((a, b) => a + b, 0),
    deelsLokaalRedenen: [...perDoel(m => (m.lokaalNiet || []).length)].reduce((a, b) => a + b, 0),
    /* Telt als lokaal, maar alleen in een herleide vorm (`herleiding` bij het
       mechanisme). Ook geen norm: zichtbaar, zodat een daling die uit een
       herleiding komt niet leest als een daling uit dezelfde handeling. */
    herleid: new Set(sporten.flatMap(s => s.mechanismen.filter(m => m.alleenHerleid === true).map(m => m.doel))).size
  };
  const t = telling;
  const alleenVol = sporten.filter(s => s.stand === 'staat' && s.standGewoneRonde !== 'staat').map(s => s.id);
  return { meetwijze: 'bronplan', lokaleBeschikbaarheid: 'gepland',
    uitvoeringsbewijs: { stand: 'onbekend', bron: null }, sporten, zonderTrede, profiel,
    /* WAT DIT REGISTER AANTOONT staat er als `uitleg` naast de `grens`, want
       scripts/meetkeuring.js leest ze samen: een uitleg zonder grens leest als
       een dekkende garantie, een grens zonder uitleg zegt niet waarover. */
    uitleg: 'Welk bewijsmechanisme op welke sport van de bewijsladder staat, afgeleid uit de '
      + 'keten in .github/workflows en uit de scripts zelf. Per sport de stand (staat, een stap '
      + 'weg, bestaat niet) en per mechanisme waar uitvoering is gepland: lokaal, in de keten, of beide. Werkelijke uitvoering is niet vastgesteld.',
    /* WAT DEZE UITSLAG NIET AANTOONT, en dat hoort in het REGISTER en niet
       alleen in de kop van dit bestand: zonder die zin leest "6 sporten staan"
       als een dekkende garantie. test/meetkeuring.test.js dwingt het af, en
       betrapte deze meter er meteen op. */
    grens: 'De SPORTEN zijn verklaard en niet gemeten: dat een soort bewijs hier ontbreekt, ' +
      'zegt deze meter niet. Van de mechanismen erop leest hij waar uitvoering GEPLAND is. Een stempel of plan bewijst geen geslaagde run op deze kandidaat. Niet vastgesteld is ' +
      'of het bewijs dat ze leveren goed is, en niet of het genoeg is. Wat hier niet draait, telt in twee getallen met een som ' +
      '(eigenaarsbesluit D3): `ketenEigen` telt de mechanismen die van nature alleen in de keten kunnen, en elk draagt in `ketenEigen` een ' +
      'klasse uit een gesloten verzameling met per rij het bewijs (scripts/lib/ketenklasse.js: een geheim dat de rij gebruikt en zonder welk het ' +
      'script niet kan wat de rij vraagt, met een anker in de code (ZONDER_GEHEIM), een invoer die ' +
      'een andere run noemt, macOS zolang D8 niet besloten is en met een anker in de code dat het script zonder macOS niet kan wat de rij vraagt, ' +
      'of dat zijn invoer een kandidaat is die alleen een build op macOS maakt (ZONDER_MACOS, per vorm van de rij), en op een ' +
      'kleine restlijst met de code die het bewijs draagt de live productie en de duur van de GitHub-runners; wie alleen leest wat zulke mechanismen ' +
      'in zijn job maken, erft hun klasse, en `producent` noemt ze); `alleenKeten` telt het volledige totaal, `alleenKetenLokaliseerbaar` de rest, ' +
      'wat hier kan draaien maar het nog niet doet. De erfregel (triage) en de grond INVOER (native-release attest en verify) zijn lezingen ' +
      'van deze tak en geen besluit van de eigenaar; INVOER geldt alleen met de grendel van de erfregel, en de echte release-native.yml ' +
      'haalt die niet, dus telt native-release in alleenKeten. Een download van een andere run telt voor INVOER alleen als elke upload met ' +
      'die naam in de werkstromen van deze boom van een build op macOS komt; welke versie van de werkstroom die andere run draaide, is ' +
      'lokaal niet na te gaan, en dat is een deel van de lezing. ' +
      'DE MAAT VAN LOKAAL is een besluit van de eigenaar (21 december 2026, \'s avonds, via meerkeuze: "Volledige lokale ronde"): een ' +
      'mechanisme telt als lokaal als `' + VOLLEDIGE_RONDE.join(' ') + '` het op het referentieprofiel draait, of als de Slotsuite het dekt: ' +
      'de volledige lokale ronde (zoals de optie het noemde: ongeveer 2,5 uur; gemeten is die duur niet, zie hieronder). Een rij die ' +
      'deze ladder op het profiel telt, maar waarvoor op de machine van de ronde een voorziening ontbreekt, blijft NIET GEDRAAID, en de ronde ' +
      'eindigt ONBEWEZEN met exit 0: een exit 0 van die ronde zegt niet dat alles wat lokaal telt, ook draaide. ' +
      'Zo telde main het altijd, en zo staat het in D4: de herspeelde jobs tellen als lokaal en ' +
      'draaien nooit in de gewone ronde. Wat alleen onder --alle draait (de herspeelde jobs en de rijen van werkstromen die niet op een pull ' +
      'request draaien: gepland, met de hand of op een releasetag), draait NIET in de Slotsuite maar in die volledige lokale ronde: de ' +
      'keten-laag van de Slotsuite draait scripts/ci-lokaal.js zonder --alle en met de grens van elke andere stap (90 minuten), zoals op main; ' +
      'meer dekt "zoals op main" niet: verder is de laag strenger dan op main, met --eis-schoon, met de eisen die haar rijen vragen, en met ' +
      'webkit, waarmee het referentieprofiel groeide (`profiel`). Daarom staat het strengere getal ernaast, uit ' +
      'dezelfde meting: hier is alleenKeten ' + t.alleenKeten + ', en als alleen de keten-stap van de Slotsuite telde, was het ' +
      t.alleenKetenGewoneRonde + ' (`alleenKetenGewoneRonde`; vermeldingen ' + t.vermeldingenAlleenKeten + ' en ' +
      t.vermeldingenAlleenKetenGewoneRonde + '). Voor de sporten ook: hier staan er ' + t.staat + ' en zijn er ' + t.stap + ' een stap weg, ' +
      'en als alleen de keten-stap van de Slotsuite telde, stonden er ' + t.staatGewoneRonde + ' en waren er ' + t.stapGewoneRonde +
      ' een stap weg (`staatGewoneRonde` en `stapGewoneRonde`; per sport `standGewoneRonde`). ' +
      (alleenVol.length ? 'Alleen door de volledige lokale ronde staan: ' + alleenVol.join(', ') + '.' : 'Geen sport staat alleen door de volledige lokale ronde.') +
      ' Per mechanisme zegt `lokaalGewoneRonde` of het ook lokaal telde als alleen de keten-stap van de Slotsuite telde; een lokaal ' +
      'mechanisme zonder dat veld draait alleen in de volledige lokale ronde en niet in de Slotsuite, en de tabel zegt dat erbij.' +
      ' Afgewezen: "Alleen wat de Slotsuite draait" en "Slotsuite draait --alle mee". Hoe lang een ' +
      'volle ronde duurt, is hier niet gemeten: de proefdraai van 21 december 2026 duurde samen ongeveer 143 minuten, waarvan 84 de meetronde, ' +
      'die ook onder --alle niet meer draait (soort `producent`), en de rest was geen volle ronde (tot-crash, backupcontainerproef en wetwacht ' +
      'zakten binnen twee minuten, en de herspeelde job norm stopte na de norm). ' +
      'De donorverkenning splitste 29 doelen in 19 lokaliseerbare en 10 keten-eigen doelen. Dat donortotaal lag boven de bestaande grens21; ' +
      'de uitsplitsing is geen normverbetering en geen uitgevoerde proef op deze kandidaat. ' +
      'Heeft een doel een rij zonder klasse (een artefact uit dezelfde run, een voorziening, een ' +
      'tweede checkout, een besluit dat nog open staat), dan telt het in alleenKeten. `alleenKetenTotaal` is de som, en de stand en de graad van ' +
      'een sport veranderen er niet door: een keten-eigen mechanisme draait hier niet. Een klasse zegt waarom het hier niet kan, niet dat het ' +
      'bewijs goed is. Waarom een rij hier niet draait, staat in het plan van de lokale keten (node scripts/ci-lokaal.js --lijst --alle). Een mechanisme dat de ' +
      'Slotsuite draait, maar waarvan geen rij van de keten hier draait, telt ook als keten: die rijen staan erbij in `andereVorm`; zo\'n andere vorm ' +
      'is een ander experiment en laat een bewezen klasse staan (`ketenEigen.andereVorm`), maar maakt niets keten-eigen. `deelsLokaal` telt de mechanismen die lokaal draaien maar ' +
      'minder doen dan de keten; wat er lokaal ontbreekt staat per mechanisme in `lokaalNiet`, afgeleid uit het plan van de lokale keten: ' +
      'elke rij die hier niet draait, min een rij die een laag van de Slotsuite in dezelfde vorm draait, en elke rij die hier met de hele ' +
      'geschiedenis draait terwijl zijn job in de keten ondiep uitcheckt (soort `checkout`), of met node_modules en de node van het profiel terwijl ' +
      'zijn job voor die rij geen pakketten installeert of geen node met setup-node zet (soort `jobinrichting`), en elke rij die hier draait terwijl ' +
      'wat hij laadt CI, GITHUB_* of RUNNER_* leest, een waarde die hier niet bestaat (soort `runnersluiting`, scripts/lib/runnersluiting.js). ' +
      'Wat hij laadt, is zijn require-sluiting, elk bestand dat een bestand daarin letterlijk als kind start (spawn, exec, execFile of fork), ' +
      'behalve een kind met een eigen omgeving dat met zijn code in EIGEN_OMGEVING staat, ' +
      'en wat een loper (LOPERS) of starter (KINDEREN) daarin als kind start; een kind dat een ander script via een variabele start, ' +
      'volgt deze meter niet. ' +
      'Beslist zo\'n lezing aantoonbaar over de uitslag (een programma dat de job niet neerzet), dan is de rij hier een andere handeling en telt hij niet. ' +
      '`deelsLokaalRijen` telt die rijen, elke rij (regel en opdracht) per doel een keer, ook als hij om twee redenen hier niet draait; ' +
      '`deelsLokaalRedenen` telt de redenen; ' +
      'dat een rij er niet staat, zegt alleen dat het plan en de Slotsuite hem hier draaien, niet dat de uitslag gelijk is. `herleid` telt de mechanismen die ' +
      'lokaal alleen draaien doordat een ketenwaarde is herleid tot de waarde die de keten zelf bij een andere gebeurtenis geeft; ' +
      'welke waarde, en in welke vorm, staat per mechanisme in `herleiding`. Dat is niet de PR-vorm. Een job die scripts/ci-lokaal.js met --alle ' +
      'in zijn geheel herspeelt (scripts/lib/jobreplay.js), draait op HEAD: de kandidaat is daar de workflowrevisie, en dat staat per mechanisme ' +
      'in `lokaalNiet` (soort `kandidaat`); een job die een invoer met zijn standaardwaarde leest, speelt hij niet (dat staat buiten D4, tot de eigenaar het besluit). Het getal hangt niet af van de machine: ' +
      'een voorziening telt als aanwezig als een harde laag van de Slotsuite haar eist (`profiel`, uit `eist` in scripts/slotsuite.js), ' +
      'ook waar ze hier ontbreekt; PostgreSQL en Redis eist geen laag en tellen dus niet in het profiel. De lange route van de kwalificatie ' +
      '(scripts/kwalificatie.js --lokaal --afbouw in de Slotsuite) speelt de rijen van de job `image` tot de na-controle in dezelfde vorm en ' +
      'start daarvoor zelf de diensten van die job; die rijen tellen zo, behalve de afbouw: die speelt de route in een andere vorm ' +
      '(de job zet geen coturn neer, soort `runnersluiting`), en hij telt dus als keten. `npm run ci:lokaal` peilt de machine wel echt. ' +
      'Een gestempeld register dat ouder is ' +
      'dan een register dat zijn meter leest (`verouderdTegen`), draagt een sport niet. En er staat met opzet geen samengesteld eindoordeel ' +
      'onder deze tabel (KEURING.md par. 5).',
    telling };
}

/* WAT DE TABEL PER MECHANISME ZEGT. Een lokaal mechanisme dat de keten-stap
   van de Slotsuite niet draait (`lokaalGewoneRonde` false), draait alleen in
   de volledige lokale ronde, en dat staat erbij: anders leest "beide" als "de
   Slotsuite draait dit" (naherstel 2 van de maat, tegenkeuring, eerlijkheid). */
function etiketVan(m) {
  if (m.meetwijze === 'bronplan') return 'gepland: ' +
    etiketVan({ ...m, meetwijze: undefined }) + '; uitvoering onbekend';
  if (!m.keten.length) return 'alleen lokaal';
  if (!m.lokaal) return m.ketenEigen ? 'alleen de keten, keten-eigen (' + m.ketenEigen.klasse + ')' : 'ALLEEN DE KETEN';
  const vol = m.lokaalGewoneRonde ? '' : ', alleen in de volledige lokale ronde en niet in de Slotsuite';
  if ((m.lokaalNiet || []).length) return 'beide' + vol + ', lokaal DEELS (' + m.lokaalNiet.length + ' stap(pen) alleen in de keten)';
  if ((m.herleiding || []).length) return 'beide' + vol + (m.alleenHerleid ? ', lokaal alleen in de ' : ', lokaal ook in de ') +
    [...new Set(m.herleiding.map(h => h.vorm))].join(', ') + '-vorm';
  return 'beide' + vol;
}

/* WAT IN HET REGISTER KOMT. Het profiel staat in het stempel, naast de commit en
   de node: het hoort bij de meting en niet bij de ladder (D1). */
function registerInhoud(uitslag, stempel) {
  const { profiel, ...rest } = uitslag;
  return Object.assign({ stempel: Object.assign({}, stempel, { profiel }) }, rest);
}

/* LOOPT HET REGISTER ACHTER? (stap 13 van de mijlpaal, 20 december 2026)

   --controle keek eerst alleen of de restbak was gegroeid. Dan kon
   BEWIJSLADDER.json 21 zeggen terwijl een verse meting 23 gaf, en
   scripts/norm.js leest juist dat getal voor de ratel op bewijsAlleenKeten (en
   ketenEigen voor bewijsKetenEigen, deelsLokaalRijen voor
   bewijsDeelsLokaalRijen): een register dat achterloopt,
   zet die ratels op een getal dat de code niet meer heeft, en niemand ziet het.
   Nu gaat de hele telling tegen een verse meting, en het profiel ook.

   Dat kan pas sinds het referentieprofiel (D1): het getal hangt niet meer af van
   wat er op deze machine staat, dus een verschil is het register en niet de
   machine. Een ander profiel is een besluit (een harde laag van de Slotsuite
   eist iets anders), en dan loopt het register ook achter: zijn getal geldt
   voor het profiel in zijn stempel. Een stempel zonder profiel is van voor D1.

   Geen oordeel hier, alleen de verschillen: `register` false als er niets te
   lezen was, `gegroeid` de doelen zonder sport die het register niet kende,
   `profiel` en `telling` wat er staat tegen wat er gemeten is. */
function controle(uitslag, oud) {
  if (!oud) return { register: false, gegroeid: [], profiel: null, telling: [], semantiek: false };
  const gegroeid = uitslag.zonderTrede.filter(z => !(oud.zonderTrede || []).some(o => o.doel === z.doel));
  const was = (oud.stempel || {}).profiel || null;
  const zelfde = !!was && was.soort === uitslag.profiel.soort &&
    JSON.stringify(was.aanwezig) === JSON.stringify(uitslag.profiel.aanwezig);
  const t = oud.telling || {};
  const telling = [...new Set(Object.keys(uitslag.telling).concat(Object.keys(t)))]
    .filter(k => t[k] !== uitslag.telling[k]).map(k => ({ sleutel: k, register: t[k], vers: uitslag.telling[k] }));
  const betekenis = u => ({ meetwijze: u.meetwijze, lokaleBeschikbaarheid: u.lokaleBeschikbaarheid,
    uitvoeringsbewijs: u.uitvoeringsbewijs, sporten: (u.sporten || []).map(s => ({ id: s.id, stand: s.stand,
      standGewoneRonde: s.standGewoneRonde, graad: s.graad, mechanismen: (s.mechanismen || []).map(m => ({
        doel: m.doel, meetwijze: m.meetwijze, uitvoeringsbewijs: m.uitvoeringsbewijs, graad: m.graad })) })) });
  const semantiek = JSON.stringify(betekenis(oud)) !== JSON.stringify(betekenis(uitslag));
  return { register: true, gegroeid, profiel: zelfde ? null : { register: was, vers: uitslag.profiel }, telling, semantiek };
}

module.exports = { ketenPlan, gewoneRondePlan, VOLLEDIGE_RONDE, LADDER, meet, bewijsVan, standVan, REGISTER , graadVan, graadSport, GRADEN, referentieprofiel, profielOordeel, registerInhoud, kwalificatieRoute,
  controle, inrichtingMist, hierRij, lokaalNietVan, gelijkvormVan, merkSluitingVan, etiketVan };

/* ==========================================================================
   DE UITVOER
   ========================================================================== */
if (require.main === module) {
  const argv = process.argv.slice(2);
  const uitslag = meet();
  /* GEEN process.exit NA EEN GROTE UITVOER. Naar een BESTAND gaat dat goed
     (node schrijft dan synchroon), naar een PIPE niet: de poortwacht verloor zo
     twee derde van 484 KB -- geldige tekst, kapotte JSON, exitcode 0. Met
     exitCode loopt de pijp eerst leeg. De proef in test/meetkeuring.test.js
     met de naam `pipe` betrapte deze meter daar prompt op. */
  if (argv.includes('--json')) { console.log(JSON.stringify(uitslag, null, 2)); return; }

  if (argv.includes('--controle')) {
    /* --tegen <pad> leest een ander register, voor test/bewijsladder.test.js; het
       echte blijft het standaardpad. Lezen, nooit schrijven. */
    const i = argv.indexOf('--tegen');
    if (i >= 0 && !argv[i + 1]) { console.error('--tegen vraagt het pad van een register.'); process.exitCode = 2; return; }
    const pad = i >= 0 ? path.resolve(argv[i + 1]) : REGISTER;
    const naam = path.basename(pad);
    let oud = null;
    try { oud = JSON.parse(fs.readFileSync(pad, 'utf8')); } catch (e) { if (!e || e.code !== 'ENOENT') throw e;}
    const c = controle(uitslag, oud);
    if (!c.register) { console.error('Geen ' + naam + ' om tegen te vergelijken -- draai: npm run bewijsladder:vast'); process.exitCode = 1; return; }
    if (c.gegroeid.length) {
      console.error('De keten draait bewijs dat op geen enkele sport staat (' + c.gegroeid.length + '):');
      for (const z of c.gegroeid) console.error('  - ' + z.doel + '  [' + z.keten.join(', ') + ']');
      console.error('\nGeef het een sport in scripts/bewijsladder.js, of leg uit waarom het er geen heeft.\n');
      process.exitCode = 1;
    }
    /* Elke regel draagt "loopt achter": scripts/registerklopt.js toont alleen de
       regels met dat merk of met "draai: npm run", en dan hoort elk verschil er
       te staan en niet alleen de kop. */
    const toon = w => w === undefined || w === null ? '(ontbreekt)' : typeof w === 'object' ? (w.aanwezig || []).join(', ') : String(w);
    if (c.profiel) console.error(naam + ' loopt achter op het profiel (' + toon(c.profiel.register) + ' vastgelegd, ' +
      toon(c.profiel.vers) + ' gemeten): het getal geldt voor het profiel in het stempel');
    for (const v of c.telling) console.error(naam + ' loopt achter op telling.' + v.sleutel + ' (' + toon(v.register) + ' vastgelegd, ' +
      toon(v.vers) + ' gemeten)');
    if (c.semantiek) console.error(naam + ' loopt achter op bronplan- of uitvoeringsbetekenis; een plan is geen uitgevoerde proef');
    if (c.profiel || c.telling.length || c.semantiek) {
      console.error('draai: npm run bewijsladder:vast op een schone boom, en commit het register.');
      process.exitCode = 1;
    }
    if (process.exitCode) return;
    console.log('De bewijsladder klopt met de keten en met ' + naam + ': ' + uitslag.telling.mechanismen + ' mechanismen op ' +
      uitslag.telling.sporten + ' sporten, ' + uitslag.zonderTrede.length + ' zonder sport, ' + uitslag.telling.alleenKetenTotaal +
      ' alleen in de keten (' + uitslag.telling.alleenKetenLokaliseerbaar + ' lokaliseerbaar, ' + uitslag.telling.ketenEigen + ' keten-eigen), op het profiel ' +
      uitslag.profiel.aanwezig.join(', ') + ' (ongewijzigd).');
    return;
  }

  console.log('\n' + K.vet + 'DE BEWIJSLADDER' + K.uit + K.dim +
    ' -- bronplan van verklaarde sporten en geplande mechanismen; uitvoering onbekend' + K.uit + '\n');
  for (const s of uitslag.sporten) {
    const kleur = s.stand === 'staat' ? K.groen : s.stand === 'jaren' ? K.rood : K.geel;
    /* DE GRAAD STAAT ERNAAST EN NIET ERACHTER. Een sport kan `staat` zijn en
       toch maar `vermoed` dragen: het soort bewijs bestaat, maar de zwakste
       premisse draagt zijn uitslag niet. Wie alleen de stand leest, leest de
       sterkste premisse -- en dat was de fout. */
    const gk = s.graad === 'bewezen' ? K.groen : s.graad === 'onbekend' ? K.rood : K.geel;
    console.log('  ' + kleur + s.stand.padEnd(6) + K.uit + gk + s.graad.padEnd(9) + K.uit +
      ' ' + K.vet + s.naam + K.uit + K.dim + ' -- ' + s.wat + K.uit);
    if (s.graad !== 'bewezen') console.log('         ' + K.dim + s.graadWaarom + K.uit);
    console.log('         ' + K.dim + s.waarom + K.uit);
    if (s.standGewoneRonde !== s.stand) console.log('         ' + K.geel + 'als alleen de keten-stap van de Slotsuite telde: ' + s.standGewoneRonde +
      K.uit + K.dim + ' (wat hem draagt, draait alleen in de volledige lokale ronde)' + K.uit);
    for (const m of s.mechanismen)
      console.log('         ' + (m.lokaal ? '  ' : K.geel + '! ' + K.uit) + m.doel.replace(/^scripts\//, '').padEnd(30) +
        K.dim + etiketVan(m) +
        (m.register ? '  -> ' + m.register + (m.stempel === true ? ' (gestempeld' +
          ((m.verouderdTegen || []).length ? ', maar ouder dan ' + m.verouderdTegen.join(', ') : '') + ')'
          : m.stempel === false ? ' (zonder stempel)' : ' (STAAT HIER NIET)') : '  -> geen register') + K.uit);
    console.log('');
  }
  if (uitslag.zonderTrede.length) {
    console.log('  ' + K.geel + 'ZONDER SPORT' + K.uit + K.dim + ' -- de keten draait dit en de ladder kent het niet:' + K.uit);
    for (const z of uitslag.zonderTrede) console.log('    ' + z.doel.padEnd(38) + K.dim + z.keten.join(', ') + K.uit);
    console.log('');
  }
  const t = uitslag.telling;
  console.log('  ' + t.staat + ' staat, ' + t.stap + ' een stap weg, ' + t.jaren + ' bestaat niet; ' +
    t.alleenKetenTotaal + ' mechanisme(n) draaien alleen in de keten (' + t.alleenKetenLokaliseerbaar + ' lokaliseerbaar, ' + t.ketenEigen +
    ' keten-eigen), ' + t.deelsLokaal + ' lokaal maar niet volledig (' +
    t.deelsLokaalRijen + ' stap(pen) alleen in de keten), ' +
    t.herleid + ' lokaal alleen in een herleide vorm, ' + t.zonderTrede + ' zonder sport.');
  console.log('  ' + K.dim + 'Als alleen de keten-stap van de Slotsuite telde: ' + t.staatGewoneRonde + ' staat, ' + t.stapGewoneRonde +
    ' een stap weg, en ' + t.alleenKetenGewoneRonde + ' in totaal alleen in de keten.' + K.uit);
  console.log('  ' + K.dim + 'Er staat met opzet geen samengesteld oordeel onder deze tabel (KEURING.md par. 5).' + K.uit + '\n');

  /* ALLEEN OP EEN SCHONE BOOM (stap 13). --controle houdt dit register nu tegen
     een verse meting, en een register van een boom met ongecommitte code hoort
     bij geen commit: dan zakt de controle op de volgende boom, of hij slaagt
     op een getal dat nergens is vastgelegd. Weigert de poort, dan blijft het
     oude register staan en zakt de opdracht. RTG_METEN_OP_VUILE_BOOM=1 is de
     uitgeschreven ontsnapping van scripts/lib/stempel.js. */
  if (argv.includes('--vastleggen')) {
    const { stempel, eisSchoneBoom, magSchrijven } = require('./lib/stempel');
    if (magSchrijven(eisSchoneBoom('de bewijsladder'), REGISTER)) {
      fs.writeFileSync(REGISTER, JSON.stringify(registerInhoud(uitslag, stempel()), null, 2) + '\n');
      console.log('  BEWIJSLADDER.json geschreven.\n');
    } else process.exitCode = 1;
  }
}

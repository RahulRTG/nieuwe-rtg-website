const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const functies = require('../server/functies');
const maakScanner = require('../server/kern/magnaat-capabilities');
const bronnen = require('../server/kern/magnaat-capabilities-bronnen');

const root = path.join(__dirname, '..');

test('de controlebrug telt alleen met aangesloten en uitgegeven zelftest', t => {
  const fs = require('node:fs'), os = require('node:os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-controlebrug-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const files = ['server/kern/magnaat-controle.js', 'server/kern/magnaat-controle/proeven.js', 'public/apps/magnaat.html'];
  for (const f of files) {
    fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
    fs.copyFileSync(path.join(root, f), path.join(tmp, f));
  }
  const hoofd = path.join(tmp, files[0]), proef = path.join(tmp, files[1]);
  const oorspronkelijk = fs.readFileSync(hoofd, 'utf8'), deel = fs.readFileSync(proef, 'utf8');
  const meet = () => require('../server/kern/magnaat-dekkingsmatrix')({ root: tmp }).api(
    { route: '/api/health', bestand: 'server/routes/health.js' }, { id: 'techniek', toewijzing: 'regel' }, 'medewerker').signalen.controleSpelbrug;
  assert.equal(meet(), true);
  fs.writeFileSync(hoofd, oorspronkelijk.replace("require('./magnaat-controle/proeven')", "require('./losgekoppeld')"));
  assert.equal(meet(), false, 'een los bestand is geen aangesloten zelftest');
  fs.writeFileSync(hoofd, oorspronkelijk.replace('taakZet, zelftest, planGaten, beschikbaar', 'taakZet, planGaten, beschikbaar'));
  assert.equal(meet(), false, 'een niet uitgegeven zelftest is geen bruikbare brug');
  fs.writeFileSync(hoofd, oorspronkelijk);
  fs.writeFileSync(proef, deel.replace('function zelftest(', 'function verwijderd('));
  assert.equal(meet(), false, 'de aangesloten module moet de zelftest werkelijk bevatten');
});

test('de Capability Graph leest apps, routes, werkprocessen en kantoren rechtstreeks uit de RTG-code', () => {
  const graph = maakScanner({ root, functies }).scan();
  assert.ok(graph.cijfers.apps >= 150, 'alle echte app-pagina’s worden gevonden');
  assert.ok(graph.cijfers.apiActies >= 1500, 'de echte API-deuren worden gevonden');
  assert.ok(graph.cijfers.werkprocessen >= 500, 'routes worden tot procesfamilies gebundeld');
  assert.ok(graph.cijfers.kantoren >= 29, 'afdelingen en specialistische kamers worden gevonden');
  assert.ok(graph.cijfers.ongedekteApiActies > 0, 'de scanner toont wat het functieregister nog mist');
  assert.ok(graph.cijfers.controlepunten >= 2500, 'iedere API, app, functie en procesfamilie krijgt een controlepunt');
  assert.ok(graph.cijfers.dekkingspercentage > 0 && graph.cijfers.dekkingspercentage < 100,
    'gevonden code wordt niet meer ten onrechte als honderd procent gekoppeld gemeld');
  assert.equal(graph.dekkingsmatrix.dimensies.length, 11, 'alle bestuurlijke dekkingsassen staan in de matrix');
  assert.ok(graph.dekkingsmatrix.metGaten > 0, 'onbewezen koppelingen blijven zichtbaar als werk');
  assert.equal(graph.dekkingsmatrix.dimensies.find(d => d.id === 'kantoor').percentage, 100,
    'ieder codepunt heeft een expliciete bestaande RTG-kantoorruimte');
  assert.equal(graph.dekkingsmatrix.dimensies.find(d => d.id === 'economie').percentage, 100,
    'ieder economisch relevant punt is aan de spel-economie gekoppeld');
  assert.equal(graph.apps.some(a => a.pad === '/apps/kantoren.html'), true);
  assert.equal(graph.kantoren.some(k => k.id === 'klantenservice'), true);
  assert.equal(graph.workflows.some(w => w.familie === '/api/office/bank' && w.actieAantal >= 20), true);
  assert.equal(graph.controlepunten.some(p => p.route === '/api/office/bank' && p.kantoor.id === 'bank'), true);
  assert.equal(graph.controlepunten.some(p => p.route === '/api/office/redactie' && p.kantoor.id === 'redactie'), true);
  assert.equal(graph.controlepunten.some(p => p.route === '/api/office/weefsel' && p.kantoor.id === 'stad'), true);
  assert.equal(graph.controlepunten.some(p => p.route === '/api/member/magnaat' && p.kantoor.id === 'controleregister'), true);
  const kantoorIds = new Set(graph.kantoren.map(k => k.id));
  assert.equal(graph.controlepunten.some(p => p.kantoor.toewijzing === 'regel' && !kantoorIds.has(p.kantoor.id)), false,
    'een expliciete regel mag nooit naar een niet-bestaande kamer wijzen');
  assert.equal(graph.controlepunten.some(p => p.kantoor.toewijzing === 'terugval'), false,
    'de kantoormatrix bevat geen stil vangnet meer');
  assert.equal(graph.controlepunten.find(p => p.soort === 'api' && p.route === '/api/health').dekking.waarden.economie, null,
    'een technische healthcheck krijgt geen verzonnen geld-effect');
  assert.equal(graph.controlepunten.find(p => p.soort === 'api' && p.route === '/api/techniek/controle/integriteit').dekking.waarden.economie, null,
    'de permanente herstelbediening blijft bestuurlijk, ook als een woorddeel economisch lijkt');
  assert.equal(graph.controlepunten.find(p => p.soort === 'api' && p.route === '/api/office/bank').dekking.waarden.economie, true,
    'een bankroute loopt wel door de spel-economie');
  assert.ok(graph.controlepunten.every(p => p.dekking && Array.isArray(p.dekking.ontbreekt)),
    'ieder codepunt krijgt automatisch een controleerbare dekkingskaart');
  assert.ok(graph.controlepunten.filter(p => p.soort === 'scherm').every(p =>
    p.dekking.waarden.gameplay === true && p.signalen.schermbrug === true),
  'ieder bestaand appscherm opent via de aantoonbaar geïsoleerde Magnaat-schermbrug');
  assert.equal(graph.dekkingsmatrix.dimensies.find(d => d.id === 'gameplay').percentage, 100,
    'ook technische codepunten zijn interactief via de Controleregister-spelbrug');
  const health = graph.controlepunten.find(p => p.soort === 'api' && p.route === '/api/health');
  assert.equal(health.signalen.functiespel, false, 'een healthcheck wordt geen verzonnen eindgebruikersmissie');
  assert.equal(health.signalen.controleSpelbrug, true);
  assert.equal(health.dekking.waarden.gameplay, true, 'maar blijft wel veilig bestuurbare gameplay');
  assert.ok(graph.workflows.every(w => w.bronstand && w.dekking && w.dekking.waarden),
    'ieder gegroepeerd werkproces krijgt stand, rollen en dekkingsvelden');
});

test('een expliciete realistische werkroute maakt alleen de genoemde codefamilie groen', () => {
  const graph = maakScanner({ root, functies,
    volledigeWerkprocessen: [{ codeFamilies: ['/api/office/bank'] }]
  }).scan();
  const bank = graph.workflows.find(w => w.familie === '/api/office/bank');
  const ander = graph.workflows.find(w => w.familie !== '/api/office/bank');
  assert.equal(bank.dekking.waarden.werkroute, true);
  assert.equal(ander.dekking.waarden.werkroute, false, 'een generiek scenario is nog geen volledige werkroute');
});

test('dezelfde code levert een stabiele vingerafdruk en geen dynamische nepkamer op', () => {
  const scanner = maakScanner({ root, functies });
  const a = scanner.scan();
  const b = scanner.scan();
  assert.equal(a.vingerafdruk, b.vingerafdruk);
  assert.equal(a.kantoren.some(k => /esc\(|[+'$]/.test(k.naam)), false);
});

const nativeBin = process.env.RTG_CAPABILITY_RUST_BIN || path.join(root, 'motor/target/release/rtg-motor');
function metEnv(waarden, werk) {
  const oud = {};
  for (const [naam, waarde] of Object.entries(waarden)) {
    oud[naam] = process.env[naam];
    if (waarde === undefined) delete process.env[naam];
    else process.env[naam] = String(waarde);
  }
  try {
    return werk();
  } finally {
    for (const [naam, waarde] of Object.entries(oud)) {
      if (waarde === undefined) delete process.env[naam];
      else process.env[naam] = waarde;
    }
  }
}

test('de native broncodescan is byte-voor-byte gelijk en doorloopt schaduw en canary veilig', () => {
  const javascript = bronnen.scan(root, {
    RTG_CAPABILITY_RUST_MODE: 'uit', RTG_CAPABILITY_RUST_BIN: nativeBin
  });
  const schaduw = bronnen.scan(root, {
    RTG_CAPABILITY_RUST_MODE: 'schaduw', RTG_CAPABILITY_RUST_BIN: nativeBin
  });
  const canary = bronnen.scan(root, {
    RTG_CAPABILITY_RUST_MODE: 'canary', RTG_CAPABILITY_RUST_BIN: nativeBin,
    RTG_CAPABILITY_RUST_CANARY_PCT: '100', RTG_CAPABILITY_RUST_CANARY_KEY: 'toets'
  });
  assert.deepEqual(schaduw.apps, javascript.apps);
  assert.deepEqual(schaduw.endpoints, javascript.endpoints);
  assert.equal(schaduw.motor.bron, 'javascript');
  assert.equal(schaduw.motor.pariteit, true);
  assert.equal(canary.motor.bron, 'rust');
  assert.equal(canary.motor.pariteit, true);
  assert.equal(canary.motor.canaryGekozen, true);
});

/* De bronscanner volgt een mount en leest een half adres niet als heel adres.
   Op een wegwerpboom, zodat de bewering over de VORM gaat en niet over wat er
   vandaag toevallig in server/ staat; en door beide motoren, want de Rust-
   tweeling moet dezelfde afleiding doen of de pariteit valt om. Mutatie (RAAK):
   haal gemounteEndpoints() uit scanEndpoints -> de foundation-routes ontbreken;
   haal wordtAangevuld() weg -> `POST /api/spel/` verschijnt. */
test('de bronscanner volgt app.use-mounts door de requires en noemt geen half adres', () => {
  const fs = require('fs');
  const os = require('os');
  const boom = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bronscan-'));
  const schrijf = (rel, tekst) => {
    fs.mkdirSync(path.dirname(path.join(boom, rel)), { recursive: true });
    fs.writeFileSync(path.join(boom, rel), tekst);
  };
  try {
    schrijf('public/apps/a.html', '<title>A</title>');
    schrijf('server/opzet/mount.js', "const rtf = require('../stichting');\napp.use('/api/stichting', rtf.router);\n");
    schrijf('server/stichting.js', "const ctx = require('./stichting/basis')();\nrequire('./stichting/gezin')(ctx);\nrouter.get('/health', h);\n");
    schrijf('server/stichting/basis.js', 'module.exports = () => ({ router });\n');
    schrijf('server/stichting/gezin.js', "module.exports = ({ router }) => {\n  router.post('/gezin/maak', auth, h);\n  router.post('/gezin/' + naam, h);\n};\n");
    schrijf('server/los.js', "router.post('/los', h);\n");
    schrijf('server/spel.js', "for (const naam of n) app.post('/api/spel/' + naam, auth, h);\napp.get('/api/spel/stand', h);\n");
    /* De twee samengestelde vormen: een const als voorvoegsel, en een
       eigenschap uit een lijst als voorvoegsel. Plus de tegenhangers: een
       voorvoegsel dat geen /api/ is, en een samenstelling die verder wordt
       aangevuld -- geen van beide is een route. */
    schrijf('server/scim.js', "const ANDER = '/scim';\nconst BASIS = '/api/scim/v2';\napp.get(BASIS + '/Users', remmen, scimAuth, h);\napp.delete(BASIS + '/Users/:id', remmen, scimAuth, h);\napp.get(ANDER + '/los', h);\napp.post(BASIS + '/Users/' + id, h);\n");
    schrijf('server/post.js', "for (const p of [{ pad: '/api/member/post', poort: auth }, { pad: '/api/supplier/post', poort: supplierAuth }]) {\n  app.post(p.pad + '/stuur', p.poort, h);\n}\n");

    const js = bronnen.scan(boom, { RTG_CAPABILITY_RUST_MODE: 'uit' });
    const sleutels = js.endpoints.map(e => e.sleutel);
    for (const s of ['GET /api/scim/v2/Users', 'DELETE /api/scim/v2/Users/:id', 'POST /api/member/post/stuur', 'POST /api/supplier/post/stuur']) {
      assert.ok(sleutels.includes(s), 'een samengesteld adres (voorvoegsel + rest) wordt gelezen: ' + s + ' -- ' + sleutels.join(', '));
    }
    assert.equal(js.endpoints.find(e => e.sleutel === 'POST /api/supplier/post/stuur').bestand, 'server/post.js');
    assert.equal(sleutels.some(s => s.includes('/scim/los')), false, 'een voorvoegsel buiten /api/ levert geen route');
    assert.equal(sleutels.some(s => s.startsWith('POST /api/scim/v2/Users')), false, 'een samenstelling die verder wordt aangevuld is geen route');
    const gezin = js.endpoints.find(e => e.sleutel === 'POST /api/stichting/gezin/maak');
    assert.ok(gezin, 'een relatieve route op de gemounte router krijgt het voorvoegsel van de mount: ' + sleutels.join(', '));
    assert.equal(gezin.bestand, 'server/stichting/gezin.js');
    assert.equal(gezin.toegang, 'member');
    assert.ok(sleutels.includes('GET /api/stichting/health'), 'ook in de gemounte module zelf');
    assert.ok(sleutels.includes('GET /api/spel/stand'), 'een volledig adres blijft gezien');
    assert.equal(sleutels.includes('POST /api/spel/'), false, 'een string die met + wordt aangevuld is geen route');
    assert.equal(sleutels.some(s => s.includes('/los')), false, 'een router die nergens gemount is krijgt geen verzonnen voorvoegsel');
    assert.equal(sleutels.some(s => s.startsWith('POST /api/stichting/gezin/') && s !== 'POST /api/stichting/gezin/maak'), false);

    const schaduw = bronnen.scan(boom, { RTG_CAPABILITY_RUST_MODE: 'schaduw', RTG_CAPABILITY_RUST_BIN: nativeBin });
    assert.equal(schaduw.motor.pariteit, true, 'de Rust-tweeling doet dezelfde afleiding');
  } finally {
    fs.rmSync(boom, { recursive: true, force: true });
  }
});

test('capability-noodstop en een kapotte binary vallen aantoonbaar terug naar JavaScript', () => {
  const nood = bronnen.scan(root, {
    RTG_RUST_ALLES_UIT: '1', RTG_CAPABILITY_RUST_MODE: 'motor',
    RTG_CAPABILITY_RUST_BIN: '/bestaat/bewust/niet'
  });
  const kapot = bronnen.scan(root, {
    RTG_CAPABILITY_RUST_MODE: 'motor', RTG_CAPABILITY_RUST_BIN: '/bestaat/bewust/niet'
  });
  assert.equal(nood.motor.globaleNoodstop, true);
  assert.equal(nood.motor.reden, 'globale-noodstop');
  assert.equal(nood.motor.bron, 'javascript');
  assert.equal(kapot.motor.terugval, true);
  assert.equal(kapot.motor.reden, 'native-fout');
});

test('de Capability Graph maakt de gekozen motorstand zichtbaar', () => {
  metEnv({
    RTG_RUST_ALLES_UIT: undefined, RTG_CAPABILITY_RUST_MODE: 'canary',
    RTG_CAPABILITY_RUST_BIN: nativeBin, RTG_CAPABILITY_RUST_CANARY_PCT: '100',
    RTG_CAPABILITY_RUST_CANARY_KEY: 'graph-toets'
  }, () => {
    const graph = maakScanner({ root, functies }).scan();
    assert.equal(graph.motor.bron, 'rust');
    assert.equal(graph.motor.pariteit, true);
  });
});

/* ============================================================================
   DE ACHTERSTAND VAN DE BRONSCANNER OP DE ROUTER -- vastgezet, niet weggepoetst.

   WAAROM DEZE TOETS ER IS. De Capability Graph leest zijn API-deuren met een
   regex over server/**.js (magnaat-capabilities-bronnen.js, API_RE). Zo'n regex
   ziet niet wat via `app.use('/api/foundation', router)` of een
   voorvoegsel-hulpje hangt. Gemeten op 17 augustus 2026: de graph kende 3679
   routes waar de router er 4191 heeft -- 510 /api/-routes gemist, waaronder alle 281 van de
   RTFoundation, en 6 die hij WEL noemt en die niet bestaan (`POST /api/geld/`,
   `POST /api/member/spel/` en de twee opzettelijke testbugs).

   Dat is dezelfde fout die in scripts/lib/routes.js is gerepareerd door de
   levende router te vragen (scripts/routekaart.js). Hier is die reparatie NIET
   gedaan, en dat is een bewuste grens: deze scanner heeft een tweelingbroer in
   Rust en scan() vergelijkt de twee op PARITEIT. De JS-kant op de router zetten
   laat die pariteit permanent driften, en dan valt de Rust-migratie stil met een
   waarschuwing. Welke kant daar wint is een besluit over die migratie en niet
   iets om in een dekkingsronde te beslissen.

   Dus zolang dat besluit niet is genomen: de achterstand mag niet GROEIEN. Wie
   een route toevoegt die de bronscanner niet ziet, ziet deze toets zakken. Zo
   staat het gat als getal in de suite in plaats van als stilte -- en wordt het
   kleiner in plaats van vergeten (dezelfde afspraak als BEREIK.json).

   MUTATIE (RAAK): de grens op 0 zetten -> zakt met de volle 512 in de melding.

   VERZET VAN 510 NAAR 546 OP 21 AUGUSTUS 2026, en met de oorzaak erbij zodat
   het geen getal blijft dat niemand meer kan plaatsen. Het gat is niet nieuw en
   niet breder geworden: het is dezelfde blinde vlek, evenredig meegegroeid met
   het huis. De samenvoeging van 24 takken bracht 36 foundation-routes mee.

   WAT DE SCANNER NIET ZIET, EN WAAROM. Hij eist dat het pad in de bron met
   `/api/` begint. De foundation- en schoolrouters registreren RELATIEF
   (`router.post('/gezin/maak')`) en worden gemount op /api/foundation; in de
   bron staat dus nergens het volledige adres. Alle 546 gemiste routes zijn van
   die vorm. Dat is te repareren -- de mount-prefix per router afleiden -- maar
   het raakt de pariteit met de Rust-tweelingbroer hierboven, en dat is het
   besluit dat hier expres niet wordt genomen.

   EN VAN 546 NAAR 576 OP 25 AUGUSTUS 2026, bij het samenvoegen van main (+50
   commits: de App Store, SCIM, de tenant- en beschermstandrondes). Weer dezelfde
   blinde vlek en geen nieuwe: ik heb de 576 geteld en gegroepeerd, en ze vallen
   in zeven families die ALLEMAAL relatief registreren op een gemounte router --
   foundation 341, supplier 85, member 80, rtf 43, scim 15, office 6, techniek 6.
   Geen enkele daarvan schrijft zijn volledige adres in de bron, dus geen enkele
   is voor deze scanner te zien. Wie dit getal ooit weer ziet stijgen zonder dat
   die groepering klopt, kijkt naar iets anders en hoort niet dit getal te
   verzetten maar de oorzaak te zoeken.

   EN VAN 576 NAAR 577 OP 28 AUGUSTUS 2026 -- een route, en de groepering klopt.
   Nagegaan welke: `POST /api/foundation/kosten`, wat een gezin zijn eigen
   kostenbeeld geeft. Hij staat in server/foundation/kosten.js als
   `router.post('/kosten')` op de router die op /api/foundation gemount is, dus
   hij is de 342e van de foundation-familie hierboven en precies dezelfde blinde
   vlek. Geen nieuwe vorm, geen tweede oorzaak: de andere 33 routes van deze tak
   schrijven hun volle adres wel op en worden alle 33 gewoon gezien.
   ========================================================================== */
/* EN VAN 583 NAAR 585 OP 29 SEPTEMBER 2026 (B17): POST /api/foundation/gezin/sessie/roteer
   en /intrek, in server/foundation/gezinssessie.js als router.post('/gezin/sessie/...') op de
   /api/foundation-router -- de foundation-familie hierboven, geen nieuwe vorm.
   EN VAN 585 NAAR 591 OP 4 OKTOBER 2026 (B18/B19): de zes routes van de gezinsdeur in
   server/foundation/gezinsdeur.js (gezin/code/roteer en /intrek, GET gezin/:code/gezinscode,
   gezin/stroom/ticket, gezin/sessie/verleng en gezin/passkey/weg), alle zes als router.post of
   router.get op dezelfde /api/foundation-router. /api/rtf/gezin/passkey schrijft zijn volle
   adres op en wordt gewoon gezien. */
/* EN VAN 593 NAAR 594 (stroomtickets, be127cdc1): POST /api/foundation/school/belkanaal/ticket
   in server/school/bellen.js, als router.post('/school/belkanaal/ticket') op dezelfde
   /api/foundation-router -- weer de bekende vorm. Vastgesteld door de lijst gemiste routes op
   bd424df3d (593) naast die op deze tak (594) te leggen: dit is het enige verschil. */
/* EN VAN 596 NAAR 237 GEMIST EN VAN 4 NAAR 0 SPOOK OP 18 OKTOBER 2026 -- op opdracht
   van de eigenaar ("repareer het lezen, niet de telling") en in BEIDE motoren, zodat
   de pariteit met de Rust-tweeling blijft staan; daarmee is het besluit hierboven
   genomen. De scanner volgt nu een `app.use('/api/x', naam.router)` naar de module
   die `naam` via require bindt en door alles wat die relatief laadt (de hele
   foundation-familie, 359 routes), en leest een string die met `+` wordt aangevuld
   niet meer als heel adres (de vier spoken: drie lussen en twee kopcommentaren).
   De wegwerpboomtoets hieronder bewijst beide kanten. Wat er nog mist is GEEN
   mount maar een adres dat pas bij het draaien ontstaat, in vijf vormen:
     - een lus over een object: '/api/member/spel/' + naam en '/api/rtf/spel/' + naam
       over Object.entries(ACTIES) in server/routes/spellen.js (86);
     - een lus over een lijst met paden: p.pad + '/x' in server/routes/rtmail-*.js (76);
     - een voorvoegselfabriek: maak('/api/supplier/golf', ...)('/tee', ...) in
       server/routes/clubs.js en zusters (supplier, 48);
     - een voorvoegsel als parameter: prefix + '/papieren' in server/routes/papieren-deur.js,
       aangeroepen met prefix '/api/office' en '/api/techniek' (12);
     - de SCIM-router (15).
   Elk daarvan vraagt een stukje evaluatie in plaats van lezen; dat is een volgende stap,
   en in beide motoren. */
/* EN VAN 237 NAAR 152 GEMIST OP 18 OKTOBER 2026, later die dag en weer in beide motoren:
   de scanner leest nu een SAMENGESTELD adres `<voorvoegsel> + '/rest'` zolang het
   voorvoegsel in hetzelfde bestand staat -- als `const BASIS = '/api/scim/v2'` (de
   SCIM-router, 9) of als eigenschap in een lijst, `{ pad: '/api/member/rtmail' }` naast
   `p.pad + '/stuur'` (de rtmail-lussen, 76). Nul spoken erbij; de wegwerpboomtoets
   hierboven bewijst de twee vormen en hun twee tegenhangers. Wat overblijft (152) is
   van de andere drie vormen: de spellenlus over Object.entries (86), de
   voorvoegselfabriek maak() (48), prefix als parameter (12), en zes SCIM-groepsroutes
   die buiten scim.js worden gebouwd. */
/* DE TWEE GETALLEN STAAN SINDS 6 OKTOBER 2026 IN NORM.json (meters
   `bronscannerGemist` en `bronscannerSpook`) en niet meer als constante hier.
   De geschiedenis hierboven blijft staan, want die is de reden van het getal.
   De laatste stand hier was 593 gemist (+2 imap/roteer, +4 foundation/les,
   +2 gezin/sessie, +6 gezinsdeur, +1 les/stroomticket, +1
   gezin/toestemming/gezondheid: allemaal de bekende vorm) en 6 spook. Een
   volgende verhoging staat als notitie in NORM.json -- met dezelfde eis als
   hierboven: noem de familie, anders kijk je naar iets anders. De telling zelf
   woont in scripts/lib/bronscannerachterstand.js, zodat scripts/norm.js exact
   hetzelfde telt. */
const { normwaarde } = require('../scripts/lib/normwaarde');
const GEMIST_MAX = normwaarde('bronscannerGemist');
const SPOOK_MAX = normwaarde('bronscannerSpook');      // routes die de bronscanner noemt en de router niet

test('de bronscanner loopt niet verder achter op de router dan is vastgelegd', () => {
  const { routerSleutels, achterstand } = require('../scripts/lib/bronscannerachterstand');
  const echt = routerSleutels(root);
  assert.ok(echt.size > 1000, 'de router geeft zijn routes (' + echt.size + ')');

  const { gescand, gemist, spook } = achterstand(echt, root);
  assert.ok(gescand > 1000, 'de bronscanner geeft routes (' + gescand + ')');

  /* De bewering staat op de TELLING en niet op een lus over de lijst: een lus
     over een lege verzameling controleert niets (LAT.md regel 9). De namen staan
     alleen in de melding. */
  assert.ok(gemist.length <= GEMIST_MAX,
    gemist.length + ' routes ziet de bronscanner niet (vastgelegd in NORM.json, bronscannerGemist: ' + GEMIST_MAX + '). ' +
    'De eerste tien:\n  ' + gemist.slice(0, 10).join('\n  ') +
    '\n\nOfwel de route staat op een vorm die de regex niet leest (een mount of een ' +
    'voorvoegsel-hulpje), ofwel de bronscanner hoort op scripts/routekaart.js te ' +
    'gaan zoals scripts/lib/routes.js dat al doet.');
  assert.ok(spook.length <= SPOOK_MAX,
    spook.length + ' routes noemt de bronscanner die de router niet heeft (vastgelegd in NORM.json, bronscannerSpook: ' +
    SPOOK_MAX + '): ' + spook.slice(0, 10).join(', '));
});

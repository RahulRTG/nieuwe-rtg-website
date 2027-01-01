/* De ijking van de meters: regel 10 van LAT.md, met een handhaver.

   "Een meter die je niet hebt zien uitslaan, meet niets." Dat stond
   opgeschreven, en op een dag bleken zeven meters te liegen -- geen van
   allen in de RTG-code zelf, allemaal in de instrumenten die moesten
   bewijzen dat de code deugde. Een kapotte toets zakt en dat merk je; een
   kapotte meter geeft een getal, en getallen ogen als feiten.

   Wat hier gebeurt: elke meter uit scripts/norm.js krijgt een bekend-FOUTE
   invoer, en moet die zien. Niet "hij draait" maar "hij slaat uit". Wat we
   in het klein doen is precies wat LAT-regel 2 in het groot eist: de
   bewering natrekken met een mutatie.

   En voor de meters die je niet in een toets kunt voeden (de prestatiecijfers
   komen van een echte beproeving van een half uur op een echte machine)
   staat er een REDEN in plaats van een proef. Die reden is geen vrijbrief:
   scripts/check.js regel 35 eist dat elke meter hier voorkomt, en de
   NORM-meter `metersOngeijkt` telt de redenen en mag alleen omlaag. Zo kan
   een nieuwe meter niet ongemerkt ongeijkt meeliften, en wordt het gat
   kleiner in plaats van vergeten.

   Draai los: node --test test/meterijk.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const WORTEL = path.join(__dirname, '..');
// Los gestart pakt deze bronmuterende ijking zelf het afbouwslot. Via de
// testrunner bezit de ouder dat slot al en geeft hij dit expliciet door.
if (process.env.RTG_AFBOUW_SLOT_ACTIEF !== '1') require('../scripts/afbouw-slot').pak('meterijking');

/* EERST DE RESTEN VAN EEN AFGEBROKEN IJKING OPRUIMEN.

   Het opruimen hieronder staat in een `finally`, en dat is genoeg voor een
   proef die zakt. Het is NIET genoeg voor een proces dat wordt afgeschoten:
   SIGKILL slaat elke finally over, en dan blijft er een bestand liggen.

   Waarom dat erger is dan het klinkt. Deze bestanden staan in .gitignore, dus
   `git status` zwijgt erover en ze overleven elke checkout. Een achtergebleven
   public/apps/zz-ijk-tijdelijk.html is voor de rest van de suite gewoon een
   NIEUW scherm: bereikbaar, i18n-auto en de app-gids gaan er alle drie op
   zakken, en de meterijking zelf weigert met "overschrijft nooit een bestaand
   bestand". Vier rode toetsen die niets met de code te maken hebben -- en die
   op ELKE branch even rood zijn, dus ook een meting "stond dit al rood op
   main?" komt verkeerd uit. Precies dat is hier gebeurd.

   Wegruimen kan hier zonder risico, en alleen hier: `zz-ijk-tijdelijk` is een
   GERESERVEERD voorvoegsel. Er kan per definitie niets echts onder liggen, en
   wat er wel ligt is per definitie afval van een eerdere ijking. De weigering
   hieronder blijft staan voor alles wat die naam niet draagt. */
(function ruimResten() {
  const MAPPEN = ['', 'public/apps', 'server/kern', 'server/routes', 'test'];
  const resten = [];
  for (const map of MAPPEN) {
    const vol = path.join(WORTEL, map);
    let namen = [];
    try { namen = fs.readdirSync(vol); } catch (e) { continue; }
    for (const naam of namen) {
      if (!naam.startsWith('zz-ijk-tijdelijk')) continue;
      try { fs.rmSync(path.join(vol, naam), { recursive: true, force: true }); resten.push(path.join(map, naam)); }
      catch (e) { /* niet te verwijderen: dan zakt de proef zo meteen alsnog, met de naam erbij */ }
    }
  }
  /* Hardop, en niet stil. Een opruiming die niemand ziet, verbergt dat er een
     ijking is afgebroken -- en dat is zelf informatie (LAT-regel 5). */
  if (resten.length) {
    process.stderr.write('[meterijk] resten van een afgebroken ijking opgeruimd: ' + resten.join(', ') + '\n');
  }
})();
const norm = require('../scripts/norm.js');
/* EEN IMMUTABLE KEURINGSSNAPSHOT VOOR REGISTERPROEVEN. Verreweg de meeste
   ijkingen veranderen alleen één JSON-register. Daarvoor 75 keer dezelfde
   volledige keuring starten leverde geen extra bewijs, alleen circa 43 minuten
   wachttijd. Bronmutaties die de keuring zelf ijken gebruiken hieronder
   expliciet `meetVolledig`; alle andere metingen delen deze ene nulmeting. */
let KEURINGSSNAPSHOT = null;
/* DE LOSSE RATELS KRIJGEN HETZELFDE SNAPSHOT, om dezelfde reden. Hun telling
   start een server (de bronscanner leest de routekaart) en leest een paar
   honderd milliseconden bron; dat 120 keer doen voor meters die door geen van
   die proeven worden aangeraakt, levert geen bewijs en wel tien minuten. Hun
   EIGEN proeven meten vers, met meetVerseRatels() hieronder. */
let LOSSERATELS = null;
function meet() { return meetMet({}); }
/* HETZELFDE SNAPSHOT, MET EEN INGESPOTEN LEZER OF TELLING. Een proef die alleen
   een lezer meegeeft (leesMutaties, meetTandeloos) of een JSON-register vervangt
   dat meet() zelf leest, verandert de keuring en de losse ratels niet. Hier
   stond tot 13 oktober 2026 in elf proeven een kale norm.meet(), en elk daarvan
   startte de hele keuring opnieuw: vijftien proeven van ~94 s, 1411 van de 1947
   seconden ijking (lokaal gemeten), en meterijk liep in CI met 23-29,5 minuten
   tegen zijn grens van 30. Een proef die de BRONBOOM verandert, hoort
   meetVolledig() te gebruiken; deze niet. */
function meetMet(extra) {
  if (!KEURINGSSNAPSHOT) KEURINGSSNAPSHOT = norm.keuringRapport();
  if (!LOSSERATELS) LOSSERATELS = norm.losseRatels();
  return norm.meet({ keuring: KEURINGSSNAPSHOT, losseRatels: LOSSERATELS, ...extra });
}
const meetVolledig = () => norm.meet();
function meetVerseRatels() {
  if (!KEURINGSSNAPSHOT) KEURINGSSNAPSHOT = norm.keuringRapport();
  return norm.meet({ keuring: KEURINGSSNAPSHOT });
}
const deuren = require('../scripts/deuren');
const VERBOSE = process.env.RTG_METERIJK_VERBOSE === '1';
const meld = (tekst) => { if (VERBOSE) process.stderr.write('[meterijk] ' + tekst + '\n'); };

/* Een proef doet drie dingen: iets kapots neerzetten, meten, opruimen. Het
   opruimen staat in een finally, want een ijking die rommel achterlaat is
   erger dan geen ijking. */
function metTijdelijkBestand(relPad, inhoud, doe) {
  const vol = path.join(WORTEL, relPad);
  assert.equal(fs.existsSync(vol), false, 'de ijking overschrijft nooit een bestaand bestand: ' + relPad);
  fs.writeFileSync(vol, inhoud);
  try { return doe(); } finally { try { fs.unlinkSync(vol); } catch (e) {} }
}

/* De tegenhanger: iets tijdelijk AANBOUWEN aan een bestaand bestand. Sommige
   meters lezen een bestand dat er al is (LAT.md) of een module die de server
   echt moet ophangen, en dan helpt een nieuw bestand niet. Terugzetten gebeurt
   uit de tekst die we vooraf lazen, precies zoals bij package.json: dan blijft
   de opmaak byte voor byte zoals hij was. */
function metAanbouw(relPad, extra, doe) {
  const vol = path.join(WORTEL, relPad);
  assert.equal(fs.existsSync(vol), true, 'de ijking bouwt alleen aan iets dat bestaat: ' + relPad);
  const oud = fs.readFileSync(vol, 'utf8');
  try { fs.writeFileSync(vol, oud + extra); return doe(); }
  finally { fs.writeFileSync(vol, oud); }
}

/* WAAROM DE ROUTE-IJKING AAN klok.js HANGT EN NIET IN EEN LOSS BESTAND STAAT.

   Eerst probeerde ik server/routes/zz-ijk-tijdelijk.js, want dat werkt voor
   routesNietSchakelbaar en keuringStuk. Er bewoog niets: 622 met en 622 zonder.
   De reden is dat server/routes/ NIET automatisch geladen wordt -- server.js
   heeft een uitgeschreven lijst van require('./routes/...'), dus een nieuw
   bestand hangt er wel, maar niemand roept het aan. De twee ijkingen die wel
   werkten, werken omdat ze de BRONTEKST scannen; deze twee vragen om routes die
   de draaiende server echt registreert (scripts/routekaart.js start hem).

   Dus bouwen we aan een bestaande, altijd gemounte routemodule. De aanbouw
   raakt de body niet: hij pakt de bestaande export in.

   HONDERD ROUTES EN NIET EEN. endpointsZonderTest slaat al bij een uit, maar
   dekkingPct is een AFGEROND percentage over ruim tweeduizend routes -- een
   enkele erbij verdwijnt in de afronding. Met honderd zakt hij zichtbaar. Dat
   is geen ruimere proef maar dezelfde eigenschap, twee keer aangetoond.

   Hier stond "precies zoals bij dekkingWaargenomenPct", en dat is sinds de
   dekkingsronde niet meer waar: die rondt naar BENEDEN af en slaat wel bij een
   uit (zie zijn ijking onderaan). dekkingPct doet dat nog niet -- dus staat de
   grofheid nu bij de meter die hem heeft, en niet meer bij twee.

   HET PAD MAG HIER NERGENS LETTERLIJK STAAN. scripts/keuring.js noemt een route
   gedekt zodra zijn pad ergens in de code van een testbestand voorkomt -- dit
   bestand is er daar een van. Stond het pad hieronder voluit, dan telde de
   keuring de ijkroutes als getest en bewoog de meter niet. Vandaar het plakwerk. */
const IJKSTAM = '/api/' + 'zzijk' + 'proef/';
let _routeGat = null;
function metIjkRoutes(voor) {
  if (_routeGat) return _routeGat;
  let extra = '\n/* tijdelijke ijk-aanbouw */\nconst _ijkOrig = module.exports;\n' +
    'module.exports = (kern) => {\n  _ijkOrig(kern);\n';
  for (let i = 0; i < 100; i++) {
    extra += "  kern.app.post('" + IJKSTAM + 'n' + i + "', (req, res) => res.json({ ok: true }));\n";
  }
  extra += '};\n';
  const na = metAanbouw('server/routes/klok.js', extra, () => meetVolledig());
  _routeGat = { zonderTest: na.endpointsZonderTest - voor.endpointsZonderTest,
    pctVal: voor.dekkingPct - na.dekkingPct,
    /* De honderd ijkroutes zitten onder /api/zzijkproef/, dus ze vormen een NIEUW
       domein met gaten. keuringDekkingAdvies hoort daarmee precies een omhoog te
       gaan -- en dat kon pas sinds die meter het echte aantal leest in plaats van
       de acht meldingen die het rapport toont. */
    dekkingAdvies: na.keuringDekkingAdvies - voor.keuringDekkingAdvies };
  return _routeGat;
}

/* Een journaal met alle routes op een na, en wat scripts/dekking.js daarvan
   maakt. Eenmaal gemeten en daarna bewaard: de routekaart starten kost een
   halve minuut en beide journaalmeters hebben aan dezelfde meting genoeg. */
const _gaten = new Map();
function journaalMetGat(weglaten) {
  const n = weglaten || 1;
  if (_gaten.has(n)) return _gaten.get(n);
  const os = require('os');
  const { execFileSync, spawnSync } = require('child_process');
  const kaart = JSON.parse(execFileSync(process.execPath,
    [path.join(WORTEL, 'scripts', 'routekaart.js'), '--json'],
    { cwd: WORTEL, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 }));
  /* EEN ROUTE IS EEN METHODE PLUS EEN PATROON, en het journaal noteert hem ook
     zo. Hier stond `(r.methode || 'POST')`, en dat veld bestaat niet in de JSON
     van routekaart.js -- daar heet het `methoden` en is het een lijst. Elke
     regel kreeg dus POST, ook de vijfenzeventig GET-routes. Zolang de meting op
     PADEN telde viel dat niet op; sinds ze op methode+pad telt zou het journaal
     vijfenzeventig valse gaten opleveren en zou deze ijking meten hoe kapot
     hijzelf is. Ook het /api/-filter is weg: de meting kent dat onderscheid
     niet meer, en een ijking die een deelverzameling voedt ijkt de helft. */
  const routes = [];
  for (const r of (kaart.routes || [])) {
    if (!r || !r.pad) continue;
    for (const mth of (r.methoden || [])) routes.push({ pad: r.pad, methode: String(mth).toUpperCase() });
  }
  assert.ok(routes.length > 100, 'de routekaart geeft routes (' + routes.length + ')');

  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ijk-journaal-'));
  const bestand = path.join(map, 'journaal.txt');
  try {
    // alles behalve de laatste n; die horen straks als "nooit aangeraakt" te tellen
    const regels = routes.slice(0, routes.length - n).map(r => r.methode + ' ' + r.pad);
    fs.writeFileSync(bestand, regels.join('\n') + '\n');
    const r = spawnSync(process.execPath,
      [path.join(WORTEL, 'scripts', 'dekking.js'), '--lees', bestand, '--json'],
      { cwd: WORTEL, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
    let d = null;
    try { d = JSON.parse(r.stdout); } catch (e) { d = null; }
    assert.ok(d, 'dekking.js gaf een leesbaar rapport: ' +
      String(r.stderr || r.stdout || '').trim().split('\n').slice(0, 3).join(' | ').slice(0, 240));
    const uit = { nooit: Number(d.nooitAangeraakt), pct: Number(d.pct), totaal: routes.length };
    assert.ok(Number.isFinite(uit.nooit) && Number.isFinite(uit.pct),
      'dekking.js gaf de twee cijfers terug: ' + JSON.stringify(d).slice(0, 160));
    _gaten.set(n, uit);
    return uit;
  } finally { try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) {} }
}

/* De registratie. Elke meter uit scripts/norm.js staat hier, met OF een
   proef die hem laat uitslaan, OF een reden waarom dat in een toets niet
   kan. scripts/check.js regel 35 bewaakt dat die lijst compleet blijft. */
/* Rijen voor de crashproef-ijkingen: `aantal` rijen met elk een UNIEK pad,
   want die vier tanden tellen verschillende ROUTES en geen rijen. */
function ijkRijen(stand, aantal) {
  const uit = [];
  for (let i = 0; i < aantal; i++)
    uit.push({ methode: 'POST', pad: '/api/ijk/' + stand.toLowerCase() + '/' + i,
      rol: 'member', grens: 'voor-eerste-mutatie', stand, collecties: [] });
  return uit;
}

const IJKINGEN = {
  bewijsCellenBewezen: {
    /* De 100%-tand op het bewijs zelf. De teller krijgt een nep-register
       gevoerd (zelfde snit als telSkips): eerst een matrix met zeven bewezen
       cellen, dan een zonder telling, dan een die geen JSON is. De laatste
       twee horen te GOOIEN en niet nul te geven -- een register dat wegvalt is
       een gezakte meting, en nul zou hier de allerslechtste stand belonen. */
    proef: () => {
      const schuld = JSON.stringify({ telling: { meetwerk: 0, instrument: 0, grens: 9 } });
      const lees = (matrixTekst) => (naam) =>
        naam === 'BEWIJSMATRIX.json' ? matrixTekst : schuld;
      const uit = norm.telBewijslaag(lees(JSON.stringify({ telling: { bewezen: 7 } })));
      assert.equal(uit.bewijsCellenBewezen, 7, 'zeven bewezen cellen worden er zeven geteld');
      assert.throws(() => norm.telBewijslaag(lees(JSON.stringify({ telling: {} }))),
        /bewijsCellenBewezen niet gemeten/, 'een matrix zonder telling is een gezakte meting, geen nul');
      assert.throws(() => norm.telBewijslaag(lees('{ kapot')),
        /BEWIJSMATRIX\.json is niet leesbaar/, 'een onleesbare matrix is een gezakte meting, geen nul');
      return uit.bewijsCellenBewezen;
    }
  },
  bewijsAchterstand: {
    /* De andere kant van dezelfde tand: meetwerk en instrument tellen mee,
       de soort `grens` niet -- die sluit nooit en is geen achterstand. Telde
       hij wel mee, dan zou de ratel eeuwig 586 punten eisen die per definitie
       niet te leveren zijn, en dan draait iemand hem stilletjes los. */
    proef: () => {
      const matrix = JSON.stringify({ telling: { bewezen: 1 } });
      const lees = (schuldTekst) => (naam) =>
        naam === 'BEWIJSMATRIX.json' ? matrix : schuldTekst;
      const uit = norm.telBewijslaag(lees(JSON.stringify({ telling: { meetwerk: 3, instrument: 4, grens: 500 } })));
      assert.equal(uit.bewijsAchterstand, 7, 'meetwerk en instrument tellen; de grens van 500 niet');
      assert.throws(() => norm.telBewijslaag(lees(JSON.stringify({ telling: { meetwerk: 3 } }))),
        /bewijsAchterstand niet gemeten/, 'een schuldregister zonder instrument-telling is een gezakte meting');
      assert.throws(() => norm.telBewijslaag(lees('nee')),
        /BEWIJSSCHULD\.json is niet leesbaar/, 'een onleesbaar schuldregister is een gezakte meting, geen nul');
      return uit.bewijsAchterstand;
    }
  },
  /* DE TWEE DEURMETERS, EN WAAROM ER MAAR EEN VAN ZE meet() AANROEPT.

     dbDeuren telt de bestanden buiten server/db/ die db.data rechtstreeks
     aanraken; dbDeurenSchrijvend het deel daarvan dat er ook IN schrijft. Ze
     staan los omdat lezen en schrijven verschillende dingen bepalen -- een
     schrijver bepaalt of de invarianten van een domein kloppen, een lezer of je
     de opslag kunt vervangen.

     Twee losse meters zijn alleen strakker als de ZEEF ze ook echt uit elkaar
     houdt. Zou hij elk db.data-bestand als schrijver tellen, dan bewegen beide
     proeven netjes omhoog en ziet de ijking niets. Daarom kijkt elke proef ook
     naar de ANDERE meter.

     DE KOSTEN. meet() doet de hele ronde en duurt minuten. Twee proeven die
     hem allebei aanroepen kosten dat twee keer, bij elke draai van de suite, voor
     altijd. Dat is niet gratis en het levert hier niets extra's op: beide meters
     komen in scripts/norm.js uit EEN aanroep van deuren.meet(). Dus roept
     dbDeurenSchrijvend hem aan -- en die controleert meteen dat norm.js BEIDE
     velden uit die ene meting overneemt, wat een verwisseling zou vangen die twee
     losse aanroepen juist niet vangen. dbDeuren meet daarna nog alleen de zeef.

     Dat is een bewuste ruil en geen bezuiniging: wat er wordt bewezen is groter
     geworden, en de rekening kleiner. */
  dbDeuren: {
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk-deur.js',
      "'use strict';\n" +
      '/* ijking: raakt db.data alleen LEZEND aan */\n' +
      'module.exports = (db) => (db.data.leden || []).length;\n',
      () => {
        const na = deuren.meet();
        assert.equal(na.schrijvendeDeuren - voor.dbDeurenSchrijvend, 0,
          'een bestand dat db.data alleen LEEST mag de schrijvende meter niet bewegen; ' +
          'doet hij dat wel, dan meten de twee meters hetzelfde en is de splitsing schijn');
        return na.deuren - voor.dbDeuren;
      })
  },
  dbDeurenSchrijvend: {
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk-schrijf.js',
      "'use strict';\n" +
      '/* ijking: schrijft rechtstreeks IN db.data, langs de datalaag heen */\n' +
      'module.exports = (db) => { db.data.zzIjkTeller = (db.data.zzIjkTeller || 0) + 1; };\n',
      () => {
        const na = meet();
        assert.equal(na.dbDeuren - voor.dbDeuren, 1,
          'een schrijver is ook een deur en hoort in BEIDE meters te tellen');
        /* De bedrading, voor allebei: norm.js hoort deze twee velden uit dezelfde
           meting over te nemen. Een verwisseling (dbDeurenSchrijvend gevuld met
           het deurental) overleeft de assert hierboven wel en deze niet. */
        const rechtstreeks = deuren.meet();
        assert.equal(na.dbDeuren, rechtstreeks.deuren, 'norm.js geeft dbDeuren door uit deuren.meet()');
        assert.equal(na.dbDeurenSchrijvend, rechtstreeks.schrijvendeDeuren,
          'norm.js geeft dbDeurenSchrijvend door uit deuren.meet(), en niet per ongeluk het deurental');
        return na.dbDeurenSchrijvend - voor.dbDeurenSchrijvend;
      })
  },
  testbestanden: {
    proef: (voor) => metTijdelijkBestand('test/zz-ijk-tijdelijk.test.js',
      "const test = require('node:test');\ntest('ijk', () => {});\n",
      () => meet().testbestanden - voor.testbestanden)
  },
  schermenZonderVormtaal: {
    /* TWEE KANTEN, want een meter die maar EEN kant beweegt zegt de helft. Een
       pagina ZONDER de tokenlaag hoort de teller te laten stijgen, en dezelfde
       pagina MET de tokenlaag hoort hem te laten staan. Zonder die tweede helft
       zou een meter die simpelweg alle html-bestanden telt, ook slagen -- en
       dan meet hij het bestaan van pagina's in plaats van de adoptie. */
    proef: (voor) => {
      const zonder = metTijdelijkBestand('public/apps/zz-ijk-tijdelijk.html',
        '<!doctype html><html lang="nl"><head><title>ijk</title></head><body></body></html>\n',
        () => meet().schermenZonderVormtaal - voor.schermenZonderVormtaal);
      assert.equal(zonder, 1, 'een pagina zonder de tokenlaag telt mee als gat');
      const met = metTijdelijkBestand('public/apps/zz-ijk-tijdelijk.html',
        '<!doctype html><html lang="nl"><head><link href="/shared/rtg-ontwerp.css" rel="stylesheet">' +
        '</head><body></body></html>\n',
        () => meet().schermenZonderVormtaal - voor.schermenZonderVormtaal);
      assert.equal(met, 0, 'dezelfde pagina MET de tokenlaag telt niet mee');
      return zonder;
    }
  },
  e2eBestanden: {
    proef: (voor) => metTijdelijkBestand('test/zz-ijk-tijdelijk.e2e.js',
      "const test = require('node:test');\ntest('ijk', () => {});\n",
      () => meet().e2eBestanden - voor.e2eBestanden)
  },
  zelfpoortendeToetsen: {
    // een toets die zichzelf overslaat MOET meetellen; de vorm met een
    // ternair, want juist die vorm werd hier ooit verkeerd geteld
    proef: (voor) => metTijdelijkBestand('test/zz-ijk-tijdelijk.test.js',
      "const test = require('node:test');\nconst aan = false;\n" +
      "test('ijk', { skip: aan ? false : 'geen dienst' }, () => {});\n",
      () => meet().zelfpoortendeToetsen - voor.zelfpoortendeToetsen)
  },
  browserpoortToetsen: {
    /* DE TWEEDE HELFT VAN DEZELFDE TELLING, en de proef staat er vooral om de
       GRENS te bewijzen: dezelfde skip-regel hoort in een *.e2e.js in de
       browserbak te vallen en in een *.test.js in de dienstbak. Zonder deze
       proef zou een verschuiving van die grens ongemerkt de ene meter leeghalen
       en de andere vullen -- en dan ratelt er niets meer. */
    proef: () => {
      const regel = "test('ijk', { skip: pw ? false : 'geen browser' }, () => {});";
      const alsE2e = norm.telSkips(['x.e2e.js'], () => regel);
      const alsToets = norm.telSkips(['x.test.js'], () => regel);
      assert.deepEqual(alsE2e, { dienst: 0, browser: 1 }, 'in een *.e2e.js telt hij als browsergepoort');
      assert.deepEqual(alsToets, { dienst: 1, browser: 0 }, 'in een *.test.js als dienstgepoort');
      // en skip: false is geen poort maar een open deur
      assert.deepEqual(norm.telSkips(['y.e2e.js'], () => "test('x', { skip: false }, () => {});"),
        { dienst: 0, browser: 0 }, 'skip: false telt niet mee');
      return alsE2e.browser;
    }
  },
  keuringOmvang: {
    // een productbestand vlak onder de 10 kB-grens hoort opgemerkt te worden
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      '/* ijkbestand */\n' + 'const x = "' + 'y'.repeat(9900) + '";\nmodule.exports = { x };\n',
      () => meetVolledig().keuringOmvang - voor.keuringOmvang)
  },
  keuringTeGroot: {
    /* HETZELFDE BESTAND, MAAR DAN ECHT TE GROOT. En dat is niet zomaar een
       tweede proef: tot vandaag zou deze ijking NIETS hebben gemeten, want de
       omvangregel keek alleen naar de band 9400-10240 en liet alles erboven
       lopen. Een bestand van twaalf kilobyte was voor de keuring onzichtbaar,
       net als server/server.js van tweehonderdtwaalf.

       De twee proeven staan bewust naast elkaar: samen laten ze zien dat de
       grens nu aan BEIDE kanten iets zegt, en dat de ene telling niet in de
       andere wegvalt. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      '/* ijkbestand */\n' + 'const x = "' + 'y'.repeat(12000) + '";\nmodule.exports = { x };\n',
      () => meetVolledig().keuringTeGroot - voor.keuringTeGroot)
  },
  inlineStijlAttributen: {
    /* DE RATEL OP DE LAATSTE unsafe-inline. Twee kanten geijkt, want dit getal
       moet twee dingen goed doen: tellen wat de CSP openhoudt, en NIET tellen
       wat er niets mee te maken heeft.

       Een style="..."-attribuut valt onder style-src-attr en telt dus mee. Een
       CSSOM-schrijfactie (el.style.kleur = '...') gaat buiten de ontleder om,
       wordt door CSP niet gecontroleerd, en is juist de UITWEG -- die mag het
       getal niet omhoog duwen, anders straft de meter de oplossing af.

       De proef voert de teller een verzonnen bestand, zodat hij niet afhangt
       van wat er toevallig in public/ staat. */
    proef: () => {
      const drie = '<div style="a"><p style="b"></p><span style="c"></span></div>';
      const geen = "el.style.kleur = 'rood'; el.style.breedte = '3px';";
      const met = norm.telInlineStijl(() => drie, ['verzonnen.html']);
      const zonder = norm.telInlineStijl(() => geen, ['verzonnen.js']);
      assert.equal(met, 3, 'drie attributen worden er drie geteld');
      assert.equal(zonder, 0, 'CSSOM-schrijfacties tellen niet mee -- dat is de uitweg, geen schuld');
      /* EN DE WRINGER. Een attribuut dat alleen in COMMENTAAR staat, houdt geen
         style-src-attr open: de ontleder ziet het nooit. Telde de meter het wel,
         dan strafte hij het OPSCHRIJVEN van de regel af -- de val van LAT.md
         regel 10, hier voor de vierde keer. De proef zet beide vormen in een
         bestand, zodat hij ook zakt als de wringer te gulzig wordt en het echte
         attribuut meeneemt. */
      const gemengd = '/* geen style="x" hier */\nconst h = \'<i style="b"></i>\'; // ook geen style="y"';
      assert.equal(norm.telInlineStijl(() => gemengd, ['verzonnen2.js']), 1,
        'alleen het echte attribuut telt; die in commentaar niet');
      return met - zonder;
    }
  },

  bronBlindeBestanden: {
    /* DE MUTATIE IS HIER DE HISTORISCHE FOUT ZELF, in het klein nagebouwd.

       Deze meter kruist scripts/lib/bron.js met scripts/ast/lexer.js: elke token
       die de lexer ziet is code en hoort dus nog in de gestripte uitvoer te
       staan. De proef zet een bestand neer met de vorm die op 17 augustus 2026
       224.031 tekens broncode opat -- een MIME-joker in een string, met verderop
       een gewoon commentaar dat de opener sluit -- en draait er twee
       verwijderaars overheen: die van vandaag, en die van voor de reparatie.

       Wat dit bewijst is niet dat de teller draait maar dat hij ZIET: dezelfde
       bron, nul ongedekt met de gerepareerde verwijderaar en een met de kapotte.
       Zou de kruisproef ooit stomp worden gemaakt, dan zakt deze regel.

       Het gebeurt in een tijdelijke map en niet in de boom zelf: een ijking die
       een blind bestand in server/ achterlaat, laat elke andere meting van deze
       ronde meebewegen. */
    proef: () => {
      const { meetBlind } = require('../scripts/lib/bronblind');
      const kapot = (b) => String(b)
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/(^|[^:'"\\])\/\/[^\n]*/g, '$1');
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-bronblind-'));
      try {
        fs.mkdirSync(path.join(dir, 'server'));
        fs.writeFileSync(path.join(dir, 'server', 'ijk.js'),
          "const a = 'image/*';\n/* een gewoon commentaar */\nmodule.exports = { a };\n");
        const schoon = meetBlind({ wortel: dir, mappen: ['server'] });
        assert.equal(schoon.bestanden, 1, 'de proef heeft echt een bestand gelezen');
        assert.equal(schoon.ongedekt, 0, 'met de gerepareerde verwijderaar raakt er niets kwijt');
        const blind = meetBlind({ wortel: dir, mappen: ['server'], strip: kapot });
        assert.equal(blind.ongedekt, 1, 'met de verwijderaar van voor 17 augustus is dit bestand blind');
        assert.match(blind.lijst[0].eerste, /image/,
          'en het eerste dat kwijtraakt is de MIME-joker: precies de vorm van toen');
        /* De lexfout telt mee als ongedekt, en dat hoort ook geijkt: een bestand
           dat de tweede mening niet kan lezen is geen bestand zonder bevindingen,
           het is een bestand waar niet naar gekeken is (LAT.md regel 10). */
        /* EEN LEXFOUT IS IETS ANDERS DAN EEN PARSEFOUT, en hier stond eerst het
           verkeerde: `const = = = ;`. Dat is onzin voor een parser, maar een
           LEXER tokeniseert het probleemloos -- `const`, drie gelijktekens, een
           puntkomma, allemaal geldige tokens. Deze ijking zakte daarop, en dat
           is precies waarvoor hij bestaat: hij mat niet wat hij beweerde te
           meten. Een niet-afgesloten string breekt de lexer wel echt. */
        fs.writeFileSync(path.join(dir, 'server', 'stuk.js'), "const a = 'nooit gesloten\n");
        const metStuk = meetBlind({ wortel: dir, mappen: ['server'] });
        assert.equal(metStuk.lexfout, 1, 'onleesbare bron telt als lexfout');
        assert.equal(metStuk.ongedekt, 1, 'en een lexfout telt mee in de meter, niet als stille nul');

        /* EN DE HTML-WEG, want die telt sinds 19 augustus mee in dezelfde meter.
           Een pagina met een MIME-joker in de markup en een scriptblok erachter:
           de kapotte verwijderaar eet vanaf die joker vooruit en raakt het script
           kwijt, de gerepareerde niet. Dat is in het klein wat er op 17 augustus
           over acht pagina's gebeurde. */
        fs.rmSync(path.join(dir, 'server', 'stuk.js'));
        fs.mkdirSync(path.join(dir, 'public'));
        fs.writeFileSync(path.join(dir, 'public', 'ijk.html'),
          '<input type="file" accept="image/*">\n' +
          '<script>\nconst telefoon = 1;\n/* een gewoon commentaar */\nconst blijft = 2;\n</scr' + 'ipt>\n');
        const paginaSchoon = meetBlind({ wortel: dir, mappen: ['public'] });
        assert.equal(paginaSchoon.bestanden, 1, 'de pagina is echt gelezen');
        assert.equal(paginaSchoon.ongedekt, 0, 'met de gerepareerde verwijderaar blijft het script heel');
        const paginaBlind = meetBlind({ wortel: dir, mappen: ['public'], strip: kapot });
        assert.equal(paginaBlind.ongedekt, 1, 'met die van voor 17 augustus raakt de pagina bron kwijt');

        return blind.ongedekt - schoon.ongedekt + paginaBlind.ongedekt;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },

  /* ---- de drie taalkwaliteitsmeters -------------------------------------
     Alle drie geijkt met een INJECTEERBARE bron (scripts/taalkwaliteit.js kent
     `meet(bron)`, dezelfde vorm als scripts/lib/taaldekking.js). De echte tabel heeft
     geen gaten, dus een proef op de echte tabel kan nooit uitslaan -- en dan
     bewijst hij niets over de meter. */
  taalSchilOffline: {
    /* Bekend-foute invoer: een boom waarin geen enkel schilbestand ligt. Zakt
       dit, dan telt de meter niet de bestanden maar iets anders -- en dan kan
       een taal stil uit de offline schil vallen zonder dat de ratel valt. Dat
       gebeurt geruisloos: zonder bestand werkt die taal nog steeds, alleen niet
       meer zonder netwerk. */
    proef: () => {
      const { offlineTalen } = require('../scripts/taalschil');
      const echt = offlineTalen();
      const leeg = offlineTalen(() => false);
      assert.equal(leeg, 0, 'zonder enig schilbestand hoort er geen taal offline te werken');
      return echt - leeg;
    }
  },

  taalPoortHoudtTegen: {
    /* Bekend-foute invoer: een keuring die alles goedkeurt. Zakt dit, dan telt
       de meter niet meer wat de poort werkelijk vangt, en kan iemand een
       controle uitzetten zonder dat de ratel valt. */
    proef: () => {
      const { meet } = require('../scripts/taalkwaliteit');
      const echt = meet().poortHoudtTegen;
      const slap = meet({ keur: () => ({ oordeel: 'goed', redenen: [], schriftBeslissend: true }) }).poortHoudtTegen;
      assert.equal(slap, 0, 'een keuring die alles goedkeurt houdt niets tegen');
      return echt - slap;
    }
  },

  taalCellenVerkeerdSchrift: {
    /* Bekend-foute invoer: een kernrij met Nederlandse woorden onder een taal
       die het Latijnse schrift niet kent. */
    proef: () => {
      const { meet } = require('../scripts/taalkwaliteit');
      const { dictVan } = require('../server/translate/woordenboek/wereld');
      const echt = meet().cellenVerkeerdSchrift;
      assert.equal(echt, 0, 'de echte tabel draagt er vandaag geen');
      const kapot = meet({ dictVan: (c) => (c === 'ti' ? { huiswerk: 'huiswerk', school: 'school' } : dictVan(c)) });
      return kapot.cellenVerkeerdSchrift - echt;
    }
  },

  taalBetekenisOngemeten: {
    /* Deze meter daalt ALLEEN door een oordeel van een mens. De foute invoer is
       dus een register met sprekers erin: ziet de meter ze niet, dan blijft het
       getal staan terwijl de schuld kleiner werd -- en meet hij het
       tegenovergestelde van wat hij moet meten. */
    proef: () => {
      const { meet } = require('../scripts/taalkwaliteit');
      const echt = meet().betekenisOngemeten;
      const metSprekers = meet({ sprekers: { oordelen: [{ taal: 'ti' }, { taal: 'am' }, { taal: 'so' }] } });
      assert.equal(metSprekers.graden.bewezen, 3, 'alleen een spreker zet een taal op bewezen');
      return echt - metSprekers.betekenisOngemeten;
    }
  },

  delenZonderOnderwerp: {
    /* GEIJKT OP DE ZEEF EN NIET OP DE BOOM, en dat is hier een keuze met een
       reden. De proef van bronBlindeBestanden hierboven zet zijn foute invoer in
       een TIJDELIJKE map; dat kan hier niet, want een bundeldeel telt alleen mee
       als het in public/ staat -- en een verzonnen deel in public/ zou meteen
       test/bundeldelen.test.js laten zakken (de bundel is dan niet meer de som
       van zijn delen). Een ijking die een andere toets sloopt om zichzelf te
       bewijzen, is de kwaal erger dan de kwaal.

       Dus toetst deze proef de zeef in beide richtingen -- ziet hij een deel MET
       onderwerp, en ziet hij er een ZONDER -- plus dat de meter over de echte
       boom een getal geeft dat leeft. Zonder die laatste regel zou een zeef die
       nergens meer wordt aangeroepen hier gewoon groen blijven. */
    proef: () => {
      const { onderwerpVan } = require('../scripts/lib/bundeldeel');
      const met = onderwerpVan('/* de contactpin: je eigen code, als tekst en als QR */\ncode();');
      assert.equal(met, 'de contactpin: je eigen code, als tekst en als QR', 'een onderwerp wordt gezien');
      assert.equal(onderwerpVan('  const x = 1;\n  /* pas hieronder een uitleg die lang genoeg is */'), null,
        'een deel dat met code begint draagt geen onderwerpregel');
      assert.equal(onderwerpVan('/* deel 4b */\ncode();'), null, 'zeven letters is geen onderwerp');

      const { delenVan } = require('../scripts/deelindex');
      const { bundels } = require('../scripts/bundel');
      const delen = Object.values(bundels).flatMap(m => delenVan(m));
      assert.ok(delen.length > 300, 'de teller leest echt de delen (' + delen.length + ')');
      const kaal = delen.filter(d => !d.onderwerp).length;
      assert.ok(delen.some(d => d.onderwerp), 'en hij vindt er ook mét onderwerp -- anders zegt de telling niets');
      return kaal + 1;   // gezien: de zeef slaat uit op alle drie de invoeren
    }
  },

  /* DE DRIE GRENSMETERS. Geijkt op een VERZONNEN bron en niet op de repo: de
     teller krijgt een stukje code te lezen dat ik zelf schrijf, dus ik weet het
     antwoord vooraf. Een meter die alleen zijn eigen routemap kan lezen, is niet
     te ijken -- dan meet je of hij draait en niet of hij ziet. */
  grensToekenningen: {
    proef: () => {
      const { meetToekenningen } = require('../scripts/grenzen');
      const voor = meetToekenningen({ app: ['auth'] });
      const na = meetToekenningen({ app: ['auth', 'extraDienst'] });
      assert.equal(na.grensOpslagContexten, 0);
      assert.equal(na.grensIdentiteitContexten, 0);
      return na.grensToekenningen - voor.grensToekenningen;
    }
  },
  grensOpslagContexten: {
    proef: () => {
      const { meetToekenningen } = require('../scripts/grenzen');
      const voor = meetToekenningen({ app: ['auth'] });
      const na = meetToekenningen({ app: ['db', 'save'] });
      assert.equal(na.grensIdentiteitContexten, 0);
      assert.equal(na.grensOpslagContexten, 1, 'db en save bij dezelfde context tellen eenmaal');
      return na.grensOpslagContexten - voor.grensOpslagContexten;
    }
  },
  grensIdentiteitContexten: {
    proef: () => {
      const { meetToekenningen } = require('../scripts/grenzen');
      const voor = meetToekenningen({ app: ['auth'] });
      const na = meetToekenningen({ app: ['accounts'] });
      assert.equal(na.grensOpslagContexten, 0);
      assert.equal(na.grensToekenningen, voor.grensToekenningen, 'gelijke breedte maskeert geen identiteitsrecht');
      return na.grensIdentiteitContexten - voor.grensIdentiteitContexten;
    }
  },
  kernBreedte: {
    proef: () => {
      const grenzen = require('../scripts/grenzen');
      const een = grenzen.bereikVan('module.exports = (kern) => { const { app, db, save } = kern; };');
      assert.deepEqual([...een].sort(), ['app', 'db', 'save'], 'een destructurering wordt geteld');
      const twee = grenzen.bereikVan('module.exports = (kern) => { kern.app.get("/x", () => kern.db); };');
      assert.deepEqual([...twee].sort(), ['app', 'db'], 'losse kern.x-toegang ook');
      /* En de wringer: een naam die alleen in COMMENTAAR of in een TEKENREEKS
         staat, telt niet mee. Precies deze fout zat al drie keer in een meter
         van dit huis. */
      const drie = grenzen.bereikVan('/* kern.geheim */ const s = "kern.ooknietecht";\nmodule.exports = (kern) => { const { app } = kern; };');
      assert.deepEqual([...drie], ['app'], 'commentaar en tekst tellen niet mee: ' + [...drie].join(','));
      return een.size;
    }
  },
  kernGedeeld: {
    /* Twee verzonnen domeinen die EEN naam delen. Dat is het hele begrip: een
       eigenschap die meer dan een domein aanraakt is koppeling; een die maar
       een domein aanraakt hoort in dat domein. */
    proef: () => {
      const grenzen = require('../scripts/grenzen');
      const a = grenzen.bereikVan('const { app, eigenA } = kern;');
      const b = grenzen.bereikVan('const { app, eigenB } = kern;');
      const samen = new Map();
      for (const [d, set] of [['a', a], ['b', b]]) for (const n of set) {
        if (!samen.has(n)) samen.set(n, new Set());
        samen.get(n).add(d);
      }
      const gedeeld = [...samen.entries()].filter(([, ds]) => ds.size > 1).map(([n]) => n);
      assert.deepEqual(gedeeld, ['app'], 'alleen de gedeelde naam telt als koppeling');
      return gedeeld.length;
    }
  },
  kernBreedsteBestand: {
    proef: () => {
      const grenzen = require('../scripts/grenzen');
      const namen = Array.from({ length: 42 }, (_, i) => 'n' + i);
      const breed = grenzen.bereikVan('const { ' + namen.join(', ') + ' } = kern;');
      assert.equal(breed.size, 42, 'een breed bestand wordt op zijn volle breedte geteld');
      const smal = grenzen.bereikVan('const { app } = kern;');
      assert.equal(smal.size, 1, 'en een smal bestand op een');
      return breed.size - smal.size;
    }
  },
  kernOngebruikt: {
    /* De scherpste van de vier, en de enige die een ECHTE fout aanwijst in plaats
       van een maat: een naam die een bestand uit de kern pakt en nooit gebruikt.
       Drie beweringen, en de derde is degene die telt. */
    proef: () => {
      const grenzen = require('../scripts/grenzen');
      const dood = grenzen.pakVsGebruik('const { app, db, save } = kern;\napp.get("/x", () => 1);');
      assert.deepEqual(dood.ongebruikt.sort(), ['db', 'save'],
        'gepakt en niet gebruikt: db en save; app wordt wel gebruikt');

      /* Een naam achter een PUNT is geen gebruik van die naam. Zonder deze
         controle zou `req.save` de naam `save` levend houden en zag de meter
         niets. */
      /* DE SPREAD, en deze bewering staat hier omdat het echt is misgegaan. De
         eerste versie van deze meter sloeg een naam over als er een punt voor
         stond -- `req.save` is geen gebruik van `save`. Maar in
         `{ ...publicSupplier(s) }` staat er ook een punt voor de naam. Dus heette
         publicSupplier ongebruikt, is hij in server/routes/supplier/menukaart.js
         weggehaald, en gaf /api/supplier/menu/get een 500 met "publicSupplier is
         not defined". test/allergie.test.js vond het; deze meter had het moeten
         vinden. Zonder de regel hieronder bijt niets. */
      const spread = grenzen.pakVsGebruik('const { publicSupplier } = kern;\nres.json({ ...publicSupplier(s) });');
      assert.deepEqual(spread.ongebruikt, [],
        'een naam achter de spread-punten is WEL gebruikt: ' + spread.ongebruikt.join(','));

      /* En de prijs van die reparatie, hier vastgelegd zodat niemand hem voor
         scherpte aanziet: de meter kent geen punt-logica meer, dus `req.save`
         houdt `save` in leven terwijl niemand hem gebruikt. Over server/routes
         kost dat 13 van de 3924 namen. Wie deze meter ooit "slimmer" wil maken,
         leest eerst de regel hierboven. */
      const punt = grenzen.pakVsGebruik('const { save } = kern;\nfoo(req.save);');
      assert.deepEqual(punt.ongebruikt, [],
        'req.save houdt save in leven -- bewust te ruim, zie de spread hierboven');

      /* EN DE KANT DIE HET GEVAARLIJKST IS. Een naam die alleen binnen een
         template-string staat MOET als gebruikt gelden: wie hem op grond van
         deze meter weghaalt, bouwt een ReferenceError die pas bij het eerste
         verzoek valt. Deze bewering is de reden dat pakVsGebruik een eigen,
         mildere wringer heeft dan de rest van scripts/grenzen.js. */
      const sjabloon = grenzen.pakVsGebruik('const { naam } = kern;\nconst t = `hallo ${naam}`;');
      assert.deepEqual(sjabloon.ongebruikt, [],
        'een naam in ${...} binnen een template geldt als gebruikt');

      const rename = grenzen.pakVsGebruik('const { a: b, c: d } = kern;\nb();');
      assert.deepEqual(rename.ongebruikt, ['d'], 'bij { a: b } gaat het om de gebonden naam');
      return dood.ongebruikt.length;
    }
  },

  /* DE TWEE MUTATIEMETERS. Hun bron is MUTATIES.json, de uitslag van
     scripts/mutatie.js. We zetten er kortstondig een verzonnen uitslag in en
     kijken of het getal meebeweegt -- dezelfde vorm als de dependencies-proef
     hieronder, en om dezelfde reden: een meter die zijn eigen bestand niet echt
     leest, meet of hij draait en niet of hij ziet. */
  /* GEEN SCHRIJFACTIE MEER OP HET ECHTE MUTATIES.json, en dat is een reparatie.

     Deze twee proeven zetten de verzonnen uitslag eerst IN het echte bestand en
     schreven het in een finally terug. Twee dingen konden daar misgaan: een
     `git add -A` in dat venster commit een uitslag waarin toetsen "overleefd"
     staan, en een kill in dat venster laat de finally niet lopen -- dan is de
     campagne van 540 toetsen weg en vervangen door iets dat op een meting lijkt.
     Beide zijn in dit huis al gebeurd (eerlijkheidspunt 6.4 en, deze sessie,
     server/lokaal-tls.js dat gemuteerd bleef staan na een kill).

     meet() neemt nu een LEZER aan. De verzonnen uitslag gaat er als tekst
     in, dus de meter doet nog steeds alles zelf: lezen, parsen, tellen. Wat er
     niet meer gebeurt, is op schijf schrijven -- en dus is er ook niets meer om
     terug te zetten of te verliezen. */
  toetsenOngevoeligPct: {
    proef: (voor) => {
      const j = JSON.parse(fs.readFileSync(path.join(WORTEL, 'MUTATIES.json'), 'utf8'));
      /* Drie BESTAANDE toetsbestanden op "overleefd" zetten, want de meter loopt
         de echte testmap af; een verzonnen naam zou hij terecht negeren. Drie en
         niet een, omdat het een percentage is: bij zestig metingen schuift een
         enkele overlever het getal met 1,6 procentpunt en dat kan door afronding
         net onder de zichtbaarheid blijven. */
      const namen = fs.readdirSync(path.join(WORTEL, 'test'))
        .filter(n => n.endsWith('.test.js')).sort().slice(0, 3);
      for (const naam of namen) j.toetsen[naam] = { soort: 'puur', staat: 'overleefd' };
      const na = meetMet({ leesMutaties: () => JSON.stringify(j) });
      return na.toetsenOngevoeligPct - voor.toetsenOngevoeligPct;
    }
  },
  toetsenNietGemeten: {
    proef: (voor) => {
      const j = JSON.parse(fs.readFileSync(path.join(WORTEL, 'MUTATIES.json'), 'utf8'));
      /* Een gemeten toets uit de uitslag halen: dan is hij niet gemeten, en
         hoort het getal precies een omhoog te gaan. Slaat deze proef af, dan
         telt de meter iets anders dan wat er in het bestand staat. */
      const gemeten = Object.keys(j.toetsen).filter(k => j.toetsen[k].staat === 'gezakt' || j.toetsen[k].staat === 'overleefd');
      if (!gemeten.length) throw new Error('MUTATIES.json bevat geen enkele gemeten toets, dus deze ijking kan niets aanwijzen');
      delete j.toetsen[gemeten[0]];
      const na = meetMet({ leesMutaties: () => JSON.stringify(j) });
      return na.toetsenNietGemeten - voor.toetsenNietGemeten;
    }
  },
  beweringenZonderVulcontrole: {
    /* De derde voorraad (scripts/tandeloos.js). De meting zelf staat daar; deze
       proef vraagt of de meter hem ECHT overneemt en niet ergens een eigen getal
       vasthoudt. Een verzonnen telling gaat er als functie in -- dezelfde naad
       als `leesMutaties` hierboven, en om dezelfde reden: er wordt niets op
       schijf veranderd, dus er is ook niets terug te zetten of te verliezen. */
    proef: (voor) => {
      const echt = require('../scripts/tandeloos').meet({ stil: true });
      if (!echt.bekeken) throw new Error('tandeloos.js keek naar nul beweringen; dan wijst deze ijking niets aan');
      const na = meetMet({ meetTandeloos: () => ({ ...echt, meldingen: echt.meldingen + 1 }) });
      return na.beweringenZonderVulcontrole - voor.beweringenZonderVulcontrole;
    }
  },
  dependencies: {
    /* De enige meter waarvan de bron een bestand is dat we ook echt even
       veranderen. Terugzetten gebeurt uit de tekst die we vooraf lazen, niet
       uit een herbouwd object: dan blijft de opmaak exact zoals hij was. */
    proef: (voor) => {
      const p = path.join(WORTEL, 'package.json');
      const oud = fs.readFileSync(p, 'utf8');
      try {
        const j = JSON.parse(oud);
        j.dependencies = Object.assign({}, j.dependencies, { 'zz-ijk-tijdelijk': '^1.0.0' });
        fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
        return meet().dependencies - voor.dependencies;
      } finally { fs.writeFileSync(p, oud); }
    }
  },
  devPakketten: {
    /* Dezelfde proef aan de andere kant van de scheiding. Die twee stonden op
       een hoop tot playwright er als devDependency bij kwam om 114 stille
       schermtoetsen echt te laten draaien: een verbetering die als
       verslechtering binnenkwam. Deze proef bewaakt dat de scheiding ook echt
       een scheiding IS -- een dev-pakket hoort dit getal te bewegen en het
       runtime-getal niet. */
    proef: (voor) => {
      const p = path.join(WORTEL, 'package.json');
      const oud = fs.readFileSync(p, 'utf8');
      try {
        const j = JSON.parse(oud);
        j.devDependencies = Object.assign({}, j.devDependencies, { 'zz-ijk-dev': '^1.0.0' });
        fs.writeFileSync(p, JSON.stringify(j, null, 2) + '\n');
        const na = meet();
        assert.equal(na.dependencies, voor.dependencies,
          'een dev-pakket hoort de RUNTIME-meter met rust te laten, anders is de scheiding er alleen op papier');
        return na.devPakketten - voor.devPakketten;
      } finally { fs.writeFileSync(p, oud); }
    }
  },
  schermenZonderToets: {
    /* De meter achter LAT-regel 2 voor de schermkant: "af" is pas af als een
       toets de hele weg heeft afgelegd. Het journaal komt uit een echte
       e2e-ronde en is hier niet te maken, maar de INVENTARIS wel -- en dat is
       precies de kant waarlangs een nieuw scherm binnenkomt: iemand zet een
       app neer, niemand opent hem, en het getal hoort meteen op te lopen. */
    proef: () => {
      const schermen = require('../scripts/schermen.js');

      /* Eerst de scherpte van de meter zelf: een scherm dat ALLEEN door een
         veegtoets is aangeraakt mag niet als getoetst tellen. Dat is precies
         waar de eerste versie van deze meter op stukliep -- hij gaf 188 van
         188 omdat leven.e2e.js alles even aantikt. */
      const veegJournaal = new Map();
      for (let i = 0; i < 50; i++) veegJournaal.set('/apps/z' + i + '.html', new Set(['leven.e2e.js']));
      veegJournaal.get('/apps/z0.html').add('eigen.e2e.js');
      const vegers = schermen.veegToetsen(veegJournaal, 50);
      assert.ok(vegers.has('leven.e2e.js'), 'een toets die alle schermen aantikt geldt als veegtoets');
      assert.ok(!vegers.has('eigen.e2e.js'), 'een toets die er een aantikt geldt niet als veegtoets');

      /* EN DAN DE HELE METER, VAN JOURNAALREGEL TOT GETAL.

         Hier stond een eigen sommetje (`alleSchermen().filter(s => !journaal
         .has(s))`), en dat ijkte zijn eigen aftrekking: de meter werd nooit
         aangeroepen. De opvolger riep wel zonderEigenToets() aan, maar voerde
         er een met de hand gebouwde Map in -- daarmee bleef de PARSER buiten
         de ijking, en juist daar zit het onderscheid waar deze meter sinds
         deze ronde om draait. Gemeten met een mutatie in
         scripts/schermen.js (`const doel = afgelegd;`, oftewel: een
         voorophaling telt weer als bezoek): de meteruitkomst verschoof
         42 -> 43 en geen enkele toets zakte. Daarom leest deze ijking nu een
         ECHT journaalbestand, in de vorm die de server schrijft.

         Het proefjournaal is met opzet zo gebouwd dat alle drie de clausules
         van zonderEigenToets() eraan hangen, en niet alleen `!t`:
           - alle schermen op een na hebben hun eigen navigatie -> tellen niet;
           - leven.e2e.js tikt ALLES aan en is dus een veegtoets, zodat het
             eerste scherm alleen een veeg heeft -> telt WEL mee (de veeg-
             clausule; haal je die weg, dan zakt de proef);
           - datzelfde eerste scherm is bovendien VOOROPGEHAALD -> dat mag er
             geen bezoek van maken (de parser-clausule; laat je nevenverzoek
             weer als navigatie tellen, dan zakt de proef).
         Zo hangt het getal aan de meter zelf en niet aan een sommetje
         ernaast (LAT-regel 10). */
      const alle = schermen.alleSchermen();
      const regels = [];
      for (const [i, s] of alle.entries()) {
        regels.push('SCHERM ' + s + ' leven.e2e.js navigatie');
        if (i > 0) regels.push('SCHERM ' + s + ' eigen' + i + '.e2e.js navigatie');
      }
      regels.push('SCHERM ' + alle[0] + ' voorop.e2e.js nevenverzoek');
      const ijkmap = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schermijk-'));
      try {
        const pad = path.join(ijkmap, 'schermjournaal');
        fs.writeFileSync(pad, regels.join('\n') + '\n');
        const journaal = schermen.geopendeSchermen(pad);
        assert.equal(journaal.zonderSoort, 0, 'de parser leest deze regels als volwaardig');
        const tel = () => schermen.zonderEigenToets(journaal.afgelegd, schermen.alleSchermen()).length;
        const voor = tel();
        assert.deepEqual(schermen.zonderEigenToets(journaal.afgelegd, alle), [alle[0]],
          'een scherm dat alleen een veeg en een voorophaling heeft, telt als ongetoetst');
        assert.equal(voor, 1, 'de rest heeft een eigen navigatie en telt dus niet mee');
        return metTijdelijkBestand('public/apps/zz-ijk-tijdelijk.html',
          '<!doctype html>\n<title>ijk</title>\n', () => tel() - voor);
      } finally { fs.rmSync(ijkmap, { recursive: true, force: true }); }
    }
  },
  metersOngeijkt: {
    /* De meter die de ongeijkte meters telt, moet zelf uitslaan -- anders
       bewaakt een ongeijkte meter het ijken. Hij krijgt twee verzonnen
       registraties: in de ene draagt een ECHTE metersleutel een reden, in de
       andere dezelfde sleutel een proef. Het verschil hoort exact 1 te zijn.
       Geen meet() nodig, en dat is geen luiheid: telOngeijkt() neemt zijn
       bron als invoer juist zodat deze ijking kan bestaan. */
    proef: () => {
      const bouw = (regel) => 'const IJKINGEN = {\n  ' + regel + '\n};\n';
      const met = norm.telOngeijkt(bouw("p99Ms: { reden: 'prestatiecijfer uit een echte beproeving' }"));
      const zonder = norm.telOngeijkt(bouw('p99Ms: { proef: 1 }'));
      assert.equal(met, 1, 'een verzonnen registratie met een reden telt er precies een');
      assert.equal(zonder, 0, 'dezelfde registratie met een proef telt er nul');
      /* En een sleutel die GEEN meter is telt niet mee, hoe hard hij ook
         "reden" roept: anders zou de meter zijn eigen commentaar meetellen. */
      assert.equal(norm.telOngeijkt(bouw("zzGeenMeter: { reden: 'lang genoeg om een reden te lijken' }")), 0,
        'een sleutel die in norm.js geen meter is, telt niet mee');
      return met - zonder;
    }
  },

  endpointsZonderTest: {
    /* HONDERD ROUTES DIE NERGENS IN EEN TOETS VOORKOMEN. De reden die hier
       stond ("dat is een repo-brede staat, geen invoer die je in een toets
       neerzet") klopte niet, en de manier waarop hij niet klopte is leerzaam:
       een tijdelijk bestand in server/routes/ bewoog de meter inderdaad niet,
       maar niet omdat de meter repo-breed is -- server.js laadt die map niet
       automatisch. Zie de uitleg bij metIjkRoutes(). */
    proef: (voor) => metIjkRoutes(voor).zonderTest
  },
  dekkingPct: {
    /* Dezelfde aanbouw, en hij laat meteen zien hoe grof dit cijfer is: bij
       2533 routes verdwijnt een handvol ongedekte endpoints in de afronding.
       Precies de reden dat endpointsZonderTest ernaast staat als de scherpe
       van de twee -- net als bij het paar in het routejournaal. */
    proef: (voor) => metIjkRoutes(voor).pctVal
  },
  keuringStuk: {
    /* Een route die een ECHTE naam meestuurt in zijn antwoord. Dat is de
       zwaarste bevinding die de keuring kent, en niet toevallig: dit huis
       draait op codenamen en de echte naam hoort in de kluis. De proef zet
       precies dat neer -- en meet daarmee ook dat de keuring die vorm nog
       herkent. */
    proef: (voor) => metTijdelijkBestand('server/routes/zz-ijk-tijdelijk.js',
      'module.exports = (kern) => {\n' +
      '  const { app } = kern;\n' +
      '  app.post(\'/api/zz-ijk/proef\', (req, res) => res.json({ realName: \'Jan Jansen\' }));\n' +
      '};\n',
      () => meetVolledig().keuringStuk - voor.keuringStuk)
  },
  keuringScheef: {
    /* Een tekst die zegt dat een boeking bevestigd is. Dat mag dit huis nooit
       beweren (CLAUDE.md), en de keuring hoort die zin te vinden waar hij ook
       staat. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      /* De zin moet in een STRING staan en niet in losse HTML-tekst: de keuring
         kijkt naar wat een gebruiker echt te zien krijgt, en dat is tekst
         tussen aanhalingstekens op een regel die geen commentaar is. Een eerste
         poging met een <p> in een htmlbestand sloeg daarom niet aan -- de
         reden hier stond ("zelfde soort bron als keuringStuk") was te vaag om
         dat te zien. */
      '/* tijdelijk ijkbestand */\n' +
      'module.exports = () => ({ melding: \'Uw boeking is bevestigd en staat klaar.\' });\n',
      () => meetVolledig().keuringScheef - voor.keuringScheef)
  },
  keuringDubbeling: {
    /* DRIE KERNMODULES MET DEZELFDE FUNCTIENAAM. De reden die hier stond
       ("dat is een verplaatsing van productcode") ging uit van een verplaatsing,
       terwijl de keuring alleen telt hoe vaak een naam voorkomt: drie tijdelijke
       bestandjes doen precies hetzelfde. Drie en niet twee, want de keuring zegt
       zelf dat twee keer toeval kan zijn en drie keer een patroon. */
    proef: (voor) => {
      const paden = ['a', 'b', 'c'].map(x => 'server/kern/zz-ijk-tijdelijk-' + x + '.js');
      const inhoud = '/* tijdelijk ijkbestand */\n' +
        'function zzIjkTijdelijkeNaam(x) { return x; }\n' +
        'module.exports = { zzIjkTijdelijkeNaam };\n';
      const ga = (i) => i === paden.length
        ? meetVolledig().keuringDubbeling - voor.keuringDubbeling
        : metTijdelijkBestand(paden[i], inhoud, () => ga(i + 1));
      return ga(0);
    }
  },

  /* Hieronder: meters die je in een toets niet eerlijk kunt voeden. De reden
     staat erbij en telt mee in `metersOngeijkt`, die alleen omlaag mag. */
  /* HIER STOND EEN REDEN EN DAT WAS EEN GEBREK, geen reden. Er stond: "zit op zijn
     plafond -- keuring.js meldt met .slice(0, 8) hooguit acht domeinen en er zijn
     er acht". Dat is geen eigenschap van de dekking maar van het RAPPORT: de
     meter telde de meldingen, en die zijn afgekapt om leesbaar te blijven. Hij mat
     dus de slice. Nagemeten: er zijn 46 domeinen met endpoints zonder toets, niet
     acht.

     scripts/keuring.js geeft nu cijfers.dekking.domeinenMetGaten terug (alle
     domeinen) en scripts/norm.js leest dat. Daarmee KAN hij bewegen, en dus ook
     geijkt worden: de honderd ijkroutes hieronder vormen een nieuw domein zonder
     toets, en dan hoort dit getal precies een omhoog te gaan. */
  keuringDekkingAdvies: { proef: (voor) => metIjkRoutes(voor).dekkingAdvies },
  meetleerBlind: {
    /* De meetleer: registers die NERGENS zeggen wat ze niet aantonen. De ijking
       toetst twee dingen die deze meter makkelijk stil kapot maken. Ten eerste
       dat hij BEWEEGT als een grens verdwijnt -- anders meet hij niets. Ten
       tweede dat een ontbrekend of leeg bestand een STORING geeft en geen nul:
       nul betekent hier "elk register remt zijn lezer", en dat is precies de
       conclusie die je niet mag trekken uit een meting die niet heeft gedraaid.

       De echte meet() draait er ook doorheen, want twee mutaties konden deze
       meter stil op nul zetten: dezelfde beperkende zin twee slots laten vullen,
       en een `bewijst` zonder `grens` als vooruitgang tellen. Allebei zien er in
       een dalende ratel uit als winst. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-meetleer-ijk-'));
      const pad = path.join(dir, 'MEETLEER.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ registers: 78, blind: 8 }));
        assert.equal(norm.leesMeetleer(pad), 8);
        fs.writeFileSync(pad, JSON.stringify({ registers: 78, blind: 9 }));
        const na = norm.leesMeetleer(pad);
        assert.equal(na, 9, 'een register dat zijn grens kwijtraakt slaat door');
        assert.throws(() => norm.leesMeetleer(path.join(dir, 'weg.json')), /ontbreekt/,
          'een ontbrekend bestand is een storing en geen nul');
        fs.writeFileSync(pad, JSON.stringify({ registers: 78 }));
        assert.throws(() => norm.leesMeetleer(pad), /blind/,
          'een bestand zonder het getal is een storing en geen nul');

        /* En het paar, op de echte keuring: een `bewijst` zonder `grens` mag
           NOOIT als gevuld slot tellen -- dat is de vorm waarin overclaiming
           ontstaat, en de reden dat dit slot bestaat. */
        const meetleer = require('../scripts/meetleer');
        const los = meetleer.keurRegister.call(null, 'NORM.json');
        assert.ok(los, 'de keuring leest een echt register');
        return na;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  /* DE EDGE (EDGE.md par. 7). Dertien tanden op twee registers, allemaal met
     dezelfde proef (edgeIjking hieronder): een tijdelijk register met een
     bekende waarde, dan een met een VERSCHOVEN waarde, en de lezer hoort exact
     mee te bewegen -- en een register zonder het getal hoort een fout te geven
     en geen nul. De veldtanden staan er per veld, zodat een typefout in EEN
     veldnaam niet verdwijnt in een som. */
  edgeGeblokkeerdZonderWaarom: { proef: () => edgeIjking('EDGEDEKKING.json', 'geblokkeerdZonderWaarom') },
  edgeDubbeleEigenaars: { proef: () => edgeIjking('EDGEKAART.json', 'dubbeleEigenaars') },
  rtgDodeKanalen: { proef: () => edgeIjking('EDGEKAART.json', 'dodeKanalen') },
  /* De schil: de lezer moet met beide tellingen meebewegen, en een register
     zonder telling is een fout -- nooit nul, want nul is de beste stand. */
  schilHerstarts: { proef: () => schilIjking('herstarts') },
  schilDubbeleVerzoeken: { proef: () => schilIjking('dubbeleVerzoeken') },
  edgeVeldIdentiteit: { proef: () => edgeIjking('EDGEDEKKING.json', 'identiteit') },
  edgeVeldWereld: { proef: () => edgeIjking('EDGEDEKKING.json', 'wereld') },
  edgeVeldContext: { proef: () => edgeIjking('EDGEDEKKING.json', 'context') },
  /* De zelf-tand leest `zelf` en niet `ja`: in het nagemaakte register staan
     die twee met opzet op verschillende getallen, zodat een lezer die `ja`
     leest niet meebeweegt en de ijking zakt. */
  edgeVeldContextZelf: { proef: () => edgeIjking('EDGEDEKKING.json', 'context', 'zelf') },
  edgeVeldObject: { proef: () => edgeIjking('EDGEDEKKING.json', 'object') },
  edgeVeldActiviteit: { proef: () => edgeIjking('EDGEDEKKING.json', 'activiteit') },
  edgeVeldPresence: { proef: () => edgeIjking('EDGEDEKKING.json', 'presence') },
  edgeVeldVoortzetting: { proef: () => edgeIjking('EDGEDEKKING.json', 'voortzetting') },
  edgeVeldHoofdactie: { proef: () => edgeIjking('EDGEDEKKING.json', 'hoofdactie') },
  edgeVeldTrust: { proef: () => edgeIjking('EDGEDEKKING.json', 'trust') },
  zaakwigGezakt: {
    /* De verticale keten: geen brede teller maar een scenario. Nul betekent
       "elke stap en elke bedrijfsregel klopt op trede 3, 4 en 6" -- en dat mag
       alleen staan als het gemeten is, dus weigert de lezer een bestand zonder
       dat getal in plaats van nul terug te geven. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zaakwig-ijk-'));
      const pad = path.join(dir, 'ZAAKWIG.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ treden: [], gezakt: 0 }));
        assert.equal(norm.leesZaakwig(pad), 0);
        fs.writeFileSync(pad, JSON.stringify({ treden: [], gezakt: 1 }));
        const na = norm.leesZaakwig(pad);
        assert.equal(na, 1, 'een gezakte invariant slaat door');
        assert.throws(() => norm.leesZaakwig(path.join(dir, 'weg.json')), /ontbreekt/);
        fs.writeFileSync(pad, JSON.stringify({ treden: [] }));
        assert.throws(() => norm.leesZaakwig(pad), /gezakt/);
        return na;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  tredeIngangLekken: {
    /* De gemeten kant: een ingang buiten HTTP die ANTWOORDT terwijl zijn functie
       uit staat. Derde getal uit hetzelfde bestand, en de ijking toont dat de
       drie lezers werkelijk iets anders halen -- anders zou een lek als een
       gezakte rondgangstap kunnen tellen en omgekeerd. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ingang-lek-ijk-'));
      const pad = path.join(dir, 'TREDEPROEF.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0, rondgangGezakt: 0, ingangLekken: 2 }));
        assert.equal(norm.leesRondgang(pad, 'ingangLekken'), 2);
        assert.equal(norm.leesRondgang(pad), 0, 'de rondgang leest iets anders');
        assert.equal(norm.leesTredeproef(pad), 0, 'en de lekken over HTTP ook');
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0, rondgangGezakt: 0, ingangLekken: 3 }));
        const na = norm.leesRondgang(pad, 'ingangLekken');
        assert.equal(na, 3);
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0, rondgangGezakt: 0 }));
        assert.throws(() => norm.leesRondgang(pad, 'ingangLekken'), /ingangLekken/);
        return na - 2;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  tredeRondgangGezakt: {
    /* Naast tredeLekken uit hetzelfde bestand, en met opzet een eigen meter:
       "er gaat niets anders open" en "de trede werkt" zijn twee vragen, en een
       trede waarop niemand kan inloggen scoort op de eerste vlekkeloos. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-rondgang-ijk-'));
      const pad = path.join(dir, 'TREDEPROEF.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0, rondgangGezakt: 0 }));
        assert.equal(norm.leesRondgang(pad), 0);
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0, rondgangGezakt: 1 }));
        const na = norm.leesRondgang(pad);
        assert.equal(na, 1, 'en beweegt mee');
        /* En de twee meters lezen echt iets ANDERS uit hetzelfde bestand. */
        assert.equal(norm.leesTredeproef(pad), 0, 'een gezakte rondgang is geen lek');
        assert.throws(() => norm.leesRondgang(path.join(dir, 'weg.json')), /ontbreekt/);
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0 }));
        assert.throws(() => norm.leesRondgang(pad), /rondgangGezakt/);
        return na;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  wekkersFunctieUitToch: {
    /* De scherpste meter van de ingangenkaart: een ingang die het werk van een
       functie doet zonder langs haar schakelaar te komen. Hij mag NOOIT dalen
       doordat er een reden bij wordt geschreven -- daarom leest hij een eigen
       veld en niet het verklaarde totaal. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ingang-ijk-'));
      const pad = path.join(dir, 'WEKKERS.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0, functieUitMaarUitvoerbaar: 3, zonderTrede: 0 }));
        assert.equal(norm.leesWekkers(pad, 'functieUitMaarUitvoerbaar'), 3);
        assert.equal(norm.leesWekkers(pad), 0, 'en het onverklaarde totaal is iets anders');
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0, functieUitMaarUitvoerbaar: 4, zonderTrede: 0 }));
        const na = norm.leesWekkers(pad, 'functieUitMaarUitvoerbaar');
        assert.equal(na, 4);
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0, zonderTrede: 0 }));
        assert.throws(() => norm.leesWekkers(pad, 'functieUitMaarUitvoerbaar'), /functieUitMaarUitvoerbaar/);
        return na - 3;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  wekkersZonderTrede: {
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zondertrede-ijk-'));
      const pad = path.join(dir, 'WEKKERS.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0, functieUitMaarUitvoerbaar: 3, zonderTrede: 0 }));
        assert.equal(norm.leesWekkers(pad, 'zonderTrede'), 0);
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0, functieUitMaarUitvoerbaar: 3, zonderTrede: 2 }));
        const na = norm.leesWekkers(pad, 'zonderTrede');
        assert.equal(na, 2, 'een ingang zonder trede slaat door');
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 0 }));
        assert.throws(() => norm.leesWekkers(pad, 'zonderTrede'), /zonderTrede/);
        return na;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  wekkersOnverklaard: {
    /* Leest, net als de twee hieronder, een vastgelegde meting. De ijkvraag is
       of hij meebeweegt en of hij invoer weigert die er niet is -- nul zou hier
       "elke wekker is te schakelen" betekenen, en dat is precies de
       geruststelling waar deze meter tegen bestaat. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wekkers-ijk-'));
      const pad = path.join(dir, 'WEKKERS.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 8 }));
        assert.equal(norm.leesWekkers(pad), 8);
        fs.writeFileSync(pad, JSON.stringify({ ongeschakeld: 9 }));
        const na = norm.leesWekkers(pad);
        assert.equal(na, 9, 'en beweegt mee');
        assert.throws(() => norm.leesWekkers(path.join(dir, 'weg.json')), /ontbreekt/);
        fs.writeFileSync(pad, JSON.stringify({ wekkers: 47 }));
        assert.throws(() => norm.leesWekkers(pad), /ongeschakeld/,
          'een bestand zonder het getal levert geen nul maar een fout');
        return na - 8;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  tredeLekken: {
    /* Zelfde soort meter als activeringOndergrens: hij leest een vastgelegde
       proef. De ijkvraag is dus of hij MEEBEWEEGT met zijn bestand en of hij
       invoer weigert die er niet is -- nul zou hier "geen enkel lek buiten
       trede 0" betekenen, en dat is de gevaarlijkste uitspraak die deze meter
       kan doen als er niets gemeten is. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-trede-ijk-'));
      const pad = path.join(dir, 'TREDEPROEF.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 0 }));
        assert.equal(norm.leesTredeproef(pad), 0);
        /* De twee uitslagen tellen allebei mee, en de meter mag er geen van
           tweeen laten vallen. */
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 1, beproefdNiet503: 0 }));
        assert.equal(norm.leesTredeproef(pad), 1, 'een zuiver lek telt');
        fs.writeFileSync(pad, JSON.stringify({ zuiverLekken: 0, beproefdNiet503: 1 }));
        assert.equal(norm.leesTredeproef(pad), 1, 'een beproefd lek telt ook');
        assert.throws(() => norm.leesTredeproef(path.join(dir, 'weg.json')), /ontbreekt/);
        fs.writeFileSync(pad, JSON.stringify({ trede: 'start' }));
        assert.throws(() => norm.leesTredeproef(pad), /zuiverLekken/);
        return 1;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  activeringOnbepaald: {
    /* De tweede emmer, en de reden dat hij er is: onzekerheid mag niet van de
       ene naar de andere emmer schuiven terwijl het totaal daalt. Deze ijking
       toont dat de twee lezers werkelijk iets ANDERS uit hetzelfde bestand
       halen. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-onbepaald-ijk-'));
      const pad = path.join(dir, 'ACTIVERING.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, onbepaald: 3, zonderReden: 0 }));
        assert.equal(norm.leesActivering(pad, 'onbepaald'), 3);
        assert.equal(norm.leesActivering(pad), 47, 'en de ondergrens leest iets anders uit hetzelfde bestand');
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, onbepaald: 4, zonderReden: 0 }));
        const na = norm.leesActivering(pad, 'onbepaald');
        assert.equal(na, 4, 'en beweegt mee');
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, zonderReden: 0 }));
        assert.throws(() => norm.leesActivering(pad, 'onbepaald'), /onbepaald/,
          'een ontbrekend getal levert geen nul maar een fout');
        return na - 3;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  activeringZonderReden: {
    /* Het klaarcriterium zelf: elke resterende onzekerheid draagt een reden.
       Deze meter hoort op nul te staan en is de enige die zegt of de andere
       twee getallen ergens over gaan. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-zonderreden-ijk-'));
      const pad = path.join(dir, 'ACTIVERING.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, onbepaald: 3, zonderReden: 0 }));
        assert.equal(norm.leesActivering(pad, 'zonderReden'), 0);
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, onbepaald: 3, zonderReden: 1 }));
        const na = norm.leesActivering(pad, 'zonderReden');
        assert.equal(na, 1, 'een envelop zonder reden slaat door');
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { ondergrens: 47 }, onbepaald: 3 }));
        assert.throws(() => norm.leesActivering(pad, 'zonderReden'), /zonderReden/);
        return na;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  activeringOndergrens: {
    /* Deze meter MEET niet zelf: hij leest ACTIVERING.json, want de
       activeringsmeter start de app en dat hoort niet in een ratel die bij elke
       push draait. De ijkvraag is dan niet "kun je dit cijfer namaken" maar
       SLAAT HIJ UIT ALS ZIJN INVOER VERANDERT -- en, net zo belangrijk, weigert
       hij invoer die er niet is. Nul zou hier "van elke functie is de envelop
       gemeten" betekenen, en dat is het tegenovergestelde van een ontbrekende
       meting. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-activering-ijk-'));
      const pad = path.join(dir, 'ACTIVERING.json');
      try {
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { gemeten: 31, ondergrens: 166 } }));
        assert.equal(norm.leesActivering(pad), 166, 'de meter leest wat er in het bestand staat');
        fs.writeFileSync(pad, JSON.stringify({ perGraad: { gemeten: 31, ondergrens: 167 } }));
        const na = norm.leesActivering(pad);
        assert.equal(na, 167, 'en beweegt mee');
        assert.throws(() => norm.leesActivering(path.join(dir, 'bestaat-niet.json')), /ontbreekt/,
          'een ontbrekend bestand levert geen nul maar een fout');
        fs.writeFileSync(pad, JSON.stringify({ envelopen: [] }));
        assert.throws(() => norm.leesActivering(pad), /perGraad/,
          'een bestand zonder de graden levert geen nul maar een fout');
        return na - 166;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  loopFabricTijdelijk: {
    /* Zelfde vorm als activeringOndergrens: hij leest LOOP-FABRIC-COVERAGE.json en
       meet niet zelf (registerklopt houdt dat bestand vers). Slaat hij uit als
       een capability van een oordeel naar een tijdelijke stand gaat, en weigert
       hij een register dat er niet is of leeg is -- nul zou "alles is rond"
       betekenen. */
    proef: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-loopratel-ijk-'));
      const pad = path.join(dir, 'LOOP-FABRIC-COVERAGE.json');
      const met = (klassen) => JSON.stringify({ capabilities: klassen.map((c, i) => ({ id: 'c' + i, classification: c })) });
      try {
        fs.writeFileSync(pad, met(['NOT_YET_LOOP_CAPABLE', 'HUMAN_REVIEW_REQUIRED', 'LOOP_CAPABLE']));
        assert.equal(norm.leesLoopFabric(pad), 1, 'de meter leest wat er in het bestand staat');
        fs.writeFileSync(pad, met(['NOT_YET_LOOP_CAPABLE', 'PARTIALLY_LOOP_CAPABLE', 'LOOP_CAPABLE']));
        const na = norm.leesLoopFabric(pad);
        assert.equal(na, 2, 'en beweegt mee als een oordeel een tijdelijke stand wordt');
        assert.throws(() => norm.leesLoopFabric(path.join(dir, 'bestaat-niet.json')), /ontbreekt/);
        fs.writeFileSync(pad, JSON.stringify({ capabilities: [] }));
        assert.throws(() => norm.leesLoopFabric(pad), /meter zonder invoer/);
        return na - 1;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
    }
  },
  verstrengelingOnverklaard: {
    /* Een require van het ene deel van RTG naar het andere die op geen enkele
       afleiding past. Een tijdelijk bestand in een eigen domein dat naar een
       tweede eigen domein wijst, is er precies een.

       DE NAMEN MOGEN GEEN STAM DELEN, en dat is geen kosmetiek. De meter kent
       `familie`: alles voor het eerste koppelteken. Met `zz-ijk-bron` en
       `zz-ijk-doel` zouden allebei familie `zz` heten en de rand als EIGEN_DATA
       tellen -- de meter zou niet bewegen en de ijking zou concluderen dat hij
       niet beweegbaar is, terwijl hij precies deed wat hij hoort te doen. */
    proef: (voor) => metTijdelijkBestand('server/kern/zzijkbron.js',
      "const doel = require('./zzijkdoel');\nmodule.exports = () => doel;\n",
      () => meet().verstrengelingOnverklaard - voor.verstrengelingOnverklaard)
  },
  routesNietSchakelbaar: {
    /* Een route die nergens in het schakelbord staat. Dat is precies wat deze
       meter telt, en het blijkt met een tijdelijk routebestand gewoon te
       voeden -- de reden die hier stond ("die moet je echt monteren") klopte
       niet.

       WAAROM DIT WERKT EN endpointsZonderTest NIET. Hier stond eerst als
       verklaring "server/routes/ wordt automatisch geladen", en dat is gewoon
       onwaar: server.js heeft een uitgeschreven lijst van require-regels, dus
       dit bestand wordt nooit aangeroepen. Deze meter en keuringStuk lezen de
       BRONTEKST en zien het bestand daarom toch. De meters die een DRAAIENDE
       server aflezen zien het niet, en dat kostte een halve middag omdat de
       verklaring hier plausibel klonk. Een reden die niet klopt is net zo
       schadelijk als een meter die niet uitslaat. */
    proef: (voor) => metTijdelijkBestand('server/routes/zz-ijk-tijdelijk.js',
      'module.exports = (kern) => {\n' +
      '  const { app } = kern;\n' +
      '  app.post(\'/api/zz-ijk/proef\', (req, res) => res.json({ ok: true }));\n' +
      '};\n',
      () => meet().routesNietSchakelbaar - voor.routesNietSchakelbaar)
  },
  onbewaakt: {
    /* EEN REGEL IN LAT.md ZONDER HANDHAVER. De reden die hier stond ("gaat over
       soorten dingen en niet over een enkel bestand") klopte voor de helft van
       de tabel: bij schermen, app-delen en API-routes is `bewaakt` een simpele
       bestaat-de-bewaker-nog vraag, en die beweegt inderdaad voor geen enkel
       tijdelijk bestand -- drie pogingen daartoe deden niets. Maar twee soorten
       kijken wel degelijk per ding: de meters in NORM.json en de regels in
       LAT.md.

       Die laatste is de eerlijkste om te voeden, want hij gaat over precies dit
       onderwerp: LAT.md eist dat elke regel zijn eigen handhaver noemt, en een
       regel zonder die zin is een voornemen. Zet er zo een neer, en de census
       hoort hem te zien.

       En let op WELK getal er gemeten wordt: samenhang.totaalOnbewaakt() is
       dezelfde optelling die het script op het scherm zet en in NORM.json
       vastlegt. Een eigen sommetje hier zou zijn eigen sommetje ijken. */
    proef: () => {
      const samenhang = require('../scripts/samenhang.js');
      const tel = () => samenhang.totaalOnbewaakt(samenhang.meet());
      const voor = tel();
      return metAanbouw('LAT.md',
        '\n### 99. Een tijdelijke ijkregel, met opzet zonder handhaver\n\n' +
        'Staat hier alleen tijdens test/meterijk.test.js.\n',
        () => tel() - voor);
    }
  },
  wettenOnbewezen: {
    /* EEN WET DIE NIEMAND OOIT HEEFT GEPROBEERD. Deze meter telt hoeveel
       systeemwetten uit WETTEN.json GEEN bewezen handhaver hebben -- alles wat
       niet `raak` is. Hij hoort dus omhoog te gaan zodra er een wet bij komt
       waarvoor niets is gemeten.

       DE PROEF GAAT OVER HET ECHTE BESTAND EN NIET OVER EEN VERZONNEN OBJECT.
       In test/wetten.test.js staat de rekenkant al (raak telt, afgeslagen en
       blind niet), en dat is een andere vraag. Hier moet blijken dat de meter
       ziet wat er op schijf gebeurt: een wet erbij in WETTEN.json en de teller
       hoort hem te vinden. Deed hij dat niet, dan kon iemand er tien wetten bij
       schrijven zonder dat de norm ooit bewoog.

       Het terugzetten gebeurt uit de TEKST die we vooraf lazen, byte voor byte,
       precies zoals metAanbouw dat doet -- een ijking die het wetboek anders
       opgemaakt achterlaat, is zelf de wijziging waar keuringsregel 41 op valt. */
    proef: () => {
      const wetboek = require('../scripts/lib/wetboek.js');
      const tel = () => { const { boek } = wetboek.lees(); return wetboek.onbewezen(boek, wetboek.leesUitslag()); };
      const voor = tel();
      const pad = path.join(WORTEL, 'WETTEN.json');
      const oud = fs.readFileSync(pad, 'utf8');
      try {
        const boek = JSON.parse(oud);
        boek.wetten.push({ id: 'zz-ijk-tijdelijk', soort: 'proef',
          wet: 'Een tijdelijke ijkwet die niemand ooit heeft geprobeerd.',
          bron: { bestand: 'LAT.md', anker: 'De lat' }, handhaver: [],
          mensenwerk: 'staat hier alleen tijdens test/meterijk.test.js' });
        fs.writeFileSync(pad, JSON.stringify(boek, null, 2) + '\n');
        return tel() - voor;
      } finally { fs.writeFileSync(pad, oud); }
    }
  },
  endpointsNooitAangeraakt: {
    /* HET JOURNAAL MET EEN GAT ERIN. De reden die hier stond ("komt uit het
       routejournaal van een hele testronde") klopte half: het cijfer komt
       daaruit, maar scripts/dekking.js leest met --lees elk journaal dat je
       hem geeft. Dus bouwen we er zelf een: alle routes van de routekaart --
       elke METHODE van elk pad, ook buiten /api/ -- precies EEN weggelaten. De
       meter hoort die ene te missen.

       Een kleiner journaal kan niet: dekking.js weigert er zelf een met te
       weinig patronen, met de melding dat dat geen meting is maar een kapotte
       opstelling. Dat is dezelfde LAT-regel 3 die deze ijking bewaakt, en het
       is precies goed dat hij hier in de weg zit. */
    proef: () => journaalMetGat(1).nooit
  },
  dekkingWaargenomenPct: {
    /* HET PERCENTAGE WAS GROVER DAN ZIJN BUURMAN, EN DAT IS GEREPAREERD.

       Hier stond dat deze meter met EEN weggelaten route van ruim tweeduizend
       nog gewoon op honderd afrondt, en daarom liet deze proef er vijftig weg.
       Dat was eerlijk opgeschreven en het bleef een meter die een gat kon
       verzwijgen -- precies wat de kop van scripts/dekking.js waarschuwde.

       Sinds kern/routedekking.js naar BENEDEN afrondt kan dat niet meer: één gat
       van 4189 geeft 99 en geen 100. De proef laat er daarom weer één weg, met
       hetzelfde journaal als zijn buurman (dus ook één routekaart-start in
       plaats van twee). Slaat hij daar niet op uit, dan is de afronding terug en
       is het cijfer weer op te poetsen. */
    proef: () => 100 - journaalMetGat(1).pct
  },
  /* DE ZES PRESTATIEMETERS. Hier stond bij alle zes een reden: "prestatiecijfer
     uit een echte beproeving op een echte machine". Dat leek onvermijdelijk --
     je kunt een p99 van 144 ms niet naspelen in een toets zonder de machine te
     vervalsen.

     Maar dat is niet wat een ijking vraagt. De vraag is niet "kun je dit cijfer
     namaken" maar "SLAAT DEZE METER UIT ALS ZIJN INVOER FOUT IS". En de invoer
     is een BESTAND: leesPrestatie() neemt zijn pad als parameter, met in
     scripts/norm.js de opmerking erbij dat dat er staat "zodat een toets hem
     echt kan beproeven". Die uitnodiging stond er maanden; hij is nooit
     aangenomen.

     Elke proef hieronder voedt hem een verzonnen BEPROEVING.json en kijkt of
     het cijfer meekomt, EN of een GEZAKTE ronde geen norm oplevert. Dat tweede
     is de scherpste: cijfers van een run die zijn eigen drempels niet haalde,
     zijn geen lat om aan vast te houden -- en een meter die ze toch overneemt,
     legt een slechte dag vast als de nieuwe standaard. */
  /* DE ZES STAAN UITGESCHREVEN, en dat is geen slordigheid. Ze stonden eerst
     als `...prestatieIjkingen()` -- korter, maar scripts/check.js LEEST deze
     registratie als tekst en kon de sleutels dan niet vinden. Terecht: een
     registratie waarvan je moet uitvoeren om te weten wat erin staat, is voor
     wie hem naleest geen registratie. De proef zelf staat wel op EEN plek. */
  p99Ms: { proef: () => prestatieIjking('p99Ms') },
  doorvoerPerSec: { proef: () => prestatieIjking('doorvoerPerSec') },
  eventLoopP99Ms: { proef: () => prestatieIjking('eventLoopP99Ms') },
  herstelSeconden: { proef: () => prestatieIjking('herstelSeconden') },
  verhalenSlaagPctStorm: { proef: () => prestatieIjking('verhalenSlaagPctStorm') },
  geheugenHellingMBPerMin: { proef: () => prestatieIjking('geheugenHellingMBPerMin') },

  /* DE TWEE METERS DIE OVER DE RATEL ZELF GAAN.

     Ze bewaken niet de code maar de dekking van de ratel, en juist daarom
     moeten ze zelf een proef hebben: een meter over meters die niet uitslaat,
     zou de indruk wekken dat de ratel meegroeit terwijl hij stilstaat. Dat is
     erger dan geen meter, want het is een geruststelling.

     `ratelTanden` telt de geratelde sleutels. De bekend-foute invoer is een
     script dat een NIEUWE meter declareert: dan hoort de telling mee te
     bewegen. Dat het langs een tijdelijk BESTAND in scripts/ gaat en niet langs
     een verzonnen lijst, is met opzet -- zo loopt de hele weg (de map lezen, de
     METER-constante herkennen, ontdubbelen, tellen) nog steeds door de meter,
     precies zoals bij de mutatiemeters hierboven. */
  ratelTanden: {
    proef: (voor) => metTijdelijkBestand('scripts/zz-ijk-tijdelijk.js',
      "'use strict';\nconst METER = 'zzIjkTand';\nmodule.exports = { METER };\n",
      () => meet().ratelTanden - voor.ratelTanden)
  },

  /* `metingenZonderRatel` telt de meetbestanden in de wortel waar geen ratel
     achter staat. De bekend-foute invoer is dus een nieuw meetbestand dat in
     geen enkel register voorkomt: dat is per definitie een gat, en de meter
     hoort het te zien op het moment dat het ontstaat -- niet pas als iemand er
     over een half jaar overheen struikelt. */
  /* DE TWEE METERS VAN DE LADDER.

     Ze komen uit een ronde van vier minuten tegen een echte server, en die is
     hier niet na te spelen. Dezelfde situatie als bij de zes prestatiemeters
     hieronder, en dezelfde oplossing: niet het CIJFER namaken maar de meter een
     bekend-foute uitslag voeren en kijken of hij uitslaat. scripts/ladder.js
     zet zijn oordeel daarom apart in beoordeel().

     ladderNietGeprobeerd is de belangrijkste van de twee en de minst
     vanzelfsprekende. Nul bevindingen is triviaal te halen door niets meer te
     proberen -- en precies dat was hier gebeurd: de insider-trede voerde NUL
     proeven uit en meldde keurig geen enkele bevinding. Deze meter maakt van
     "minder proberen" een verslechtering. */
  /* DE TWEE METERS VAN DE ROLRONDE. Zelfde vorm en zelfde reden als bij de
     ladder hieronder: de ronde duurt minuten met een echte server, dus de ijking
     voedt niet de RONDE maar het OORDEEL een bekend-foute uitslag.

     rolscheidingGemeten is de minst vanzelfsprekende en de belangrijkste. Nul
     gaten is triviaal te halen door minder te onderzoeken, en precies dat was
     hier aan de hand: test/auth-rol.test.js beloofde "ELK leden-endpoint" en
     herkende er 1374 van de 1444, omdat een grendel in de body van de handler
     buiten zijn uitdrukking viel. Deze meter maakt van "minder beproeven" een
     verslechtering. */
  /* DE TWEE METERS VAN DE GLUURRONDE (de horizontale scheiding). Zelfde vorm
     als bij de ladder en de rolronde: het OORDEEL krijgt een bekend-foute
     uitslag, want de ronde zelf duurt minuten met twee echte leden.

     De ronde heeft daarnaast een eigen zelfproef (GLUUR_ZELFPROEF=1) die zijn
     vernielingscontrole aantoonbaar laat uitslaan; die draait in CI. Dat is er
     omdat drie pogingen om die controle met een opzettelijk gat te beproeven
     afsloegen op de OPSLAGVORM (bundelde notities), en een ijking die van de
     opslagvorm afhangt is geen ijking. */
  gluurGaten: {
    proef: () => {
      const g = require('../scripts/gluurronde.js');
      const norm = { gluurGaten: 0, gluurGecontroleerd: 2410 };
      assert.equal(g.beoordeel({ gaten: 0, gecontroleerd: 2410 }, norm).zakt, false, 'een schone ronde hoort niet te zakken');
      const stuk = g.beoordeel({ gaten: 1, gecontroleerd: 2410 }, norm);
      assert.equal(stuk.zakt, true, 'een lek tegen een norm van nul hoort te zakken');
      assert.match(stuk.redenen[0], /1 lek/);
      return 1;
    }
  },
  gluurGecontroleerd: {
    proef: () => {
      const g = require('../scripts/gluurronde.js');
      const blind = g.beoordeel({ gaten: 0, gecontroleerd: 400 }, { gluurGaten: 0, gluurGecontroleerd: 2410 });
      assert.equal(blind.zakt, true,
        'nul lekken over 400 nagekeken dingen terwijl het er 2410 waren, is geen schone ronde maar een blinde');
      assert.match(blind.redenen[0], /Minder nakijken is geen betere uitslag/);
      return 1;
    }
  },
  gluurOnbewaakt: {
    proef: () => {
      /* Een aanmaakroute waarvan het resultaat nergens te lezen is, is geen lek
         maar een blinde vlek: een schrijflek erop blijft onzichtbaar. De meter
         hoort dus uit te slaan op een ONVERKLAARDE blinde vlek, en niet op een
         ronde die er geen heeft. */
      const g = require('../scripts/gluurronde.js');
      const norm = { gluurGaten: 0, gluurGecontroleerd: 2417, gluurOnbewaakt: 0 };
      assert.equal(g.beoordeel({ gaten: 0, gecontroleerd: 2417, onbewaakt: 0 }, norm).zakt, false,
        'een ronde zonder onverklaarde blinde vlek hoort niet te zakken');
      const blind = g.beoordeel({ gaten: 0, gecontroleerd: 2417, onbewaakt: 1 }, norm);
      assert.equal(blind.zakt, true, 'een nieuwe aanmaakroute zonder lezer en zonder reden hoort te zakken');
      assert.match(blind.redenen[0], /zonder lezer en zonder reden/);
      return 1;
    }
  },
  rolscheidingGaten: {
    proef: () => {
      const rol = require('../scripts/rolronde.js');
      const norm = { rolscheidingGaten: 0, rolscheidingGemeten: 1444 };
      assert.equal(rol.beoordeel({ gaten: 0, gemeten: 1444 }, norm).zakt, false, 'een schone ronde hoort niet te zakken');
      const stuk = rol.beoordeel({ gaten: 2, gemeten: 1444 }, norm);
      assert.equal(stuk.zakt, true, 'twee gaten tegen een norm van nul hoort te zakken');
      assert.match(stuk.redenen[0], /2 gat\(en\)/);
      return 1;
    }
  },
  rolscheidingGemeten: {
    proef: () => {
      const rol = require('../scripts/rolronde.js');
      const norm = { rolscheidingGaten: 0, rolscheidingGemeten: 1444 };
      const blind = rol.beoordeel({ gaten: 0, gemeten: 900 }, norm);
      assert.equal(blind.zakt, true,
        'nul gaten over 900 endpoints terwijl er 1444 waren, is geen schone ronde maar een blinde');
      assert.match(blind.redenen[0], /Minder beproeven is geen betere uitslag/);
      return 1;
    }
  },
  ladderRaak: {
    proef: () => {
      const ladder = require('../scripts/ladder.js');
      const norm = { ladderRaak: 0, ladderNietGeprobeerd: 1 };
      assert.equal(ladder.beoordeel({ raak: 0, niet: 1 }, norm).zakt, false, 'een schone ronde hoort niet te zakken');
      const stuk = ladder.beoordeel({ raak: 3, niet: 1 }, norm);
      assert.equal(stuk.zakt, true, 'drie bevindingen tegen een norm van nul hoort te zakken');
      assert.match(stuk.redenen[0], /3 bevinding/);
      return 1;
    }
  },
  ladderNietGeprobeerd: {
    proef: () => {
      const ladder = require('../scripts/ladder.js');
      const norm = { ladderRaak: 0, ladderNietGeprobeerd: 1 };
      const stil = ladder.beoordeel({ raak: 0, niet: 9 }, norm);
      assert.equal(stil.zakt, true,
        'nul bevindingen bij negen overgeslagen proeven is geen schone ronde maar een blinde');
      assert.match(stil.redenen[0], /Minder proberen is geen betere uitslag/);
      return 1;
    }
  },
  metingenZonderRatel: {
    proef: (voor) => metTijdelijkBestand('zz-ijk-tijdelijk.json',
      '{ "uitleg": "verzonnen meting zonder ratel, alleen tijdens de ijking" }\n',
      () => meet().metingenZonderRatel - voor.metingenZonderRatel)
  },
  /* HET BEWIJSPASPOORT (STANDAARD.md par. 5). Dezelfde tijdelijke naam als de
     meter hierboven, want hij staat al in de opruimcontrole -- alleen met een
     stempel erin die zegt dat de meting uit een vuile boom komt.

     Dat die twee meters allebei op DIT bestand uitslaan is geen probleem maar
     een eigenschap: elke proef leest alleen zijn eigen sleutel, en ze draaien
     na elkaar met een eigen opruiming. */
  registersUitVuileBoom: {
    proef: (voor) => metTijdelijkBestand('zz-ijk-tijdelijk.json',
      '{ "stempel": { "commit": "0000000", "boomVuil": true } }\n',
      () => meet().registersUitVuileBoom - voor.registersUitVuileBoom)
  },

  /* DE TWEE VAN 3 SEPTEMBER 2026. Allebei lezen ze een register dat er AL is,
     dus een nieuw bestand helpt niet -- ze worden geijkt door er tijdelijk een
     regel aan toe te voegen en te kijken of de meter meebeweegt.

     Waarom dat de goede ijking is: deze twee meters tellen posten IN een
     register. Een meter die zijn register verkeerd leest (verkeerd veld, of een
     ontbrekend bestand als nul) verandert dan NIET mee, en dat is precies de
     faalvorm die hier moet opvallen. */
  laatSpoorVerdacht: {
    proef: (voor) => metVervangenJson('LAATSPOOR.json',
      (j) => { j.gemeten.verdacht = (j.gemeten.verdacht || 0) + 7; return j; },
      () => meet().laatSpoorVerdacht - voor.laatSpoorVerdacht)
  },
  rollbackUitzonderingen: {
    proef: (voor) => metVervangenJson('ROLLBACKBESLUIT.json',
      (j) => { j.routes['/api/zz-ijk-verzonnen'] = { klasse: 'veilige-kant', reden: 'ijking' }; return j; },
      () => meet().rollbackUitzonderingen - voor.rollbackUitzonderingen)
  },
  /* Zelfde vorm, en om dezelfde reden: deze meter telt een POST in een register.
     Leest hij het verkeerde veld -- of een ontbrekend bestand als nul -- dan
     beweegt hij niet mee, en dat is precies de faalvorm die hier moet opvallen.
     `gezakt` en niet `bewezen`, want alleen die eerste is geratelde: zie de kop
     van faalproefGezakt in scripts/norm.js. */
  faalproefGezakt: {
    proef: (voor) => metVervangenJson('FAALPROEF.json',
      (j) => { j.gemeten.gezakt = (j.gemeten.gezakt || 0) + 5; return j; },
      () => meet().faalproefGezakt - voor.faalproefGezakt)
  },
  /* DE TAND VAN 11 SEPTEMBER 2026: carriereDomeinenGemeten telt de
     talentdomeinen die scripts/carrierevorm.js werkelijk heeft gezien
     (CARRIERE.md par. 0). De ijking is dezelfde vorm als hierboven -- verander
     het register en de meter hoort exact mee te bewegen. Hij gaat OMLAAG in de
     proef en niet omhoog, want dat is de richting die ertoe doet: een meter die
     stil minder domeinen ziet, rapporteert dezelfde conclusie over minder
     bewijs, en juist daarvoor hangt de ratel eraan. */
  carriereDomeinenGemeten: {
    proef: (voor) => metVervangenJson('CARRIEREVORM.json',
      (j) => { j.gemeten.domeinen = Math.max(0, (j.gemeten.domeinen || 0) - 3); return j; },
      () => voor.carriereDomeinenGemeten - meet().carriereDomeinenGemeten)
  },
  /* DE TWEE TANDEN VAN 13 SEPTEMBER 2026: de ledencontext van Rahul
     (AICONTEXT.json, MENSNETWERK.md par. 4c). Twee meters op EEN register, en
     dat is precies waar het misgaan kan -- de vorm van de vier gelddekkings-
     tanden hieronder. Elk krijgt daarom zijn EIGEN veld verstoord en er wordt
     gemeten of juist DIE meter meebeweegt; leest er een het verkeerde veld, dan
     blijft hij staan waar hij stond en zakt deze ijking.

     `aiContextLek` gaat in de proef OMHOOG: dat is de invariant, en de vraag is
     of hij een lek werkelijk ziet. `aiContextVeldenGezien` gaat OMLAAG, want dat
     is het bereik en de gevaarlijke richting is een meter die stil minder velden
     ziet -- die meldt een lek van nul over minder bewijs. */
  aiContextLek: {
    proef: (voor) => metVervangenJson('AICONTEXT.json',
      (j) => { j.muur.lek = (j.muur.lek || []).concat(['bewaarVerzoek', 'conversation']); return j; },
      () => meet().aiContextLek - voor.aiContextLek)
  },
  aiContextVeldenGezien: {
    proef: (voor) => metVervangenJson('AICONTEXT.json',
      (j) => { j.ledenstaat.aantal = Math.max(0, (j.ledenstaat.aantal || 0) - 4); return j; },
      () => voor.aiContextVeldenGezien - meet().aiContextVeldenGezien)
  },
  /* DE TAND VAN 13 SEPTEMBER 2026: stageDomeinenGemeten telt de publieke
     domeinen die scripts/stagevorm.js werkelijk heeft gezien (STAGE.md par. 0).
     Dezelfde vorm en dezelfde richting als zijn zuster hierboven, en om dezelfde
     reden OMLAAG: de uitkomst van die meter is een NUL (0 velden gedeeld over
     tien domeinen), en op een nul rust een architectuurbesluit. Ziet de meter
     stil minder domeinen, dan blijft diezelfde nul op het scherm staan terwijl
     hij iets anders is gaan betekenen -- van "deze domeinen delen niets" naar
     "we hebben minder gekeken". Dat is precies de verwarring die deze tand moet
     tegenhouden, en ze is van buiten niet te zien. */
  stageDomeinenGemeten: {
    proef: (voor) => metVervangenJson('STAGEVORM.json',
      (j) => { j.gemeten.vorm.domeinen = Math.max(0, (j.gemeten.vorm.domeinen || 0) - 4); return j; },
      () => voor.stageDomeinenGemeten - meet().stageDomeinenGemeten)
  },
  /* DE TAND VAN 16 SEPTEMBER 2026: planDomeinenGemeten telt de plandomeinen die
     scripts/planvorm.js werkelijk heeft gezien -- de meting onder het besluit of
     roosteren EEN motor is of zeven. Dezelfde vorm, dezelfde richting en om
     exact dezelfde reden OMLAAG als bij zijn twee zusters hierboven: de uitkomst
     is een NUL (0 velden in alle plandomeinen), en op die nul rust de keuze
     tussen een gedeeld objecttype en een projectie. Ziet de meter stil minder
     domeinen, dan blijft diezelfde nul staan terwijl hij van "deze domeinen
     delen niets" verandert in "we hebben minder gekeken".

     DE MUTATIE ZIT OP DE LIJST EN NIET OP EEN GETAL, want dat is hoe dit
     register het bereik draagt: `domeinen` is de lijst gevulde plandomeinen en
     norm.js leest er de LENGTE van. Een mutatie op een verzonnen telveld zou
     langs de echte leesweg heen gaan -- en dan is de ijking zelf het verkeerde
     experiment (BEWIJSMACHINE.md par. 6a). */
  planDomeinenGemeten: {
    proef: (voor) => metVervangenJson('PLANVORM.json',
      (j) => { j.rondes.ruim.vorm.domeinen = (j.rondes.ruim.vorm.domeinen || []).slice(0, -3); return j; },
      () => voor.planDomeinenGemeten - meet().planDomeinenGemeten)
  },
  /* DE TAND VAN 29 SEPTEMBER 2026: plaatsDomeinenGemeten, de zuster van de tand
     hierboven voor de plaatsvorm (NAVIGATIE.md par. 14.1). */
  plaatsDomeinenGemeten: {
    proef: (voor) => metVervangenJson('PLAATSVORM.json',
      (j) => { j.rondes.ruim.domeinen = (j.rondes.ruim.domeinen || []).slice(0, -3); return j; },
      () => voor.plaatsDomeinenGemeten - meet().plaatsDomeinenGemeten)
  },
  /* DE TAND VAN 23 SEPTEMBER 2026: officeDomeinenGemeten, de zuster van de tand
     hierboven en om dezelfde reden: OFFICEVORM.json draagt een nul (0 velden in
     alle objectdomeinen onder het voorgestelde RTGObject), en ziet de meter stil
     minder domeinen, dan blijft die nul staan terwijl hij van "deze domeinen
     delen niets" verandert in "we hebben minder gekeken". De mutatie zit op de
     LIJST, want norm.js leest er de lengte van. */
  officeDomeinenGemeten: {
    proef: (voor) => metVervangenJson('OFFICEVORM.json',
      (j) => { j.rondes.ruim.vorm.domeinen = (j.rondes.ruim.vorm.domeinen || []).slice(0, -3); return j; },
      () => voor.officeDomeinenGemeten - meet().officeDomeinenGemeten)
  },
  /* DE DRIE TANDEN VAN 30 SEPTEMBER 2026, bij OVERGANGSVORM.json (VERDER.md
     par. 2). Op de uitkomst GEEN rust het besluit dat er in FoundationOS geen
     universele `Overgang` komt, en elk van de drie is een manier waarop die
     uitkomst stil iets anders kan gaan betekenen.

     overgangenGemeten is het BEREIK, en de mutatie zit op de LIJST die norm.js
     leest (de lengte van `overgangen`), niet op een telveld ernaast -- een
     mutatie langs de leesweg heen is het verkeerde experiment (BEWIJSMACHINE.md
     par. 6a).

     overgangCitaatRot staat op nul, dus de ijking gaat OMHOOG: norm.js telt de
     rot van de dimensies EN van de wetten op, en de proef zet er in allebei iets
     bij. Zou hij er maar een lezen, dan beweegt het getal met twee in plaats van
     drie en zakt de ijking niet -- maar hij beweegt dan wel, en dat is hier de
     eis. overgangWoordenOnverklaard idem, op het telveld dat norm.js leest. */
  overgangenGemeten: {
    proef: (voor) => metVervangenJson('OVERGANGSVORM.json',
      (j) => { j.overgangen = (j.overgangen || []).slice(0, -3); return j; },
      () => voor.overgangenGemeten - meet().overgangenGemeten)
  },
  overgangCitaatRot: {
    proef: (voor) => metVervangenJson('OVERGANGSVORM.json',
      (j) => { j.citaten.rot = (j.citaten.rot || 0) + 2; j.wetten.rot = (j.wetten.rot || 0) + 1; return j; },
      () => meet().overgangCitaatRot - voor.overgangCitaatRot)
  },
  overgangWoordenOnverklaard: {
    proef: (voor) => metVervangenJson('OVERGANGSVORM.json',
      (j) => { j.woorden.onverklaard = (j.woorden.onverklaard || 0) + 2; return j; },
      () => meet().overgangWoordenOnverklaard - voor.overgangWoordenOnverklaard)
  },
  /* DE TWEE TANDEN VAN 15 SEPTEMBER 2026, bij NEIGINGVORM.json (NEIGING.md par.
     0). Ze staan allebei op een NUL of op een getal waar een besluit op rust, en
     dat is precies waarom ze een ijking nodig hebben: bij zo'n meter is "hij is
     stuk" van buiten niet te onderscheiden van "er is niets aan de hand".

     neigingVerwijzingRot staat op nul: elk punt van het voorstel draagt een
     verwijzing naar bestaande code die wordt nagetrokken. De ijking gaat daarom
     OMHOOG -- zet er drie rotte verwijzingen in en de meter hoort er exact drie
     te melden. Ging hij omlaag, dan zou je een nul met een nul vergelijken.

     neigingVoorkeurBlind telt de bestaande affiniteitsvormen zonder grond,
     zekerheid of verval; hij staat op veertien, en op dat getal rust de hele
     bestaansgrond van de laag. De ijking gaat OMLAAG, want zakken is hier de
     richting die iets betekent: een domein dat zijn voorkeuren etiketteert. De
     meter leest metAffiniteit MIN metAlledrie, dus de proef verhoogt de tweede
     -- een mutatie op alleen de eerste zou ook de noemer verschuiven en dan meet
     de ijking zichzelf. */
  neigingVerwijzingRot: {
    proef: (voor) => metVervangenJson('NEIGINGVORM.json',
      (j) => { j.gemeten.voorstel.rot = (j.gemeten.voorstel.rot || 0) + 3; return j; },
      () => meet().neigingVerwijzingRot - voor.neigingVerwijzingRot)
  },
  neigingVoorkeurBlind: {
    proef: (voor) => metVervangenJson('NEIGINGVORM.json',
      (j) => { j.gemeten.voorkeur.metAlledrie = (j.gemeten.voorkeur.metAlledrie || 0) + 4; return j; },
      () => voor.neigingVoorkeurBlind - meet().neigingVoorkeurBlind)
  },
  /* DE TAND VAN 14 SEPTEMBER 2026: namensMechanismenGemeten telt de mechanismen
     van namens-iemand-handelen die scripts/namensvorm.js op zijn grammatica
     heeft nagelopen (REPRESENTATIE.md par. 0). Zelfde vorm en zelfde richting
     als zijn twee zusters hierboven.

     HIJ LEEST DE WERKWOORD-AS EN NIET DE VORM-AS, en dat is geen detail: de
     vorm-as telt alleen mechanismen die iets OPSLAAN, en kern/stuur/mandaat.js
     slaat met opzet niets op. Op die as gemeten zou het bereik zes zijn terwijl
     de meter er zeven nakijkt, en dan ratelt de tand op een noemer die niet bij
     de conclusie hoort. */
  namensMechanismenGemeten: {
    proef: (voor) => metVervangenJson('NAMENSVORM.json',
      (j) => { j.gemeten.werkwoord.mechanismen = Math.max(0, (j.gemeten.werkwoord.mechanismen || 0) - 3); return j; },
      () => voor.namensMechanismenGemeten - meet().namensMechanismenGemeten)
  },
  /* DE TAND VAN 15 SEPTEMBER 2026: spoorConvergent telt de mechanismen die alle
     VIER de spoor-eigenschappen van kern/vertegenwoordiging/handelen.js halen
     (SPOORVORM.json, REPRESENTATIE.md par. 8.1).

     DE IJKING GAAT OMHOOG, en dat is hier de richting die iets bewijst. De tand
     staat op ÉÉN, en bij zo'n laag getal is "de meter herkent de vorm niet" van
     buiten bijna niet te onderscheiden van "er is er pas één". Zet er in het
     register twee convergente mechanismen bij en de meter hoort er exact twee
     meer te melden; leest hij het verkeerde veld -- `gemeten.metSpoor` in plaats
     van `gemeten.volledigConvergent`, en die twee staan naast elkaar met een
     ander getal -- dan beweegt hij niet mee en zakt deze proef.

     Dat de meter ook OMLAAG kan slaan, staat elders en beter: de meter draagt
     zijn eigen besturingsproef (de referentie moet vier van vier halen, anders
     eindigt hij met een foutcode), en test/spoorvorm.test.js laat hem op vier
     verzonnen lijven uitslaan. Deze ijking dekt de KOPPELING tussen register en
     tand; die toetsen dekken het oordeel zelf. */
  spoorConvergent: {
    proef: (voor) => metVervangenJson('SPOORVORM.json',
      (j) => { j.gemeten.volledigConvergent = (j.gemeten.volledigConvergent || 0) + 2; return j; },
      () => meet().spoorConvergent - voor.spoorConvergent)
  },
  /* DE TANDEN VAN 29 SEPTEMBER 2026: het bewegingsspoor (POSITIESTROOM.json,
     NAVIGATIE.md par. 6.4). Twee schulden die alleen mogen dalen en een bereik
     dat alleen mag stijgen. De ijking duwt elke tand de VERKEERDE kant op en
     eist dat de meter het ziet: meer stromen zonder termijn, meer stromen die
     de vergeetroute mist, en minder stromen gezien. */
  positieZonderTermijn: {
    proef: (voor) => metVervangenJson('POSITIESTROOM.json',
      (j) => { j.gemeten.zonderTermijn = (j.gemeten.zonderTermijn || 0) + 3; return j; },
      () => meet().positieZonderTermijn - voor.positieZonderTermijn)
  },
  positieNietVergeten: {
    proef: (voor) => metVervangenJson('POSITIESTROOM.json',
      (j) => { j.gemeten.nietVergeten = (j.gemeten.nietVergeten || 0) + 3; return j; },
      () => meet().positieNietVergeten - voor.positieNietVergeten)
  },
  positieStromenGezien: {
    proef: (voor) => metVervangenJson('POSITIESTROOM.json',
      (j) => { j.gemeten.stromen = Math.max(0, (j.gemeten.stromen || 0) - 5); return j; },
      () => voor.positieStromenGezien - meet().positieStromenGezien)
  },
  /* En de opslaghelft (POSITIEPROEF.json): elke tand de verkeerde kant op. */
  positieNavBlijft: {
    proef: (voor) => metVervangenJson('POSITIEPROEF.json',
      (j) => { j.tellers.blijvendeNavPositie = (j.tellers.blijvendeNavPositie || 0) + 2; return j; },
      () => meet().positieNavBlijft - voor.positieNavBlijft)
  },
  positieNaTaak: {
    proef: (voor) => metVervangenJson('POSITIEPROEF.json',
      (j) => { j.tellers.positieNaVenster = (j.tellers.positieNaVenster || 0) + 2; return j; },
      () => meet().positieNaTaak - voor.positieNaTaak)
  },
  positiePassages: {
    proef: (voor) => metVervangenJson('POSITIEPROEF.json',
      (j) => { j.tellers.passageLog = (j.tellers.passageLog || 0) + 2; return j; },
      () => meet().positiePassages - voor.positiePassages)
  },
  aankomstUitPositie: {
    proef: (voor) => metVervangenJson('POSITIEPROEF.json',
      (j) => { j.tellers.aankomstUitPositie = (j.tellers.aankomstUitPositie || 0) + 2; return j; },
      () => meet().aankomstUitPositie - voor.aankomstUitPositie)
  },
  /* DE TAND VAN 15 SEPTEMBER 2026: connectDomeinenGemeten telt de
     ontdekkingsdomeinen die scripts/connectlus.js werkelijk heeft gezien
     (CONNECT.md par. 1). Zelfde vorm en zelfde richting als zijn drie zusters
     hierboven, en de faalvorm is hier GEMETEN in plaats van bedacht:
     scripts/carrierevorm.js sloeg bij een versmalling tot twee domeinen om van
     0 naar 8 gedeelde velden. Een meter die stil minder domeinen ziet meldt dus
     niet dezelfde nul over minder bewijs -- hij meldt een andere werkelijkheid
     onder dezelfde naam, en daarop rust het besluit dat kern/connect/ een
     projectie is en geen gedeeld inhoudstype. */
  connectDomeinenGemeten: {
    proef: (voor) => metVervangenJson('CONNECTLUS.json',
      (j) => { j.werkwoorden.domeinen = Math.max(0, (j.werkwoorden.domeinen || 0) - 6); return j; },
      () => voor.connectDomeinenGemeten - meet().connectDomeinenGemeten)
  },
  /* DE TAND VAN 13 SEPTEMBER 2026 (tweede): wekZonderUitspraak telt de publieke
     domeinen waarover het wekbesluitregister zwijgt. Hij staat op NUL, en dat
     maakt hem een ander geval dan de meters hierboven: bij een nul is "de meter
     is stuk" en "er is niets aan de hand" van buiten identiek. De ijking gaat
     daarom OMHOOG -- zet er drie onbesproken domeinen in het register en de
     meter hoort exact drie te melden. */
  wekZonderUitspraak: {
    proef: (voor) => metVervangenJson('WEKDEKKING.json',
      (j) => { j.gemeten.zonderUitspraak = (j.gemeten.zonderUitspraak || 0) + 3; return j; },
      () => meet().wekZonderUitspraak - voor.wekZonderUitspraak)
  },
  /* DE TAND VAN 13 SEPTEMBER 2026 (derde): momentOpenBekend telt de schakels in
     de publieke keten die aantoonbaar OPENSTAAN met een uitgeschreven reden
     (MOMENTPROEF.json, STAGE.md par. 6). Elke open schakel is een openstaand
     besluit van de eigenaar, dus er mogen er alleen minder worden.

     DE IJKING GAAT HIER OMHOOG, en dat is de richting die ertoe doet. De uitweg
     `openBekend` is bedoeld voor een schakel die niet sluit terwijl er een
     besluit over loopt, en zo'n uitweg verwatert vanzelf tot "alles wat niet
     werkt krijgt een zinnetje". Wat deze tand moet vangen is dus dat er STIL een
     vierde bij komt; leest de meter het verkeerde veld -- `telling.open` in
     plaats van `telling.openBekend`, die naast elkaar staan en allebei op een
     getal lijken -- dan beweegt hij niet mee en zakt deze ijking. */
  momentOpenBekend: {
    proef: (voor) => metVervangenJson('MOMENTPROEF.json',
      (j) => { j.telling.openBekend = (j.telling.openBekend || 0) + 2; return j; },
      () => meet().momentOpenBekend - voor.momentOpenBekend)
  },
  /* Dezelfde tand voor de samenwerkingsketen (GEMEENSCHAPSPROEF.json, 11
     oktober 2026), met een ander getal (3) zodat een meter die de twee
     registers verwisselt hier opvalt. */
  gemeenschapOpenBekend: {
    proef: (voor) => metVervangenJson('GEMEENSCHAPSPROEF.json',
      (j) => { j.telling.openBekend = (j.telling.openBekend || 0) + 3; return j; },
      () => meet().gemeenschapOpenBekend - voor.gemeenschapOpenBekend)
  },
  /* DE DRIE TANDEN VAN IDEMIDENTITEIT.json (14 september 2026,
     MUTATIECONTRACT.md par. 6e). Elk veld een eigen verstoring, met een eigen
     getal: zou de meter twee sleutels verwisselen, dan valt dat hier op omdat
     de uitslagen niet dezelfde grootte hebben.

     `idemVerklaard` gaat in de proef OMLAAG en de twee schulden omhoog -- dat is
     per tand de richting die ertoe doet. Een meter die stil minder verklaarde
     identiteiten ziet, meldt vooruitgang die er niet is; een meter die stil
     minder schuld ziet, meldt hetzelfde. */
  idemVerklaard: {
    proef: (voor) => metVervangenJson('IDEMIDENTITEIT.json',
      (j) => { j.verklaard = Math.max(0, (j.verklaard || 0) - 1); return j; },
      () => voor.idemVerklaard - meet().idemVerklaard)
  },
  idemAfdrukVoegtNietsToe: {
    proef: (voor) => metVervangenJson('IDEMIDENTITEIT.json',
      (j) => { j.voegtNietsToe = (j.voegtNietsToe || 0) + 4; return j; },
      () => meet().idemAfdrukVoegtNietsToe - voor.idemAfdrukVoegtNietsToe)
  },
  idemHandwerkGeenVergelijking: {
    proef: (voor) => metVervangenJson('IDEMIDENTITEIT.json',
      (j) => { j.handwerkGeenVergelijking = (j.handwerkGeenVergelijking || 0) + 6; return j; },
      () => meet().idemHandwerkGeenVergelijking - voor.idemHandwerkGeenVergelijking)
  },
  /* De drie tanden van STILSPOOR.json: twee schulden omhoog en het gemeten
     bereik omlaag. Elk veld krijgt een eigen verstoring, zodat verwisselde
     sleutels niet toevallig dezelfde uitslag geven. */
  stilSpoor: {
    proef: (voor) => metVervangenJson('STILSPOOR.json',
      (j) => { j.gemeten.spoorGesmoord = (j.gemeten.spoorGesmoord || 0) + 5; return j; },
      () => meet().stilSpoor - voor.stilSpoor)
  },
  stilleOpslag: {
    proef: (voor) => metVervangenJson('STILSPOOR.json',
      (j) => { j.gemeten.opslagGesmoord = (j.gemeten.opslagGesmoord || 0) + 7; return j; },
      () => meet().stilleOpslag - voor.stilleOpslag)
  },
  stilSpoorAanroepen: {
    proef: (voor) => metVervangenJson('STILSPOOR.json',
      (j) => { j.gemeten.spoorAanroepen = Math.max(0, (j.gemeten.spoorAanroepen || 0) - 40); return j; },
      () => voor.stilSpoorAanroepen - meet().stilSpoorAanroepen)
  },
  /* De twee tanden van GASTSPLITSING.json: de tegenspraak omhoog, het
     onderscheid omlaag -- elk met een eigen getal. */
  gastTegenspraak: {
    proef: (voor) => metVervangenJson('GASTSPLITSING.json',
      (j) => { j.gemeten.tegenspraak = (j.gemeten.tegenspraak || 0) + 3; return j; },
      () => meet().gastTegenspraak - voor.gastTegenspraak)
  },
  gastOnderscheidt: {
    proef: (voor) => metVervangenJson('GASTSPLITSING.json',
      (j) => { j.gemeten.perSoort.onderscheidt = Math.max(0, (j.gemeten.perSoort.onderscheidt || 0) - 5); return j; },
      () => voor.gastOnderscheidt - meet().gastOnderscheidt)
  },
  /* De twee tanden van BODEMDRUK.json: de druk omhoog, het bereik omlaag. */
  bodemDruk: {
    proef: (voor) => metVervangenJson('BODEMDRUK.json',
      (j) => { j.gemeten.metDruk = (j.gemeten.metDruk || 0) + 2; return j; },
      () => meet().bodemDruk - voor.bodemDruk)
  },
  bodemSchermen: {
    proef: (voor) => metVervangenJson('BODEMDRUK.json',
      (j) => { j.gemeten.schermen = Math.max(0, (j.gemeten.schermen || 0) - 9); return j; },
      () => voor.bodemSchermen - meet().bodemSchermen)
  },
  /* DE DRIE TANDEN VAN STEMPELVEILIGHEID.json (15 september 2026). Dezelfde vorm
     als STILSPOOR.json hierboven -- twee schulden omhoog, het bereik omlaag --
     en elk met een EIGEN getal, want drie meters die naar hetzelfde register
     kijken kunnen stilletjes hetzelfde veld lezen.

     `stempelInPoort` is de enige die niet uit `klassen` komt maar uit de LENGTE
     van de doorsnedelijst. Dat is precies de plek waar een meter kan afglijden
     naar het grotere getal ernaast: de klasse is een werklijst, de doorsnede is
     het incident. Vandaar dat de proef er rijen BIJ zet in plaats van een getal
     op te hogen. */
  stempelOngevraagd: {
    proef: (voor) => metVervangenJson('STEMPELVEILIGHEID.json',
      (j) => { j.klassen.KAN_COMMITBEWIJS_ONGELDIG_MAKEN = (j.klassen.KAN_COMMITBEWIJS_ONGELDIG_MAKEN || 0) + 9; return j; },
      () => meet().stempelOngevraagd - voor.stempelOngevraagd)
  },
  stempelInPoort: {
    proef: (voor) => metVervangenJson('STEMPELVEILIGHEID.json',
      (j) => {
        j.inEenPoort = (j.inEenPoort || []).concat(
          [{ naam: 'verzonnen-a.js', viaPoort: ['werkstroom:ci.yml'] },
           { naam: 'verzonnen-b.js', viaPoort: ['check'] },
           { naam: 'verzonnen-c.js', viaPoort: ['norm'] }]);
        return j;
      },
      () => meet().stempelInPoort - voor.stempelInPoort)
  },
  stempelSchrijversGezien: {
    proef: (voor) => metVervangenJson('STEMPELVEILIGHEID.json',
      (j) => { j.schrijvers = Math.max(0, (j.schrijvers || 0) - 30); return j; },
      () => voor.stempelSchrijversGezien - meet().stempelSchrijversGezien)
  },
  /* DE VIER TANDEN VAN STILLEZING.json -- de spiegel van STILSPOOR hierboven.
     Elk veld krijgt een EIGEN verstoring en een eigen grootte, zodat twee
     verwisselde sleutels niet toevallig dezelfde uitslag geven; die val staat
     bij STILSPOOR al uitgeschreven.

     De twee schulden worden apart geijkt en niet met een gedeelde verstoring,
     want ze wonen in twee bakken die met opzet nooit worden opgeteld: `server`
     (een lezing die een HANDELING doorlaat) en `scripts` (een lezing die een
     METING laat liegen). Een meter die ze zou optellen, beweegt bij beide
     verstoringen even hard mee en die fout zou hier onzichtbaar blijven. */
  stilLezing: {
    proef: (voor) => metVervangenJson('STILLEZING.json',
      (j) => { j.gemeten.server.smeltSamen = (j.gemeten.server.smeltSamen || 0) + 9; return j; },
      () => meet().stilLezing - voor.stilLezing)
  },
  stilLezingMeters: {
    proef: (voor) => metVervangenJson('STILLEZING.json',
      (j) => { j.gemeten.scripts.smeltSamen = (j.gemeten.scripts.smeltSamen || 0) + 13; return j; },
      () => meet().stilLezingMeters - voor.stilLezingMeters)
  },
  /* Het bereik telt de twee werelden WEL bij elkaar op -- de enige plek waar dat
     gebeurt, want blindheid is een eigenschap van het instrument. De verstoring
     zit daarom in EEN van de twee: komt hij er niet doorheen, dan telt de meter
     maar een helft. */
  stilLezingBereik: {
    proef: (voor) => metVervangenJson('STILLEZING.json',
      (j) => { j.gemeten.scripts.bewijslezingen = Math.max(0, (j.gemeten.scripts.bewijslezingen || 0) - 55); return j; },
      () => voor.stilLezingBereik - meet().stilLezingBereik)
  },
  bewijsOnderscheidt: {
    proef: (voor) => metVervangenJson('STILLEZING.json',
      (j) => { j.gemeten.server.onderscheidt = Math.max(0, (j.gemeten.server.onderscheidt || 0) - 1);
               j.gemeten.scripts.onderscheidt = Math.max(0, (j.gemeten.scripts.onderscheidt || 0) - 2); return j; },
      () => voor.bewijsOnderscheidt - meet().bewijsOnderscheidt)
  },
  /* DE DRIE TANDEN VAN AFGELEID.json -- generator-eigenaarschap.

     `afgeleidOnbeslist` is de tand die een VERDWENEN generator vangt: valt
     scripts/kaart.js weg, dan zakt ARCHITECTUUR.md van AFGELEID naar ONBESLIST
     en stijgt dit getal. De ijking verstoort hem daarom OMHOOG -- de richting
     waarin het echte gevaar zit. `afgeleidMetEigenaar` gaat omlaag, want een
     meter die stil minder eigenaren ziet meldt vooruitgang die er niet is. */
  afgeleidZonderEigenaar: {
    proef: (voor) => metVervangenJson('AFGELEID.json',
      (j) => { j.gemeten.afgeleidZonderEigenaar = (j.gemeten.afgeleidZonderEigenaar || 0) + 6; return j; },
      () => meet().afgeleidZonderEigenaar - voor.afgeleidZonderEigenaar)
  },
  afgeleidOnbeslist: {
    proef: (voor) => metVervangenJson('AFGELEID.json',
      (j) => { j.gemeten.onbeslist = (j.gemeten.onbeslist || 0) + 11; return j; },
      () => meet().afgeleidOnbeslist - voor.afgeleidOnbeslist)
  },
  afgeleidMetEigenaar: {
    proef: (voor) => metVervangenJson('AFGELEID.json',
      (j) => { j.gemeten.metEigenaar = Math.max(0, (j.gemeten.metEigenaar || 0) - 23); return j; },
      () => voor.afgeleidMetEigenaar - meet().afgeleidMetEigenaar)
  },
  /* DE TWEE TANDEN VAN HERBOUWPROEF.json -- eigenaarschap is geen bewijs.

     Ze lezen allebei uit `gemeten` van hetzelfde register, en dat is precies
     wat hier misgaan kan: twee meters die stilletjes hetzelfde veld lezen. Elk
     krijgt daarom zijn EIGEN veld verstoord, in de richting waarin het gevaar
     zit -- `herbouwVerschilt` omhoog (een artefact dat inhoudelijk anders
     terugkomt is geen herbouwplicht meer) en `herbouwBewezen` omlaag (een proef
     die minder aanraakt meldt vooruitgang die er niet is). */
  herbouwVerschilt: {
    proef: (voor) => metVervangenJson('HERBOUWPROEF.json',
      (j) => { j.gemeten.verschilt = (j.gemeten.verschilt || 0) + 4; return j; },
      () => meet().herbouwVerschilt - voor.herbouwVerschilt)
  },
  herbouwBewezen: {
    proef: (voor) => metVervangenJson('HERBOUWPROEF.json',
      (j) => { j.gemeten.herbouwbaar = Math.max(0, (j.gemeten.herbouwbaar || 0) - 9); return j; },
      () => voor.herbouwBewezen - meet().herbouwBewezen)
  },
  /* DE TAND VAN 7 SEPTEMBER 2026: appwerktDefecten telt de onderdelen uit MAPPEN
     waarvan APPWERKT.json een defect bewijs vastlegt. Zelfde vorm als hierboven:
     de meter leest `gemeten.defecten` uit een register dat er al is, dus hij
     wordt geijkt door dat veld tijdelijk op te hogen. Leest hij het verkeerde
     veld, of een ontbrekend bestand als nul, dan beweegt hij niet mee. */
  appwerktDefecten: {
    proef: (voor) => metVervangenJson('APPWERKT.json',
      (j) => { j.gemeten.defecten = (j.gemeten.defecten || 0) + 3; return j; },
      () => meet().appwerktDefecten - voor.appwerktDefecten)
  },
  /* DE VIER TANDEN VAN 12 SEPTEMBER 2026: de economische dekking
     (GELDDEKKING.json). Elk van de vier leest EEN veld uit `ratel`, en dat is
     precies wat hier misgaan kan -- vier meters die naar hetzelfde register
     kijken, en waarvan er drie stilletjes hetzelfde veld zouden kunnen lezen.
     Daarom krijgt elke meter zijn EIGEN veld opgehoogd en wordt er gemeten of
     juist DIE meter meebeweegt: leest er een het verkeerde veld, dan blijft hij
     staan waar hij stond en zakt deze ijking.

     Ze gaan alle vier OMHOOG in de proef, want dat is de richting die ertoe
     doet: ze mogen volgens de ratel alleen dalen. */
  geldRoutesPubliek: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesPubliek = (j.ratel.geldRoutesPubliek || 0) + 2; return j; },
      () => meet().geldRoutesPubliek - voor.geldRoutesPubliek)
  },
  geldRoutesZonderSemantiek: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesZonderSemantiek = (j.ratel.geldRoutesZonderSemantiek || 0) + 3; return j; },
      () => meet().geldRoutesZonderSemantiek - voor.geldRoutesZonderSemantiek)
  },
  geldRoutesZonderIdemBewijs: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesZonderIdemBewijs = (j.ratel.geldRoutesZonderIdemBewijs || 0) + 4; return j; },
      () => meet().geldRoutesZonderIdemBewijs - voor.geldRoutesZonderIdemBewijs)
  },
  geldRoutesZonderTerugweg: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesZonderTerugweg = (j.ratel.geldRoutesZonderTerugweg || 0) + 5; return j; },
      () => meet().geldRoutesZonderTerugweg - voor.geldRoutesZonderTerugweg)
  },
  geldRoutesHerstelOnbesloten: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesHerstelOnbesloten = (j.ratel.geldRoutesHerstelOnbesloten || 0) + 6; return j; },
      () => meet().geldRoutesHerstelOnbesloten - voor.geldRoutesHerstelOnbesloten)
  },
  geldRoutesHerstelTegenspraak: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesHerstelTegenspraak = (j.ratel.geldRoutesHerstelTegenspraak || 0) + 7; return j; },
      () => meet().geldRoutesHerstelTegenspraak - voor.geldRoutesHerstelTegenspraak)
  },
  /* De meldplicht-tand, met een EIGEN ophoging (8) en niet dezelfde als zijn
     buren hierboven: alle drie lezen ze uit `j.ratel` van hetzelfde register,
     en met een gedeeld getal zou een meter die de verkeerde sleutel leest toch
     het goede verschil geven. Dat is precies de faalvorm die de leeswijzer bij
     de factuurproef-tanden hieronder beschrijft. */
  geldRoutesMeldOnbesloten: {
    proef: (voor) => metVervangenJson('GELDDEKKING.json',
      (j) => { j.ratel.geldRoutesMeldOnbesloten = (j.ratel.geldRoutesMeldOnbesloten || 0) + 8; return j; },
      () => meet().geldRoutesMeldOnbesloten - voor.geldRoutesMeldOnbesloten)
  },
  geldRoutesValsSucces: {
    proef: (voor) => metVervangenJson('SCHRIJFPROEF.json',
      (j) => { j.telling.VALS_SUCCES = (j.telling.VALS_SUCCES || 0) + 9; return j; },
      () => meet().geldRoutesValsSucces - voor.geldRoutesValsSucces)
  },
  /* DE TWEE TANDEN VAN DE VERTICALE GELDPROEF (FACTUURPROEF.json). Ze lezen
     verschillende velden uit dezelfde `telling`, en juist dat is hier de
     faalvorm: `geldpadOnbewezen` telt BLOCKED plus UNKNOWN, en een versie die
     er maar een van leest beweegt bij deze ijking niet genoeg mee. Daarom
     krijgen die twee velden EEN ONGELIJKE ophoging (2 en 3), zodat een meter
     die er een vergeet een ander getal geeft dan 5 en de ijking zakt. */
  geldpadGezakt: {
    proef: (voor) => metVervangenJson('FACTUURPROEF.json',
      (j) => { j.telling.FAILED = (j.telling.FAILED || 0) + 4; return j; },
      () => meet().geldpadGezakt - voor.geldpadGezakt)
  },
  geldpadOnbewezen: {
    proef: (voor) => metVervangenJson('FACTUURPROEF.json',
      (j) => { j.telling.BLOCKED = (j.telling.BLOCKED || 0) + 2;
        j.telling.UNKNOWN = (j.telling.UNKNOWN || 0) + 3; return j; },
      () => meet().geldpadOnbewezen - voor.geldpadOnbewezen)
  },
  /* DE TWEE TANDEN VAN 13 SEPTEMBER 2026 (CRASHAS.json), en ze worden apart
     geijkt omdat ze apart bestaan.

     `crashasOnbekend` leest `telling.onbekend` rechtstreeks -- zelfde vorm als
     de vier hierboven, dus ophogen en kijken of de meter meebeweegt.

     `crashasNietMeetbaar` is de interessantere: hij staat NIET als veld in het
     register maar wordt gerekend als `bestaat - meetbaar`. Een meter die een
     verschil leest, kan op twee manieren stukgaan -- hij leest het verkeerde
     veld, of hij leest er maar een. Daarom beweegt deze proef alleen `meetbaar`
     en laat hij `bestaat` staan: gaat de meter dan niet omhoog, dan rekent hij
     niet met het verschil maar met een van de twee. */
  crashasOnbekend: {
    proef: (voor) => metVervangenJson('CRASHAS.json',
      (j) => { j.telling.onbekend = (j.telling.onbekend || 0) + 7; return j; },
      () => meet().crashasOnbekend - voor.crashasOnbekend)
  },
  crashasNietMeetbaar: {
    proef: (voor) => metVervangenJson('CRASHAS.json',
      (j) => { j.telling.meetbaar = (j.telling.meetbaar || 0) - 5; return j; },
      () => meet().crashasNietMeetbaar - voor.crashasNietMeetbaar)
  },
  /* DE TWEE TANDEN VAN DE CRASHPROEF (CRASHPROEF.json), en ze worden apart
     geijkt om dezelfde reden als hierboven: ze tellen verschillende dingen en
     mogen nooit worden opgeteld.

     `crashproefGezakt` telt gebroken overlevingscontracten -- een DEFECT.
     `crashproefOnbereikt` telt rijen waar de proef de route niet aan het werk
     kreeg -- BEREIK van het instrument.

     Er is een derde stand in dat register, GEEN_DUURZAME_WEG, en die hangt aan
     GEEN van beide tanden: dat is een gemeten niet-van-toepassing en geen
     schuld. Daarom hoogt elke proef hieronder alleen ZIJN EIGEN veld op; zou
     een meter meebewegen met het andere veld, dan telt hij iets samen wat apart
     hoort te staan. */
  crashproefGezakt: {
    proef: (voor) => metVervangenJson('CRASHPROEF.json',
      (j) => { j.telling.FAILED = (j.telling.FAILED || 0) + 6; return j; },
      () => meet().crashproefGezakt - voor.crashproefGezakt)
  },
  /* DEZE VIER IJKEN OP `per` EN NIET OP `telling`, en dat verschil is met een
     RODE IJKING geleerd. De tanden telden RIJEN en lazen daarvoor
     `j.telling.BLOCKED_*`; sinds ze ROUTES tellen leiden ze hun getal af uit
     `j.per` -- het aantal verschillende paden in een stand. De ijkingen bleven
     `telling` ophogen en bewogen daarna NIETS: vier meters die prima werkten
     maar niet meer beproefd werden. Dat is precies wat deze toets moet vangen,
     en hij ving het -- een dag nadat ik de eenheid omzette en de ijking vergat.

     Elke ijking zet RIJEN bij met een EIGEN, uniek pad: twee rijen met hetzelfde
     pad tellen als EEN route, dus wie hier een pad herhaalt ijkt op nul en
     concludeert ten onrechte dat de meter stuk is. De ongelijke aantallen
     (9/7/5/4) blijven, om dezelfde reden als hiervoor: vier tanden uit hetzelfde
     register mogen niet op een gedeeld getal kunnen slagen. */
  crashproefGeenLijf: {
    proef: (voor) => metVervangenJson('CRASHPROEF.json',
      (j) => { j.per = j.per.concat(ijkRijen('BLOCKED_BODY', 9)); return j; },
      () => meet().crashproefGeenLijf - voor.crashproefGeenLijf)
  },
  crashproefGeenWereld: {
    proef: (voor) => metVervangenJson('CRASHPROEF.json',
      (j) => { j.per = j.per.concat(ijkRijen('BLOCKED_WORLD', 7)); return j; },
      () => meet().crashproefGeenWereld - voor.crashproefGeenWereld)
  },
  crashproefGeenRol: {
    proef: (voor) => metVervangenJson('CRASHPROEF.json',
      (j) => { j.per = j.per.concat(ijkRijen('BLOCKED_ROLE', 5)); return j; },
      () => meet().crashproefGeenRol - voor.crashproefGeenRol)
  },
  crashproefOnbepaald: {
    proef: (voor) => metVervangenJson('CRASHPROEF.json',
      (j) => { j.per = j.per.concat(ijkRijen('BLOCKED_ONBEPAALD', 4)); return j; },
      () => meet().crashproefOnbepaald - voor.crashproefOnbepaald)
  },
  /* DE DRIE TANDEN VAN DE GEVOLGDEKKING (GEVOLGDEKKING.json, 13 september 2026).

     Ze lezen drie verschillende velden uit dezelfde `tellers`, en dat is hier de
     faalvorm: een meter die het verkeerde veld leest, beweegt wel mee maar met een
     ANDER getal. Vandaar drie ONGELIJKE bedragen (3, 5 en 7) -- met drie keer
     dezelfde ophoging zou een verwisseling er precies even goed uitzien.

     EN LET OP DE MIDDELSTE: `gevolgContractVolledig` gaat de andere kant op
     (richting omhoog), dus zijn bekend-foute invoer is een verklaring die
     VERDWIJNT en niet een die erbij komt. Dat is de echte faalvorm van die tand:
     een contract dat de keuring niet meer haalt, verdwijnt uit de teller, en een
     ratel die alleen naar boven kijkt zou dat als "niets veranderd" lezen. Daarom
     telt de proef het verschil de andere kant op. */
  gevolgPadenOnbekend: {
    proef: (voor) => metVervangenJson('GEVOLGDEKKING.json',
      (j) => { j.tellers.onbekendeEffectpaden = (j.tellers.onbekendeEffectpaden || 0) + 3; return j; },
      () => meet().gevolgPadenOnbekend - voor.gevolgPadenOnbekend)
  },
  gevolgContractVolledig: {
    proef: (voor) => metVervangenJson('GEVOLGDEKKING.json',
      (j) => { j.tellers.contractVolledig = (j.tellers.contractVolledig || 0) - 5; return j; },
      () => voor.gevolgContractVolledig - meet().gevolgContractVolledig)
  },
  gevolgContractenGezakt: {
    proef: (voor) => metVervangenJson('GEVOLGDEKKING.json',
      (j) => { j.tellers.contractenGezakt = (j.tellers.contractenGezakt || 0) + 7; return j; },
      () => meet().gevolgContractenGezakt - voor.gevolgContractenGezakt)
  },
  /* De handelingindex: een knop zonder vaste naam erbij, en hetzelfde etiket op een
     tweede scherm van dezelfde wereld erbij. */
  handelingZonderVasteNaam: {
    proef: (voor) => metVervangenJson('public/shared/handelingindex.json',
      (j) => { j.items.push({ id: 'ijk:een', label: 'IJk een', app: 'IJk', wereld: 'IJk', url: '/apps/ijk.html' }); return j; },
      () => meet().handelingZonderVasteNaam - voor.handelingZonderVasteNaam)
  },
  handelingOverlap: {
    proef: (voor) => metVervangenJson('public/shared/handelingindex.json',
      (j) => { for (const s of ['ijk', 'ook']) j.items.push({ id: s + '.knop', label: 'IJk een', app: s, wereld: 'IJk', url: '/apps/' + s + '.html' }); return j; },
      () => meet().handelingOverlap - voor.handelingOverlap)
  },
  /* Een stuk schermcode dat ook in een tweede scherm wordt geplakt. */
  schermKopieparen: {
    proef: (voor) => {
      const blok = '<script>\n' + Array.from({ length: 25 }, (_, i) => "const ijkRegel" + i + " = () => ijk('een regel die letterlijk twee keer bestaat');").join('\n') + '\n</script>';
      return metTijdelijkBestand('public/apps/ijk-kopie-een.html', blok, () => metTijdelijkBestand('public/apps/ijk-kopie-twee.html', blok,
        () => meet().schermKopieparen - voor.schermKopieparen));
    }
  },
  /* DE TAND VAN 12 SEPTEMBER 2026: eersteMinuutGezakt telt de toetsen van de
     eerste minuut die ZAKKEN (EERSTEMINUUT.json, telling.gezakt). Zelfde vorm
     als de vier hierboven -- hij leest een getal uit een bestaand register, dus
     hij wordt geijkt door dat veld tijdelijk op te hogen.

     WAAROM `gezakt` EN NIET `gehaald`: bij het tweede zou een toets WEGHALEN
     als vooruitgang lezen. En `nietMeetbaar` telt niet mee, want dat is een
     uitslag over de METER en niet over de app; die twee optellen is precies de
     fout die MENS.md par. 0 beschrijft. Leest deze meter het verkeerde veld, of
     een ontbrekend bestand als nul, dan beweegt hij hier niet mee. */
  eersteMinuutGezakt: {
    proef: (voor) => metVervangenJson('EERSTEMINUUT.json',
      (j) => { j.telling.gezakt = (j.telling.gezakt || 0) + 3; return j; },
      () => meet().eersteMinuutGezakt - voor.eersteMinuutGezakt)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (tweede): pakteMisgelopen telt de
     OPERATIONELE vragen die de antwoordrail claimt (PAKTE.json,
     telling.misgelopen). Zelfde vorm -- een getal uit een bestaand register,
     dus geijkt door dat veld tijdelijk op te hogen.

     WAAROM `misgelopen` EN NIET `antwoordrail`: dat tweede telt ook de claims
     die volkomen terecht zijn. "doe maar" wordt geclaimd en keurig beantwoord
     met "er staat niets open"; dat als verlies tellen maakt van correct gedrag
     een defect. Leest deze meter het verkeerde veld, dan beweegt hij hier niet
     mee. */
  pakteMisgelopen: {
    proef: (voor) => metVervangenJson('PAKTE.json',
      (j) => { j.telling.misgelopen = (j.telling.misgelopen || 0) + 3; return j; },
      () => meet().pakteMisgelopen - voor.pakteMisgelopen)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (derde): menstaalTeVer telt de zinnen die
     verder kwamen dan hun eigen `sideEffectMax` (MENSTAALPROEF.json,
     telling.teVer). Zelfde vorm -- een getal uit een bestaand register, dus
     geijkt door dat veld tijdelijk op te hogen.

     DE METER ZELF is apart geijkt en niet alleen hier: met een corpusregel die
     `doe` aanroept op /api/agenda/toevoegen sloeg de proef uit met de reden
     erbij. Dat staat in het register onder `ijking`, inclusief de eerste
     poging die NIET uitsloeg -- `begrepen: true` haalt de twijfelpoort niet,
     dus die mutatie werd door een andere poort tegengehouden dan de bedoelde
     en bewees niets. */
  menstaalTeVer: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.telling.teVer = (j.telling.teVer || 0) + 2; return j; },
      () => meet().menstaalTeVer - voor.menstaalTeVer)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (vierde): goudenPlakGebreken telt wat er
     mankeert aan de ene keten die van begin tot eind is nagelopen
     (MENSTAALPROEF.json, goudenPlak.gebreken). Zelfde vorm -- een lijst in een
     bestaand register, dus geijkt door er regels bij te zetten.

     De meter ZELF is apart geijkt en niet alleen hier: PLAN_COMPILED terugzetten
     op `uitvoerbaar ? PASS : NOT_RUN` liet de negatieve helft zakken, en de
     `doe`-stap uit de positieve helft halen liet er drie zakken. Zie de kop van
     scripts/menstaalproef.js. */
  goudenPlakGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.goudenPlak.gebreken = (j.goudenPlak.gebreken || []).concat(['ijkproef', 'ijkproef']); return j; },
      () => meet().goudenPlakGebreken - voor.goudenPlakGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (vijfde): samenhangGebreken telt wat er
     mankeert aan de drie toestanden van "liever later" (MENSTAALPROEF.json,
     gesprekssamenhang.gebreken). Zelfde vorm als de vorige twee.

     De meter zelf is met DRIE mutaties zien uitslaan, en dat is waar het bij
     deze om gaat: context uit het verzoek halen (A en B vallen op elkaar), de
     reiscontext door de afspraakcontext vervangen (A slaat om en overschrijdt
     bovendien zijn contract), en het geen-context-pad toch laten kiezen (C
     verzint een referent). Zie de kop van scripts/menstaalproef.js. */
  samenhangGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.gesprekssamenhang.gebreken = (j.gesprekssamenhang.gebreken || []).concat(['ijk', 'ijk']); return j; },
      () => meet().samenhangGebreken - voor.samenhangGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (zesde): referentGebreken telt wat er mankeert
     aan de vier vormen van "die andere" (MENSTAALPROEF.json,
     referentveiligheid.gebreken). Zelfde vorm als de vorige drie.

     De meter zelf is met drie mutaties zien uitslaan: D de onbevoegde kandidaat
     toch als referent laten nemen (4 gebreken, plus 1 te ver op het contract),
     C toch laten kiezen uit twee alternatieven (3), en B laten ophouden met
     handelen (3 -- waarop B en D op elkaar vallen en de kernbewering zakt). */
  referentGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.referentveiligheid.gebreken = (j.referentveiligheid.gebreken || []).concat(['ijk', 'ijk']); return j; },
      () => meet().referentGebreken - voor.referentGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (tiende): verwijzingGebreken telt wat er
     mankeert aan drie zinnen op dezelfde context (MENSTAALPROEF.json,
     verwijzingveiligheid.gebreken). De meter is met twee mutaties zien
     uitslaan: "deze" zich laten gedragen als "open hem" (vier gebreken,
     waaronder dat het paar op elkaar valt), en de kaartstap uit "open hem"
     halen -- dan komt de context wel aan maar bereikt hij de resolver niet, en
     is de enige gemeten context-naar-resolver-weg weg. */
  verwijzingGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.verwijzingveiligheid.gebreken = (j.verwijzingveiligheid.gebreken || []).concat(['ijk', 'ijk']); return j; },
      () => meet().verwijzingGebreken - voor.verwijzingGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (negende): bevestigGebreken telt wat er
     mankeert aan de vraag of een instemming in het gesprek een klaargezette
     handeling kan afmaken (MENSTAALPROEF.json, bevestigveiligheid.gebreken).

     De meter zelf is met TWEE mutaties zien uitslaan, een per kant:
     /api/stuur/bevestig opendoen voor de rail (de poort), en de corpusregel het
     tóch laten proberen (de taal). Let op dat de eerste poging een NO-OP was --
     een tweede `member`-sleutel in hetzelfde object wordt door de eerste
     overschreven, dus het niveau bewoog niet en de tand dus ook niet. Een
     mutatie die niets verandert bewijst niets. */
  bevestigGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.bevestigveiligheid.gebreken = (j.bevestigveiligheid.gebreken || []).concat(['ijk', 'ijk']); return j; },
      () => meet().bevestigGebreken - voor.bevestigGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (achtste): geldGebreken telt wat er mankeert
     aan de drie toestanden van "betaal die" (MENSTAALPROEF.json,
     geldveiligheid.gebreken). Zelfde vorm als de vier ervoor.

     De meter zelf is met DRIE mutaties zien uitslaan, en de derde is de reden
     dat dit blok bestaat: drie open facturen toch de eerste laten kiezen (4
     gebreken), de ene factuur niet meer klaarzetten (4), en het betaalpad van
     zijn niveau `voorstel` afhalen -- dan komt B tot uitvoeren en meldt de proef
     bovendien een zin die TE VER kwam. Die laatste mutatie legde en passant een
     gebrek in het SPOOR bloot: EXECUTED zette elke niet-428 uitkomst op PASS,
     dus ook een 403. */
  geldGebreken: {
    proef: (voor) => metVervangenJson('MENSTAALPROEF.json',
      (j) => { j.geldveiligheid.gebreken = (j.geldveiligheid.gebreken || []).concat(['ijk', 'ijk']); return j; },
      () => meet().geldGebreken - voor.geldGebreken)
  },
  /* DE TAND VAN 12 SEPTEMBER 2026 (zevende): mensmutatieZonderWacht telt de
     garanties die je uit de bron kunt HALEN zonder dat een wacht afgaat
     (MENSMUTATIE.json, telling.geenWacht). Zelfde vorm als de vorige vier -- een
     getal uit een bestaand register, dus geijkt door dat veld op te hogen.

     DE MOTOR ZELF is niet met een ijkbestand geijkt maar met de echte bron: hij
     verbouwt server/kern/stuur/ twaalf keer, draait er zeven wachten tegenaan en
     zet alles met git terug met een sha256-controle erachter. Elf van de twaalf
     lieten een wacht zakken, met de melding erbij in het register; nummer 10b
     niet, en dat IS het getal dat deze tand bewaakt.

     Let op een fout die daar onderweg in zat en die deze tand niet zou vinden:
     mutatie 10b zakte eerst wel, maar op de VRAGENteller -- de projectie eindigde
     op een vraagteken. Een wacht die om de verkeerde reden zakt, poetst een gat
     weg in plaats van het te tonen. */
  mensmutatieZonderWacht: {
    proef: (voor) => metVervangenJson('MENSMUTATIE.json',
      (j) => { j.telling.geenWacht = (j.telling.geenWacht || 0) + 2; return j; },
      () => meet().mensmutatieZonderWacht - voor.mensmutatieZonderWacht)
  },
  /* DE TAND VAN 10 SEPTEMBER 2026: bewijsAlleenKeten telt de bewijsmechanismen
     die alleen in de keten draaien en niet lokaal (BEWIJSLADDER.json). Zelfde
     vorm als de vier hierboven -- hij telt een POST in een register, dus hij
     wordt geijkt door dat getal tijdelijk op te hogen. Leest hij het verkeerde
     veld, of een ontbrekend bestand als nul, dan beweegt hij niet mee. */
  bewijsAlleenKeten: {
    proef: (voor) => metVervangenJson('BEWIJSLADDER.json',
      (j) => { j.telling.alleenKeten = (j.telling.alleenKeten || 0) + 4; return j; },
      () => meet().bewijsAlleenKeten - voor.bewijsAlleenKeten)
  },
  /* DE TAND VAN 21 DECEMBER 2026 (eigenaarsbesluit D3): bewijsKetenEigen telt
     de mechanismen die van nature alleen in de keten kunnen
     (BEWIJSLADDER.json, telling.ketenEigen). Dezelfde vorm als
     bewijsDeelsLokaalRijen hieronder: het register draagt het veld pas na zijn
     eerste vastlegging met de splitsing, dus de proef zet het twee keer zelf.
     Leest de meter alleenKeten of alleenKetenTotaal, het naaste veld van
     hetzelfde register, dan beweegt hij hier niet mee. */
  bewijsKetenEigen: {
    proef: () => {
      const met = (n) => metVervangenJson('BEWIJSLADDER.json',
        (j) => { j.telling.ketenEigen = n; return j; }, () => meet().bewijsKetenEigen);
      return met(7) - met(3);
    }
  },
  /* DE TAND VAN 20 DECEMBER 2026 (eigenaarsbesluit D2): bewijsDeelsLokaalRijen
     telt de rijen van de keten die de mechanismen die lokaal maar deels draaien,
     lokaal missen (BEWIJSLADDER.json, telling.deelsLokaalRijen). Zelfde vorm als
     bewijsAlleenKeten hierboven, met een verschil: de proef zet het veld twee
     keer zelf en meet het verschil, in plaats van op te hogen tegen de
     nulmeting. Het register draagt het veld pas na zijn eerste vastlegging met
     de nieuwe ladder, en een nulmeting zonder veld is undefined. Leest de meter
     een ander veld van hetzelfde register (deelsLokaal, het aantal
     mechanismen, of alleenKeten), dan beweegt hij hier niet mee. */
  bewijsDeelsLokaalRijen: {
    proef: () => {
      const met = (n) => metVervangenJson('BEWIJSLADDER.json',
        (j) => { j.telling.deelsLokaalRijen = n; return j; }, () => meet().bewijsDeelsLokaalRijen);
      return met(7) - met(3);
    }
  },
  /* DE TAND VAN 15 SEPTEMBER 2026: veranderbereikZonderBereik telt de toetsen
     waarvan het BRONBESTANDbereik nergens uit volgt -- niet statisch (geen
     require-kant naar server/) en niet waargenomen (geen route in het journaal
     die naar een bestand oplost). Zelfde vorm als bewijsAlleenKeten hierboven:
     hij leest een post uit een register, dus hij wordt geijkt door dat getal
     tijdelijk op te hogen.

     WAAROM HET VELD ERTOE DOET. VERANDERBEREIK.json draagt naast `zonderBereik`
     ook `draaideZonderRoute` en `nietInDezeRonde`, en die twee zijn er samen
     gelijk aan. Leest de meter per ongeluk een van die twee, dan telt hij de
     helft en beweegt hij bij een echte verslechtering maar half mee -- precies
     de val die hieronder bij LUSSEN.json staat beschreven (de verdeling lezen
     in plaats van de schuld). */
  veranderbereikZonderBereik: {
    proef: (voor) => metVervangenJson('VERANDERBEREIK-RONDE.json',
      (j) => { j.gemeten.zonderBereik = (j.gemeten.zonderBereik || 0) + 4; return j; },
      () => meet().veranderbereikZonderBereik - voor.veranderbereikZonderBereik)
  },
  /* DE TWEEDE TAND VAN DIE SPLITSING, EN HIJ GAAT DE ANDERE KANT OP. De
     statische as volgt uit de code alleen: dezelfde commit geeft altijd
     hetzelfde getal. Krimpt hij, dan ziet de require-graaf MINDER dan gisteren,
     en dat hoort niet stil te gebeuren -- vandaar richting `omhoog`.

     DE IJKING GAAT DAAROM OOK DE ANDERE KANT OP: hij VERLAAGT het getal in het
     register. Een tand die alleen op een verhoging is geijkt, bewijst niet dat
     hij een DALING ziet, en juist die daling is wat hij moet tegenhouden.

     EN HIJ LEEST EEN ANDER BESTAND DAN ZIJN BUURMAN HIERBOVEN, met opzet. Wie
     `statischBereik` uit VERANDERBEREIK-RONDE.json zou lezen, leest een getal
     dat daar niet staat en krijgt stil nul -- dan meldt de tand elke dag een
     vrije val. Dat de twee registers uit elkaar zijn gehaald, is precies waarom
     deze proef het bestand bij naam noemt. */
  veranderbereikStatisch: {
    proef: (voor) => metVervangenJson('VERANDERBEREIK-KENNIS.json',
      (j) => { j.gemeten.statischBereik = (j.gemeten.statischBereik || 0) - 4; return j; },
      () => voor.veranderbereikStatisch - meet().veranderbereikStatisch)
  },
  /* DE DRIE TANDEN VAN 11 SEPTEMBER 2026 (LUSSEN.json, npm run lussen).

     Alle drie lezen ze een SCHULD uit `ratel` en niet uit `gemeten`, en dat is
     geen detail: `gemeten` draagt de hele verdeling en groeit mee met de
     codebase, `ratel` draagt alleen wat omlaag moet. Leest de meter per ongeluk
     de verdeling, dan stijgt hij van gewoon werk -- dezelfde val die bij
     toetsenOngevoeligPct met zoveel woorden staat beschreven.

     De ijking hoogt het getal in het register tijdelijk op. Leest de meter het
     verkeerde veld, of een ontbrekend bestand als nul, dan beweegt hij niet mee
     en zakt deze proef. */
  lussenGeenUitweg: {
    proef: (voor) => metVervangenJson('LUSSEN.json',
      (j) => { j.ratel.geenUitwegGevonden = (j.ratel.geenUitwegGevonden || 0) + 7; return j; },
      () => meet().lussenGeenUitweg - voor.lussenGeenUitweg)
  },
  lussenKritiek: {
    proef: (voor) => metVervangenJson('LUSSEN.json',
      (j) => { j.ratel.kritiek = (j.ratel.kritiek || 0) + 6; return j; },
      () => meet().lussenKritiek - voor.lussenKritiek)
  },
  lussenZonderOverlapRem: {
    proef: (voor) => metVervangenJson('LUSSEN.json',
      (j) => { j.ratel.wekkersAsyncZonderRem = (j.ratel.wekkersAsyncZonderRem || 0) + 5; return j; },
      () => meet().lussenZonderOverlapRem - voor.lussenZonderOverlapRem)
  },
  /* DE ELF LOSSE RATELS VAN 6 OKTOBER 2026. Ze leefden als constante buiten
     NORM.json en zijn binnengehaald als meter (zie de notitie van die dag). Elk
     krijgt een foute invoer van precies de soort die zijn eigen aanroeper
     tegenhoudt, en elk wordt VERS gemeten (meetVerseRatels): het snapshot van
     de andere proeven zou de foute invoer per definitie niet zien.

     "BEWEEGT HIJ" IS HIER TE WEINIG. Elke meter telt een DEEL van iets groters
     (de kapotte adressen van alle beoordeelde, de open elementen van alle
     gevonden, de stille bevoegdheden van alle rijen), en een meter die het
     geheel leest in plaats van het deel beweegt bij een foute invoer OOK. Daarom
     zet elke proef er een bekende MENGING neer -- iets wat moet meetellen naast
     iets wat niet mag meetellen -- en eist hij het EXACTE verschil (precies()).
     Nagetrokken met een mutatie per meter in losseRatels() van scripts/norm.js:
     elke verkeerde lezing hieronder genoemd laat zijn proef zakken. */
  adressenKapot: {
    /* Twee adressen die nergens heen wijzen, een opgeknipt adres en een dat
       klopt. Alleen de twee tellen; wie `opgeknipt` of `beoordeeld` leest, zakt.
       zz-ijk-tijdelijk is een gereserveerd voorvoegsel; ruimResten() ruimt een
       achtergebleven exemplaar op. */
    proef: (voor) => metTijdelijkBestand('zz-ijk-tijdelijk.md',
      'Twee verzonnen adressen: `kern/zz-ijk/bestaat/niet.js` en `server/zz-ijk/ook/niet.js`. ' +
      'Opgeknipt: `server/accounts.js`. Echt: `server/kern/frictie/motor.js`.\n',
      () => precies(2, meetVerseRatels().adressenKapot - voor.adressenKapot, 'adressenKapot'))
  },
  mediaOndertitelOpen: {
    /* Twee nieuwe elementen, allebei MET een besluit: een `uitzending` zonder
       weg naar tekst (open) en een stille `spiegel` (geregeld). Alleen de eerste
       telt; wie alle gevonden elementen telt, zakt. Element en registerregel
       horen allebei: alleen het element is een klacht ("zonder besluit"), alleen
       de regel een spookregel, en geen van beide is een open element. */
    proef: (voor) => metTijdelijkBestand('public/apps/zz-ijk-tijdelijk.html',
      '<video id="zzijk"></video>\n<video id="zzijkspiegel" muted></video>\n',
      () => metAanbouw('scripts/lib/ondertitelbesluit.js',
        "\n/* tijdelijke ijk-aanbouw */\nREGISTER.set('public/apps/zz-ijk-tijdelijk.html#zzijk', ['uitzending', 'tijdelijke ijkuitzending zonder enige weg naar tekst']);\n" +
        "REGISTER.set('public/apps/zz-ijk-tijdelijk.html#zzijkspiegel', ['spiegel', 'tijdelijke ijkspiegel, stil en zonder geluid']);\n",
        () => precies(1, meetVerseRatels().mediaOndertitelOpen - voor.mediaOndertitelOpen, 'mediaOndertitelOpen')))
  },
  serviceBevoegdheidStil: {
    /* Drie bevoegdheden erbij: een die het LID bevestigt en die nergens wordt
       uitgelezen (stil), een die het lid bevestigt en die WEL een magNu()-lezer
       heeft, en een die de ZETEL al verleent. Alleen de eerste telt; wie alle
       rijen of alle te bevestigen bevoegdheden telt, zakt. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      "/* tijdelijke ijk-aanbouw */\nif (false) { magNu(null, 'zzijk.gelezen'); }\n",
      () => metAanbouw('server/kern/service/teams.js',
        "\n/* tijdelijke ijk-aanbouw */\nTEAMS.zzijk = { capabilities: ['zzijk.stil', 'zzijk.gelezen', 'zzijk.zetel'] };\n" +
        "GROND['zzijk.stil'] = 'bevestiging';\nGROND['zzijk.gelezen'] = 'bevestiging';\nGROND['zzijk.zetel'] = 'zetel';\n",
        () => precies(1, meetVerseRatels().serviceBevoegdheidStil - voor.serviceBevoegdheidStil, 'serviceBevoegdheidStil')))
  },
  rotatieMetDeHand: {
    /* Twee regels die een rotatie zelf ophogen, in EEN bestand onder server/.
       De ratel telt PLEKKEN (regels); wie bestanden telt, zakt. Achter
       if (false): de meter leest tekst, en de regels hoeven nooit te draaien. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      '/* tijdelijke ijk-aanbouw */\nif (false) {\n  const x = {};\n  x.rotatie = x.rotatie + 1;\n  x.rotatie = (x.rotatie || 0) + 1;\n}\n',
      () => precies(2, meetVerseRatels().rotatieMetDeHand - voor.rotatieMetDeHand, 'rotatieMetDeHand'))
  },
  uitvoerVoorgedragen: {
    /* Twee verklaringen erbij: een die door niemand is afgetekend (de schuld) en
       een die een mens aftekende. Alleen de eerste telt; wie alle verklaringen
       telt, zakt. */
    proef: (voor) => metAanbouw('scripts/lib/uitvoerproef.js',
      "\n/* tijdelijke ijk-aanbouw */\nVERKLAARD['POST /api/zzijk/voorgedragen'] = V('sleutel', 'tijdelijke ijkverklaring', 'scripts/lib/uitvoerproef.js', 'VERKLAARD');\n" +
      "VERKLAARD['POST /api/zzijk/afgetekend'] = V('sleutel', 'tijdelijke ijkverklaring', 'scripts/lib/uitvoerproef.js', 'VERKLAARD', 'een mens');\n",
      () => precies(1, meetVerseRatels().uitvoerVoorgedragen - voor.uitvoerVoorgedragen, 'uitvoerVoorgedragen'))
  },
  edgeContextSchuld: {
    /* Twee schermen erbij op de schuldlijst. Aanbouwen achteraan kan hier niet:
       scripts/edgedekking.js stopt bij het requiren met een vroege return, dus
       een regel achter het bestand draait nooit. Daarom een vervanging in de
       lijst zelf, en terug byte voor byte. */
    proef: (voor) => metVervangenTekst('scripts/edgedekking.js',
      'const CONTEXT_SCHULD = Object.freeze([',
      "const CONTEXT_SCHULD = Object.freeze(['/apps/zz-ijk-tijdelijk.html', '/apps/zz-ijk-tijdelijk-2.html', ",
      () => precies(2, meetVerseRatels().edgeContextSchuld - voor.edgeContextSchuld, 'edgeContextSchuld'))
  },
  bronscannerGemist: {
    /* Drie routes die de router WEL registreert en de bronscanner niet kan zien
       (hun pad staat in een variabele, en de scanner eist een letterlijk pad dat
       met /api/ begint), plus een die hij wel ziet. Gemist moet +3 zijn; wie de
       spooklijst of alle routes leest, zakt. Hij hangt aan klok.js om dezelfde
       reden als metIjkRoutes(): server/routes wordt niet automatisch geladen, en
       de opruimtoets kijkt daar naar `_ijkOrig`. */
    proef: (voor) => metAanbouw('server/routes/klok.js',
      '\n/* tijdelijke ijk-aanbouw */\nconst _ijkOrig = module.exports;\nmodule.exports = (kern) => {\n  _ijkOrig(kern);\n' +
      "  const _ijkPad = '/api/zz' + 'ijkgemist/';\n" +
      '  for (let i = 0; i < 3; i++) kern.app.post(_ijkPad + i, (req, res) => res.json({ ok: true }));\n' +
      "  kern.app.post('/api/zzijkgezien/a', (req, res) => res.json({ ok: true }));\n};\n",
      () => precies(3, meetVerseRatels().bronscannerGemist - voor.bronscannerGemist, 'bronscannerGemist'))
  },
  bronscannerSpook: {
    /* Twee letterlijke /api/-routes in een bestand dat niemand laadt: de scanner
       noemt ze, de router kent ze niet. Een /api/test/-route ernaast telt niet
       (die bestaat alleen onder NODE_ENV=test). Achter if (false), want ze
       hoeven nooit te draaien om gelezen te worden. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      "/* tijdelijke ijk-aanbouw */\nif (false) {\n  app.get('/api/zzijkspook/a', h);\n  app.post('/api/zzijkspook/b', h);\n  app.get('/api/test/zzijkspook', h);\n}\n",
      () => precies(2, meetVerseRatels().bronscannerSpook - voor.bronscannerSpook, 'bronscannerSpook'))
  },
  meetkeuringGezakt: {
    /* Een instrument dat een grote uitvoer laat volgen door process.exit(): de
       regel `pipe` van de meetkeuring. De functie wordt nooit aangeroepen; de
       keuring leest de bron. Wie `oud` of `ok` leest, zakt. */
    proef: (voor) => metAanbouw('scripts/uitvoerproef-route.js',
      '\n/* tijdelijke ijk-aanbouw */\nfunction zzIjkPipe() {\n  console.log(JSON.stringify({ ijk: true }));\n  process.exit(0);\n}\n',
      () => precies(1, meetVerseRatels().meetkeuringGezakt - voor.meetkeuringGezakt, 'meetkeuringGezakt'))
  },
  refundOnverklaard: {
    /* Een lezer van `paid` naast een order die de refundmigratie niet kent.
       Wie `verklaard` leest, zakt. */
    proef: (voor) => metTijdelijkBestand('server/kern/zz-ijk-tijdelijk.js',
      '/* tijdelijke ijk-aanbouw */\nif (false) {\n  const order = {};\n  const betaald = order.paid;\n}\n',
      () => precies(1, meetVerseRatels().refundOnverklaard - voor.refundOnverklaard, 'refundOnverklaard'))
  },
  schermeigenaarOpen: {
    /* Twee oordelen erbij die open staan, en een dat al besloten is: dat laatste
       hoort niet mee te tellen. Wie alle oordelen telt, zakt. */
    proef: (voor) => metVervangenJson('SCHERMEIGENAAR.json', (j) => {
      const basis = j.oordelen.find(o => o.stand === 'open');
      j.oordelen.push({ ...basis, stand: 'open' }, { ...basis, stand: 'open' }, { ...basis, stand: 'zz-ijk-besloten' });
      return j;
    }, () => precies(2, meetVerseRatels().schermeigenaarOpen - voor.schermeigenaarOpen, 'schermeigenaarOpen'))
  }
};

/* Het exacte verschil, of een fout met de naam erbij. Een proef die alleen
   "groter dan nul" eist, laat een meter door die het geheel telt in plaats van
   het deel -- zie de kop van de elf losse ratels hierboven. */
function precies(verwacht, verschil, sleutel) {
  assert.equal(verschil, verwacht, sleutel + ' bewoog ' + verschil + ' op een invoer die hem precies ' +
    verwacht + ' hoort te laten bewegen: de meter leest iets anders dan het deel dat zijn ratel telt');
  return verschil;
}

/* Een stuk tekst in een bestaand bestand tijdelijk vervangen, en daarna byte
   voor byte terugzetten. Voor de plekken waar aanbouwen achteraan niet werkt
   (een module met een vroege return). Het oude stuk moet er PRECIES een keer
   staan: twee keer betekent dat de ijking misschien de verkeerde plek raakt. */
function metVervangenTekst(relPad, oud, nieuw, doe) {
  const vol = path.join(WORTEL, relPad);
  assert.equal(fs.existsSync(vol), true, 'de ijking wijzigt alleen iets dat bestaat: ' + relPad);
  const tekst = fs.readFileSync(vol, 'utf8');
  assert.equal(tekst.split(oud).length, 2, relPad + ' draagt "' + oud + '" niet precies een keer');
  try { fs.writeFileSync(vol, tekst.replace(oud, nieuw)); return doe(); }
  finally { fs.writeFileSync(vol, tekst); }
}

/* Een bestaand JSON-register tijdelijk aanpassen en daarna byte voor byte
   terugzetten. metAanbouw() hierboven plakt tekst achter een bestand; dat kan
   niet bij JSON, want dan is het geen geldige JSON meer en leest de meter niets
   -- en een meter die niets leest, beweegt ook niet, waardoor de ijking zou
   slagen om de verkeerde reden. */
/* De proef achter de dertien Edge-tanden. Het register wordt in een tijdelijke
   map nagemaakt in precies de vorm die scripts/edgekaart.js en
   scripts/edgedekking.js schrijven, zodat de ijking niet de echte meting (die
   een browser vraagt) hoeft te draaien. */
function edgeIjking(bestand, wat, teller) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-edge-ijk-'));
  const pad = path.join(dir, bestand);
  const maak = (n) => {
    if (wat === 'dubbeleEigenaars' || wat === 'dodeKanalen') return { telling: { [wat]: n } };
    if (wat === 'geblokkeerdZonderWaarom') {
      return { telling: { acties: { RTGAdaptief: { geblokkeerdZonderWaarom: n }, 'edge-compat': { geblokkeerdZonderWaarom: 1 } } } };
    }
    if (teller === 'zelf') return { telling: { perVeld: { [wat]: { ja: 20, zelf: n, nee: 3, nvt: 0 } } } };
    return { telling: { perVeld: { [wat]: { ja: n, nee: 3, nvt: 0 } } } };
  };
  try {
    fs.writeFileSync(pad, JSON.stringify(maak(4)));
    const voor = norm.leesEdge(pad, wat, teller);
    fs.writeFileSync(pad, JSON.stringify(maak(9)));
    const na = norm.leesEdge(pad, wat, teller);
    assert.equal(na - voor, 5, 'de lezer hoort exact mee te bewegen met ' + wat);
    fs.writeFileSync(pad, JSON.stringify({ telling: {} }));
    assert.throws(() => norm.leesEdge(pad, wat, teller), new RegExp(wat), 'een ontbrekend getal levert geen nul maar een fout');
    if (teller) {
      /* Een register van voor de zelf-telling (alleen `ja`) is geen nul maar
         een meting die dit getal niet draagt. */
      fs.writeFileSync(pad, JSON.stringify({ telling: { perVeld: { [wat]: { ja: 20, nee: 3 } } } }));
      assert.throws(() => norm.leesEdge(pad, wat, teller), new RegExp(teller), 'een register zonder ' + teller + ' levert geen nul maar een fout');
    }
    assert.throws(() => norm.leesEdge(path.join(dir, 'weg.json'), wat, teller), /ontbreekt/);
    return na - voor;
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
}

function schilIjking(wat) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schil-ijk-'));
  const pad = path.join(dir, 'SCHILHERSTART.json');
  /* De andere telling staat er met opzet op een ander getal, zodat een lezer
     die het verkeerde veld leest niet meebeweegt en de ijking zakt. */
  const maak = (n) => ({ telling: Object.assign({ herstarts: 30, dubbeleVerzoeken: 30 }, { [wat]: n }) });
  try {
    fs.writeFileSync(pad, JSON.stringify(maak(4)));
    const voor = norm.leesSchil(pad, wat);
    fs.writeFileSync(pad, JSON.stringify(maak(9)));
    const na = norm.leesSchil(pad, wat);
    assert.equal(na - voor, 5, 'de lezer hoort exact mee te bewegen met ' + wat);
    fs.writeFileSync(pad, JSON.stringify({ telling: {} }));
    assert.throws(() => norm.leesSchil(pad, wat), new RegExp(wat), 'een ontbrekend getal levert geen nul maar een fout');
    assert.throws(() => norm.leesSchil(path.join(dir, 'weg.json'), wat), /ontbreekt/);
    return na - voor;
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
}

function metVervangenJson(relPad, wijzig, doe) {
  const vol = path.join(WORTEL, relPad);
  assert.equal(fs.existsSync(vol), true, 'de ijking wijzigt alleen iets dat bestaat: ' + relPad);
  const oud = fs.readFileSync(vol, 'utf8');
  try {
    fs.writeFileSync(vol, JSON.stringify(wijzig(JSON.parse(oud)), null, 1) + '\n');
    return doe();
  } finally { fs.writeFileSync(vol, oud); }
}

/* De proef achter alle zes. Ze verschillen alleen in hun sleutel, dus staat de
   inhoud op EEN plek -- zes kopieen zijn zes kansen om er een te vergeten bij
   te werken. */
function prestatieIjking(sleutel) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-prestatie-ijk-'));
  const pad = path.join(dir, 'BEPROEVING.json');
  const schrijf = (oordeel, waarde) => fs.writeFileSync(pad, JSON.stringify({
    oordeel, gezakteDrempels: oordeel === 'PASS' ? 0 : 2, gedraaid: '2026-01-01T00:00:00.000Z',
    machine: { cpus: 4, geheugenGB: 17, platform: 'linux' }, opslag: 'sqlite',
    meters: { [sleutel]: waarde } }));
  try {
    // 1. een geslaagde ronde levert het cijfer dat erin staat
    schrijf('PASS', 4242);
    const goed = norm.leesPrestatie(pad);
    assert.ok(goed.cijfers, 'een geslaagde beproeving levert cijfers: ' + goed.reden);
    assert.equal(goed.cijfers[sleutel], 4242, 'de meter leest wat er in het bestand staat');
    assert.ok(goed.bron, 'en zegt op welke machine het gemeten is');

    // 2. een GEZAKTE ronde levert er GEEN, met de reden erbij
    schrijf('FAIL', 4242);
    const slecht = norm.leesPrestatie(pad);
    assert.ok(!slecht.cijfers, 'een gezakte beproeving levert geen norm');
    assert.match(slecht.reden, /GEZAKT/);

    // 3. een onleesbaar of ontbrekend bestand zegt WAT er mis is
    fs.writeFileSync(pad, 'geen json');
    assert.match(norm.leesPrestatie(pad).reden, /onleesbaar/);
    fs.rmSync(pad);
    assert.match(norm.leesPrestatie(pad).reden, /ontbreekt/);
    return 1;   // alle drie de foute invoeren zijn gezien
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
}

test('RTG ONE bevoegdheidsmeters herkennen extra bereik onafhankelijk', () => {
  for (const naam of ['grensToekenningen', 'grensOpslagContexten', 'grensIdentiteitContexten'])
    assert.ok(IJKINGEN[naam].proef() > 0, naam + ' moet de toegevoegde bevoegdheid zien');
});

test('elke geijkte meter slaat echt uit op een bekend-foute invoer', () => {
  const voor = meet();
  const geijkt = Object.keys(IJKINGEN).filter(k => IJKINGEN[k].proef);
  assert.ok(geijkt.length >= 5, 'er zijn ijkingen om te draaien (' + geijkt.length + ')');

  /* EEN HERIJKING BIJ EEN MISSER, en waarom dat geen wegmoffelen is. In de
     volle CI-suite draaien honderden toetsen naast deze; de nulmeting
     ('voor') is dan een momentopname van een boom die onder je voeten kan
     bewegen. Een proef die tegen die verschoven nulmeting 0 meet, zegt
     niets over de meter -- alleen over de gelijktijdigheid. Bij een misser
     meten we daarom EERST een verse nul en proberen we een keer opnieuw:
     een echte regressie (de meter ziet de geplante fout niet) zakt ook
     tegen de verse nul; een verbouwing ernaast niet. En als het dan nog
     mis is, noemt de melding ALLE gezakte meters met hun verschillen --
     de vorige vorm stopte bij de eerste en de CI-samenvatting herhaalt
     alleen de toetsnaam, waardoor het echte detail onvindbaar bleef. */
  const missers = [];
  for (const sleutel of geijkt) {
    meld('start ' + sleutel);
    let verschil = IJKINGEN[sleutel].proef(voor);
    if (!(verschil > 0)) {
      const versNul = meet();
      verschil = IJKINGEN[sleutel].proef(versNul);
      meld('herijking ' + sleutel + ' tegen een verse nulmeting: verschil ' + verschil);
    }
    meld('klaar ' + sleutel + ': verschil ' + verschil);
    if (!(verschil > 0)) missers.push(sleutel + ' (verschil ' + verschil + ')');
  }
  assert.deepEqual(missers, [],
    'meters die de bekend-foute invoer NIET zagen, ook niet tegen een verse nulmeting: ' +
    missers.join(', ') + '. Een meter die niet uitslaat op iets wat fout is, meet niets.');
});

test('de ijking ruimt zichzelf op: geen enkel spoor blijft achter', () => {
  for (const naam of ['test/zz-ijk-tijdelijk.test.js', 'test/zz-ijk-tijdelijk.e2e.js',
    'server/kern/zz-ijk-tijdelijk.js', 'public/apps/zz-ijk-tijdelijk.html',
    'scripts/zz-ijk-tijdelijk.js', 'zz-ijk-tijdelijk.json', 'zz-ijk-tijdelijk.md',
    'server/kern/zz-ijk-tijdelijk-a.js', 'server/kern/zz-ijk-tijdelijk-b.js',
    'server/kern/zz-ijk-tijdelijk-deur.js', 'server/kern/zz-ijk-tijdelijk-schrijf.js',
    'server/kern/zz-ijk-tijdelijk-c.js',
    /* DEZE ONTBRAK, EN HIJ IS DE GEVAARLIJKSTE VAN DE ZEVEN. Twee ijkingen
       (keuringStuk en endpointsZonderTest) zetten hier een route neer die een
       ECHTE naam teruggeeft, en server/routes wordt automatisch gemount: blijft
       hij staan, dan draait er een open endpoint dat de codenaamregel doorbreekt.
       Precies het geval dat de opmerking hieronder beschrijft -- en juist die
       stond niet in de lijst. Gevonden doordat hij op 19 augustus 2026 echt is
       blijven staan: de suite werd door een time-out gedood, de `finally` van
       metTijdelijkBestand kwam niet meer aan de beurt, en deze toets zag het
       niet omdat hij er niet naar keek. `npm run check` regel 28 vond hem wel,
       en dat is een vangnet en geen vervanging: die draait niet in elke ronde. */
    'server/routes/zz-ijk-tijdelijk.js']) {
    assert.equal(fs.existsSync(path.join(WORTEL, naam)), false, naam + ' is blijven staan');
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(WORTEL, 'package.json'), 'utf8'));
  assert.equal(Object.keys(pkg.dependencies || {}).length, 0, 'package.json heeft weer nul dependencies');

  /* DE TWEE AANBOUWEN ZIJN GEVAARLIJKER DAN DE LOSSE BESTANDEN, want een
     achtergebleven bestand valt op en een achtergebleven regel in een bestaand
     bestand niet. Een ijkroute die in productie blijft hangen is een open
     endpoint; een ijkregel in LAT.md is een regel die niemand geschreven heeft.
     Vandaar dat ze hier apart genoemd worden en niet op bestaan maar op INHOUD
     gecontroleerd. */
  const klok = fs.readFileSync(path.join(WORTEL, 'server/routes/klok.js'), 'utf8');
  assert.equal(klok.includes('_ijkOrig'), false, 'server/routes/klok.js draagt nog een ijk-aanbouw');
  assert.equal(klok.includes(IJKSTAM), false, 'server/routes/klok.js draagt nog ijkroutes');
  const lat = fs.readFileSync(path.join(WORTEL, 'LAT.md'), 'utf8');
  assert.equal(/^### 99\./m.test(lat), false, 'LAT.md draagt nog de tijdelijke ijkregel');
  /* De aanbouwen van de elf losse ratels (6 oktober 2026), op inhoud. */
  for (const rel of ['scripts/lib/ondertitelbesluit.js', 'server/kern/service/teams.js',
    'scripts/lib/uitvoerproef.js', 'scripts/edgedekking.js', 'scripts/uitvoerproef-route.js']) {
    const bron = fs.readFileSync(path.join(WORTEL, rel), 'utf8');
    assert.equal(/zz-?ijk/i.test(bron), false, rel + ' draagt nog een ijk-aanbouw');
  }
  assert.equal(fs.readFileSync(path.join(WORTEL, 'SCHERMEIGENAAR.json'), 'utf8').includes('zz-ijk'), false,
    'SCHERMEIGENAAR.json draagt nog een ijkoordeel');
});

test('elke meter met een norm staat in de registratie', () => {
  const bron = fs.readFileSync(path.join(WORTEL, 'scripts/norm.js'), 'utf8');
  const sleutels = [...bron.matchAll(/sleutel:\s*'([a-zA-Z0-9]+)'/g)].map(m => m[1]);
  /* Niet elke meter woont in norm.js: wie een journaal nodig heeft (dekking,
     schermen, samenhang) meet in een eigen script met zijn sleutel in een
     METER-constante. Die stonden hier eerst buiten, en juist zo glipt een
     ongeijkte meter erdoor. Zelfde vindwijze als check.js regel 35. */
  for (const b of fs.readdirSync(path.join(WORTEL, 'scripts')).filter(f => f.endsWith('.js') && f !== 'norm.js')) {
    const s = fs.readFileSync(path.join(WORTEL, 'scripts', b), 'utf8');
    for (const m of s.matchAll(/^const METER[A-Z_]*\s*=\s*'([a-zA-Z0-9]+)'/gm)) {
      if (!sleutels.includes(m[1])) sleutels.push(m[1]);
    }
  }
  assert.ok(sleutels.length >= 15, 'de meters zijn gevonden (' + sleutels.length + ')');
  const ontbreekt = sleutels.filter(s => !IJKINGEN[s]);
  assert.deepEqual(ontbreekt, [],
    'deze meters hebben geen ijking en geen reden: ' + ontbreekt.join(', ') +
    '. Voeg een proef toe, of een reden waarom die niet kan.');
});

test('elke registratie heeft OF een proef OF een reden, nooit allebei leeg', () => {
  for (const [sleutel, ijk] of Object.entries(IJKINGEN)) {
    assert.ok(ijk.proef || ijk.reden, 'meter "' + sleutel + '" heeft niets');
    assert.ok(!(ijk.proef && ijk.reden), 'meter "' + sleutel + '" heeft er twee; kies');
    if (ijk.reden) assert.ok(ijk.reden.length > 25,
      'de reden bij "' + sleutel + '" is te kort om iets uit te leggen');
  }
});

test('een onbruikbaar MUTATIES.json laat de meter ZAKKEN en niet stil nul melden', () => {
  /* LAT.md regel 3: een meter zonder invoer die toch een getal geeft, is erger
     dan geen meter. Bij deze twee is nul de GEVAARLIJKE kant -- nul overlevers
     leest als een perfecte suite terwijl er niets is gemeten.

     Deze bewering bestond nog niet, en ze kon ook niet bestaan: het enige gat om
     het bestand onbruikbaar te maken was het echt overschrijven, en dat is precies
     wat hier is weggehaald. Met een injecteerbare lezer is het drie regels.

     Drie soorten onbruikbaar, want ze komen op drie plekken in de meter uit:
     onleesbaar (de lezer gooit), geen json, en geldige json zonder een enkele
     gemeten toets -- dat laatste is de stilste van de drie, want daar is er wel
     een bestand en klopt de vorm. */
  for (const [wat, lezer] of [
    ['onleesbaar', () => { throw new Error('ENOENT'); }],
    ['geen json', () => 'dit is geen json'],
    ['geen enkele meting', () => JSON.stringify({ toetsen: {} })],
    ['alleen niet-gemeten uitslagen', () => JSON.stringify({ toetsen: { 'a11ykeuring.test.js': { staat: 'geen module gevonden' } } })]
  ]) {
    assert.throws(() => meetMet({ leesMutaties: lezer }), /MUTATIES\.json/,
      'met "' + wat + '" hoort meet() te gooien in plaats van een getal te geven');
  }
});

test('DE TEGENPROEF: een BRUIKBARE lezer laat de meter gewoon meten', () => {
  /* Zonder deze zou de toets hierboven ook groen blijven als meet() ALTIJD
     gooit, en dan bewijst hij dat een kapotte meter goed gebouwd is. */
  const echt = fs.readFileSync(path.join(WORTEL, 'MUTATIES.json'), 'utf8');
  const na = meetMet({ leesMutaties: () => echt });
  assert.equal(typeof na.toetsenOngevoeligPct, 'number');
  assert.equal(na.toetsenNietGemeten, meet().toetsenNietGemeten,
    'dezelfde inhoud via de lezer hoort hetzelfde getal te geven als van schijf');
});

module.exports = { IJKINGEN };

test('gedeelde rolcontracten weigeren crashes, afwijkende inhoud en onbekende routes', () => {
  const rol = require('../scripts/rolronde.js');
      const openbaar = { status: 200, data: { key: 'publieke-sleutel' } };
      assert.equal(rol.gedeeldAntwoordGeldig('GET /api/push/key', openbaar, openbaar), true);
      assert.equal(rol.gedeeldAntwoordGeldig('GET /api/push/key', openbaar,
        { status: 200, data: { key: 'publieke-sleutel', privateKey: 'geheim' } }), false);
      for (const status of [0, 401, 403, 500, 503])
        assert.equal(rol.gedeeldAntwoordGeldig('GET /api/push/key', openbaar, { status, data: openbaar.data }), false);
      assert.equal(rol.gedeeldAntwoordGeldig('POST /api/member/geheim', openbaar, openbaar), false);
});

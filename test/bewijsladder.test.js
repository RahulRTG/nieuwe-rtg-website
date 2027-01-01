/* ============================================================================
   DE BEWIJSLADDER -- levert dit huis nog elk soort bewijs, en waar?

   Twee beweringen worden hier hard gemaakt, en ze zijn allebei een ANDERE dan
   die van test/ci-lokaal.test.js (dat gaat over pariteit per poort):

     1. de restbak is leeg. Elke poort die de keten draait, hoort op een sport
        van de ladder. Een nieuw soort bewijs dat nergens past, verdwijnt
        anders uit het beeld terwijl het beeld groen blijft -- en dan meet de
        ladder zijn eigen lijst in plaats van de keten.
     2. de stand van een sport komt uit de FEITEN en niet uit een mening:
        mechanisme aanwezig, aan beide kanten, met een gestempeld register.

   Elke bewering is zien zakken met een mutatie -- eerst het verboden geval,
   dan het toegestane.
   ========================================================================== */
// @rtg-registercontrole

const test = require('node:test');
const assert = require('node:assert/strict');

const { meet, standVan, bewijsVan, LADDER } = require('../scripts/bewijsladder');

/* De ronde van de lokale keten in een harde laag, voor een proef-Slotsuite.
   Wat de ladder lokaal telt, leest hij niet uit deze stap maar uit de
   volledige lokale ronde (bewijsladder.js VOLLEDIGE_RONDE, eigenaarsbesluit
   van 21 december 2026); alleen het strengere getal leest de vlaggen van zo'n
   stap. Met --alle zijn de twee getallen in deze proeven gelijk. */
const KETENRONDE = ['keten', [process.execPath, ['scripts/ci-lokaal.js', '--eis-schoon', '--alle']]];

test('de stand van een sport komt uit drie feiten, en niet uit een mening', () => {
  const vol = [{ lokaal: true, keten: ['ci.yml'], register: 'X.json', stempel: true }];
  assert.equal(standVan(vol).stand, 'staat');

  /* Zonder mechanisme: dit soort bewijs bestaat niet. */
  assert.equal(standVan([]).stand, 'jaren');

  /* Wel een mechanisme, maar het draait maar aan een kant -- dat is precies de
     scheiding die lokaal en keten twee kwaliteitswerelden maakt. */
  const alleenKeten = [{ lokaal: false, keten: ['ci.yml'], register: 'X.json', stempel: true }];
  assert.equal(standVan(alleenKeten).stand, 'stap');
  assert.match(standVan(alleenKeten).waarom, /alleen in de keten/);
  const alleenLokaal = [{ lokaal: true, keten: [], register: 'X.json', stempel: true }];
  assert.match(standVan(alleenLokaal).waarom, /alleen lokaal/);

  /* En het geval waar het bij deze laag om draait: het draait overal, maar het
     laat niets achter dat bij een commit hoort. Dat is geen bewijs. */
  const zonderStempel = [{ lokaal: true, keten: ['ci.yml'], register: 'X.json', stempel: false }];
  assert.equal(standVan(zonderStempel).stand, 'stap');
  assert.match(standVan(zonderStempel).waarom, /geen gestempeld register/);

  /* Een register dat hier niet eens staat (stempel === null) telt evenmin --
     ATTRIBUTIE.json is precies dat geval. */
  assert.equal(standVan([{ lokaal: true, keten: ['ci.yml'], register: 'X.json', stempel: null }]).stand, 'stap');
});

/* EEN METING DIE OUDER IS DAN HAAR INVOER, DRAAGT GEEN SPORT. WEKKERS.json is
   gestempeld voor de ACTIVERING.json die scripts/wekkers.js leest, en toen
   wekkers.js hier lokaal werd, ging `eenheid` daarop van stap naar staat. De
   regel hangt aan de stempels in de registers zelf en niet aan de
   git-geschiedenis (versheid() noemt in een ondiepe kloon elk register oud). */
test('een gestempeld register dat ouder is dan zijn invoer, draagt de sport niet', () => {
  const oud = { doel: 'scripts/wekkers.js', lokaal: true, keten: ['ronde.yml'], register: 'WEKKERS.json', stempel: true,
    verouderdTegen: ['ACTIVERING.json'] };
  assert.equal(standVan([oud]).stand, 'stap');
  assert.match(standVan([oud]).waarom, /ouder dan een register dat zijn meter leest: scripts\/wekkers\.js \(ACTIVERING\.json\)/);
  assert.equal(L.graadVan(oud), 'vermoed', 'een meting van een oude invoer is vermoed, niet gemeten');
  const vers = { ...oud, doel: 'scripts/ander.js', register: 'ANDER.json', verouderdTegen: [] };
  assert.equal(standVan([oud, vers]).stand, 'staat', 'een ander mechanisme met een verse meting draagt hem wel');
  assert.equal(standVan([{ ...oud, verouderdTegen: undefined }]).stand, 'staat');
});

/* En tegen de echte registers: `verouderdTegen` is precies wat de stempels
   zeggen, onafhankelijk nagerekend met scripts/lib/stempel.js, en geen sport
   staat op een meting die ouder is dan haar invoer. */
test('verouderdTegen klopt met de stempels in de wortel, en geen sport staat op een oude meting', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { stempelVan } = require('../scripts/lib/stempel');
  const wortel = path.join(__dirname, '..');
  const op = n => { const s = stempelVan(n); const t = s && Date.parse(s.op); return Number.isFinite(t) ? t : null; };
  const registers = fs.readdirSync(wortel).filter(n => /^[A-Z][A-Z0-9_-]*\.json$/.test(n));
  const uit = meet();
  for (const sport of uit.sporten) {
    for (const m of sport.mechanismen) {
      if (!m.register || m.stempel !== true) { assert.equal(m.verouderdTegen, undefined, m.doel); continue; }
      const bron = fs.readFileSync(path.join(wortel, m.doel), 'utf8');
      const eigen = op(m.register);
      const verwacht = eigen === null ? [] : registers.filter(n => n !== m.register &&
        (bron.includes("'" + n + "'") || bron.includes('"' + n + '"') || bron.includes('`' + n + '`')) &&
        op(n) !== null && op(n) > eigen).sort();
      assert.deepEqual(m.verouderdTegen || [], verwacht, m.doel + ' (' + m.register + ')');
    }
    if (sport.stand === 'staat') assert.ok(sport.mechanismen.some(m => m.lokaal && m.keten.length && m.stempel === true &&
      !(m.lokaalNiet || []).length && !(m.verouderdTegen || []).length), sport.id + ' staat op een oude meting');
  }
});

/* EEN REGISTER DAT JE LEEST IS GEEN BEWIJS DAT JE AFLEGT. De eerste versie van
   deze meter schreef BEGROTING.json op naam van samenhang.js, dat hem alleen
   leest -- en NORM.json op naam van drie meters tegelijk. */
test('een mechanisme krijgt alleen het register dat het zelf SCHRIJFT', () => {
  const gluur = bewijsVan('scripts/gluurronde.js');
  assert.equal(gluur.register, 'GLUURRONDE.json');
  assert.equal(gluur.grond, 'schrijft');

  const samen = bewijsVan('scripts/samenhang.js');
  assert.notEqual(samen.register, 'BEGROTING.json');

  /* En een doel dat hier niet bestaat levert geen register op in plaats van een
     gok. */
  assert.deepEqual(bewijsVan('scripts/bestaat-niet-echt.js'), { register: null, stempel: null });
});

test('elke poort die de keten draait, staat op een sport van de ladder', () => {
  const uit = meet();
  assert.deepEqual(uit.zonderTrede.map(z => z.doel), [],
    'deze poorten draaien in de keten en de ladder kent ze niet; geef ze een sport in scripts/bewijsladder.js');
});

test('de ladder meet de keten, niet zichzelf', () => {
  const uit = meet();
  assert.ok(uit.telling.mechanismen > 30,
    'de keten hoort tientallen bewijsmechanismen te draaien, gemeten: ' + uit.telling.mechanismen);
  assert.equal(uit.sporten.length, LADDER.length);
  for (const sport of uit.sporten) {
    assert.ok(['staat', 'stap', 'jaren'].includes(sport.stand), sport.id + ' heeft een onbekende stand');
    assert.ok(sport.waarom && sport.waarom.length > 10, sport.id + ' zegt niet waarom hij die stand heeft');
    for (const m of sport.mechanismen) {
      assert.equal(typeof m.lokaal, 'boolean', m.doel + ' zegt niet of hij hier draait');
      assert.ok(Array.isArray(m.keten), m.doel + ' zegt niet in welke werkstroom hij draait');
    }
  }
});

/* ONLEESBAAR IS NIET AFWEZIG (BEWIJSMACHINE.md, BM-B). Gooide het lokale plan
   een fout, dan ving de ladder die op en telde alleen de Slotsuite: "strenger",
   maar stil, en alleenKeten sprong omhoog zonder dat er aan de keten iets
   veranderde. Een meter die zijn invoer niet kan lezen, hoort te zakken. */
test('een lokaal plan dat niet af te leiden is, laat de ladder zakken', t => {
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => { throw new Error('werkstroom onleesbaar'); });
  assert.throws(() => meet(), /werkstroom onleesbaar/);
});

/* EEN SLOTSUITE DIE NIET LAADT, LAAT DE LADDER OOK ZAKKEN (herstelronde 5).
   scripts/slotsuite.js leidt bij het laden veel af uit ci.yml, en elk daarvan
   kan weigeren. meet() ving dat stil af met een lege lijst lagen: dan is het
   profiel leeg, telt alleenKeten 55 in plaats van 24, en daalt
   deelsLokaalRijen van 51 naar 22, wat een ratel met richting omlaag als winst
   leest. Onleesbaar is niet afwezig (BEWIJSMACHINE.md, BM-B). */
test('een Slotsuite die niet te laden is, laat de ladder zakken', t => {
  const Module = require('node:module');
  const echt = Module._load;
  t.mock.method(Module, '_load', function (verzoek) {
    if (/(^|\/)slotsuite(\.js)?$/.test(verzoek)) throw new Error('weiger: ci.yml leest anders');
    return echt.apply(this, arguments);
  });
  assert.throws(() => meet(), /de bewijsladder kan de Slotsuite niet laden.*weiger: ci\.yml leest anders/);
});

/* EEN HERLEIDE RIJ TELT, MAAR HET REGISTER ZEGT IN WELKE VORM. De deltapoort
   draait hier met de lege base.sha van push en workflow_dispatch, en dat is niet
   de PR-vorm. Zonder `herleiding` bij het mechanisme leest "lokaal" als "de
   PR-vergelijking is nagespeeld". `herleid` telt alleen de doelen die UITSLUITEND
   zo lokaal zijn: een doel dat ook onherleid draait, hoort daar niet bij, en een
   gedekte rij draait niet zelf en draagt dus geen vorm. */
test('een herleide rij telt als lokaal, en het mechanisme noemt de vorm', t => {
  const h = { naam: 'RTG_BASIS', atoom: '${{ github.event.pull_request.base.sha }}', waarde: '', vorm: 'push/workflow_dispatch' };
  const rij = (doel, stand, regel, herleiding) => ({ doel, stand, gat: { werkstroom: 'ci.yml', regel, herleiding } });
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [
    rij('scripts/deltapoort.js', 'draait', 639, [h]),
    rij('scripts/normverval.js', 'draait', 648, [h]),
    rij('scripts/normverval.js', 'draait', 477, []),
    rij('scripts/attributie.js', 'gedekt', 700, [h])
  ]);
  // De productiepoort zit inmiddels in pr-ready; deze vormproef krijgt
  // daarom expliciete workflowrijen en blijft onafhankelijk van die montage.
  const W = require('../scripts/lib/werkstroom');
  const poorten = W.poorten();
  t.mock.method(W, 'poorten', () => poorten.concat({ soort: 'toets', doel: 'scripts/deltapoort.js', werkstroom: 'ci.yml', aanleiding: ['push'] }));
  const uit = meet();
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m('scripts/deltapoort.js').lokaal, true);
  assert.deepEqual(m('scripts/deltapoort.js').herleiding, [{ rij: 'ci.yml:639', ...h }]);
  assert.equal(m('scripts/normverval.js').lokaal, true);
  assert.equal(m('scripts/deltapoort.js').alleenHerleid, true);
  assert.equal(m('scripts/normverval.js').herleiding.length, 1, 'de herleide rij staat erbij, de onherleide niet');
  assert.equal(m('scripts/normverval.js').alleenHerleid, false, 'normverval draait hier ook onherleid');
  assert.equal(m('scripts/attributie.js').herleiding, undefined, 'een gedekte rij draait niet zelf');
  assert.equal(uit.telling.herleid, 1, 'alleen de deltapoort is hier uitsluitend in een herleide vorm lokaal');
  assert.match(uit.grens, /herleiding/);
});

/* EEN DOEL VAN DE SLOTSUITE DRAAIT HIER AL ONHERLEID. Draait de lokale keten
   het daarnaast ook in een herleide vorm, dan is het niet UITSLUITEND zo
   lokaal: de Slotsuite draait de gewone vorm. `herleid` telt het dus niet. */
test('een doel van de Slotsuite met ook een herleide rij, is niet alleen herleid lokaal', t => {
  const suite = new Set();
  for (const laag of require('../scripts/slotsuite.js').LAGEN) for (const stap of laag.stappen || []) {
    const js = ((stap[1] && stap[1][1]) || []).find(a => typeof a === 'string' && a.endsWith('.js'));
    if (js) suite.add(js.replace(/^\.\//, ''));
  }
  const plan = t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => []);
  const doel = meet().sporten.flatMap(s => s.mechanismen).map(m => m.doel).find(d => suite.has(d));
  assert.ok(doel, 'een doel van de Slotsuite staat op een sport');
  const h = { naam: 'RTG_BASIS', atoom: '${{ github.event.pull_request.base.sha }}', waarde: '', vorm: 'workflow_dispatch' };
  plan.mock.mockImplementation(() => [{ doel, stand: 'draait', gat: { werkstroom: 'ci.yml', regel: 639, herleiding: [h] } }]);
  const uit = meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m.lokaal, true);
  assert.equal(m.herleiding.length, 1, 'de herleide rij staat erbij');
  assert.equal(m.alleenHerleid, false, doel + ' draait in de Slotsuite ook onherleid');
  assert.equal(uit.telling.herleid, 0);
});

/* WAT LOKAAL ONTBREEKT, KOMT UIT HET PLAN (eigenaarsbesluit D2, 20 december
   2026). Een lokaal doel draagt elke rij van de keten die hier niet draait:
   `niet-lokaal` of `voorziening`. Niet een rij `informatief` (de keten zakt er
   zelf niet op), en niet een rij die een laag van de Slotsuite in dezelfde vorm
   draait: die stap noemt het gat (`keten`) en draait het doel zelf. Een merk op
   een stap die een ander doel draait, telt niet. Een doel dat hier nergens
   draait, heeft geen lokaalNiet: het is keten, en niet deels lokaal. */
test('lokaalNiet: elke rij die hier niet draait bij een lokaal doel, min wat een laag in dezelfde vorm draait', t => {
  const gat = regel => ({ werkstroom: 'x.yml', regel, stap: 'stap ' + regel, opdracht: 'node scripts/check.js --' + regel });
  const rij = (doel, stand, regel, soortReden, waarom) => ({ doel, stand, gat: gat(regel), oordeel: { soortReden }, waarom });
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [
    rij('scripts/check.js', 'draait', 1),
    rij('scripts/check.js', 'niet-lokaal', 2, 'artefact', 'deze stap volgt op het ophalen van een artefact'),
    rij('scripts/check.js', 'voorziening', 3, null, 'postgres valt buiten het referentieprofiel'),
    rij('scripts/check.js', 'informatief', 4, null, 'de keten zakt hier zelf niet op'),
    rij('scripts/check.js', 'niet-lokaal', 5, 'artefact', 'deze stap volgt op het ophalen van een artefact'),
    rij('scripts/sonde.js', 'niet-lokaal', 6, 'geheim', 'de stap krijgt een geheim uit de keten mee')
  ]);
  const merk = (regel, doel) => ({ keten: { werkstroom: 'x.yml', regel, doel } });
  const lagen = [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE,
    ['dezelfde vorm', [process.execPath, ['scripts/check.js', '--5']], merk(5, 'scripts/check.js')],
    ['een ander doel', [process.execPath, ['scripts/geheimen.js']], merk(2, 'scripts/check.js')]] }];
  const uit = meet({ lagen });
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.deepEqual(m('scripts/check.js').lokaalNiet, [
    { rij: 'x.yml:2', stap: 'stap 2', opdracht: 'node scripts/check.js --2', soortReden: 'artefact', waarom: 'deze stap volgt op het ophalen van een artefact' },
    { rij: 'x.yml:3', stap: 'stap 3', opdracht: 'node scripts/check.js --3', soortReden: 'voorziening', waarom: 'postgres valt buiten het referentieprofiel' }]);
  assert.equal(m('scripts/sonde.js').lokaal, false);
  assert.equal(m('scripts/sonde.js').lokaalNiet, undefined, 'alleen keten is geen deels lokaal');
  assert.equal(uit.telling.deelsLokaal, 1);
  assert.equal(uit.telling.deelsLokaalRijen, 2);
  assert.match(uit.grens, /deelsLokaalRijen/);
  /* Zonder het merk staat de rij er weer bij: hij verlaat lokaalNiet alleen
     met een lokale rij of met een stap in dezelfde vorm. */
  const zonder = meet({ lagen: [{ ...lagen[0], stappen: lagen[0].stappen.map(s => s.slice(0, 2)) }] });
  assert.deepEqual(zonder.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/check.js').lokaalNiet.map(x => x.rij),
    ['x.yml:2', 'x.yml:3', 'x.yml:5']);
  assert.equal(zonder.telling.deelsLokaalRijen, 3);
});

/* EEN STAP VAN DE SLOTSUITE IS NOG GEEN RIJ VAN DE KETEN (herstelronde 5).
   slotsuiteDoelen neemt elk .js-bestand in een stap mee, in welke vorm ook.
   scripts/beproeving.js en scripts/toetsroutes.js telden zo als lokaal,
   terwijl geen enkele rij van de keten hier in zijn vorm draait: elke rij
   stond in lokaalNiet, "deels" lokaal was nul van N. Een doel met rijen in
   de keten telt nu alleen lokaal met minstens een rij die hier draait (het
   plan, de Slotsuite in dezelfde vorm, of de route van de kwalificatie). De
   rijen staan dan bij het mechanisme in `andereVorm`, en het telt als keten.
   Een doel zonder rij in de keten (een eigen stap van de Slotsuite) houdt
   wat het had. */
test('een doel dat de Slotsuite in een andere vorm draait dan elke rij van de keten, is niet lokaal', t => {
  const gat = regel => ({ werkstroom: 'x.yml', regel, stap: 'stap ' + regel, opdracht: 'node scripts/check.js --' + regel });
  const rij = (doel, stand, regel, soortReden, waarom) => ({ doel, stand, gat: gat(regel), oordeel: { soortReden }, waarom });
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [
    rij('scripts/check.js', 'niet-lokaal', 1, 'artefact', 'deze stap volgt op het ophalen van een artefact'),
    rij('scripts/check.js', 'niet-lokaal', 2, 'andere-vorm', 'andere vorm'),
    rij('scripts/deltapoort.js', 'niet-lokaal', 3, 'artefact', 'deze stap volgt op het ophalen van een artefact'),
    rij('scripts/deltapoort.js', 'draait', 4),
    rij('scripts/normverval.js', 'niet-lokaal', 5, 'artefact', 'deze stap volgt op het ophalen van een artefact')
  ]);
  const merk = (regel, doel) => ({ keten: { werkstroom: 'x.yml', regel, doel } });
  const lagen = [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE,
    ['andere vorm', [process.execPath, ['scripts/check.js', '--anders']]],
    ['de deltapoort', [process.execPath, ['scripts/deltapoort.js', '--anders']]],
    ['dezelfde vorm', [process.execPath, ['scripts/normverval.js', '--5']], merk(5, 'scripts/normverval.js')]] }];
  const uit = meet({ lagen });
  const m = doel => uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === doel);
  assert.equal(m('scripts/check.js').lokaal, false, 'geen rij van de keten draait hier in zijn vorm');
  assert.equal(m('scripts/check.js').lokaalNiet, undefined, 'alleen keten is geen deels lokaal');
  assert.deepEqual(m('scripts/check.js').andereVorm.map(x => [x.rij, x.soortReden]), [['x.yml:1', 'artefact'], ['x.yml:2', 'andere-vorm']]);
  assert.equal(m('scripts/deltapoort.js').lokaal, true, 'een rij draait hier');
  assert.deepEqual(m('scripts/deltapoort.js').lokaalNiet.map(x => x.rij), ['x.yml:3']);
  assert.equal(m('scripts/deltapoort.js').andereVorm, undefined);
  assert.equal(m('scripts/normverval.js').lokaal, true, 'een laag draait de rij in zijn vorm');
  assert.equal(m('scripts/normverval.js').lokaalNiet, undefined);
  assert.match(uit.grens, /andereVorm/);
});

/* ELKE RIJ DIE LOKAAL ONTBREEKT, ZEGT VAN WELKE SOORT (herstelronde 5). De
   grensrijen van de kwalificatie (DEELS_LOKAAL) hadden geen soortReden: de
   na-controle en de publicatie van release-image.yml stonden er zonder. */
test('elke rij in lokaalNiet en andereVorm draagt een soort', () => {
  const uit = meet();
  const rijen = uit.sporten.flatMap(s => s.mechanismen).flatMap(m => (m.lokaalNiet || []).concat(m.andereVorm || []).map(x => [m.doel, x]));
  assert.ok(rijen.length > 0);
  assert.deepEqual(rijen.filter(([, x]) => typeof x.soortReden !== 'string' || !x.soortReden).map(([d, x]) => d + ' ' + x.rij), []);
  const kwal = uit.sporten.flatMap(s => s.mechanismen).find(m => m.doel === 'scripts/kwalificatie.js');
  assert.ok(kwal.lokaalNiet.some(x => /^release-image\.yml:/.test(x.rij) && x.soortReden === 'grens'), 'de grens van de route heet zo');
});

/* DE CHECKOUT VAN DE JOB (herstelronde 4). Zonder fetch-depth, of met een
   getal, haalt actions/checkout in de keten alleen de laatste commit(s) op. Een
   rij die hier draait (`draait`, of `gedekt` door een laag van de Slotsuite),
   draait in de werkboom met de hele geschiedenis: een script dat die leest,
   ziet hier meer dan in de keten. Een replay maakt de checkout zoals de keten
   (scripts/lib/jobreplay.js) en staat er dus niet in. */
test('lokaalNiet: een rij die hier met de hele geschiedenis draait en in de keten na een ondiepe checkout, staat erin', t => {
  const W = require('../scripts/lib/werkstroom');
  /* Elke job zet node en installeert de pakketten: deze toets gaat alleen
     over de checkout (de inrichting heeft haar eigen toets hieronder). */
  const job = (naam, diepte, regel) => ['  ' + naam + ':', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@x',
    ...(diepte === undefined ? [] : ['        with:', '          fetch-depth: ' + diepte]), '      - uses: actions/setup-node@x', '      - run: npm ci',
    '      - run: node scripts/check.js --' + regel];
  const yaml = ['on: push', 'jobs:', ...job('vol', 0, 1), ...job('ondiep', undefined, 2), ...job('twee', 2, 3), ...job('herspeeld', undefined, 4),
    ...job('merk', undefined, 5)].join('\n') + '\n';
  t.mock.method(W, 'werkstromen', () => [{ bestand: 'x.yml', doc: W.ontleed(yaml) }]);
  /* De regel van een rij is de regel van zijn stap in de YAML, zoals
     werkstroom.js hem zet; daar zoekt de inrichting hem op (herstelronde 6). */
  const doc = W.ontleed(yaml);
  const R = n => Object.values(doc.jobs).flatMap(j => j.steps).find(st => st.run === 'node scripts/check.js --' + n).__regel;
  const rij = (stand, n, jobId, extra) => Object.assign({ doel: 'scripts/check.js', stand, oordeel: {},
    gat: { werkstroom: 'x.yml', job: jobId, regel: R(n), stap: 'stap ' + n, opdracht: 'node scripts/check.js --' + n } }, extra || {});
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [rij('draait', 1, 'vol'), rij('gedekt', 2, 'ondiep'), rij('gedekt', 2, 'ondiep'), rij('draait', 3, 'twee'),
    rij('draait', 4, 'herspeeld', { replay: { reeks: 'x.yml#herspeeld', kandidaat: [], standaard: [] } }),
    rij('niet-lokaal', 5, 'merk', { oordeel: { soortReden: 'artefact' } })]);
  /* Rij 5 is niet-lokaal (een artefact), maar een laag draait hem in zijn
     vorm (het merk): dan draait hij hier, met de hele geschiedenis. */
  const uit = meet({ lagen: [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE, ['check', [process.execPath, ['scripts/check.js']]],
    ['merk', [process.execPath, ['scripts/check.js', '--5']], { keten: { werkstroom: 'x.yml', regel: R(5), doel: 'scripts/check.js' } }]] }] });
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/check.js');
  assert.deepEqual((m.lokaalNiet || []).map(x => [x.rij, x.soortReden]), [['x.yml:' + R(2), 'checkout'], ['x.yml:' + R(3), 'checkout'], ['x.yml:' + R(5), 'checkout']]);
  assert.match(m.lokaalNiet[0].waarom, /fetch-depth 1/);
  assert.match(m.lokaalNiet[1].waarom, /fetch-depth 2/);
  assert.equal(uit.telling.deelsLokaalRijen, 3, 'twee benen van een matrix op dezelfde regel zijn een rij');
});

/* RIJEN EN GEEN REDENEN (tegenkeuring ronde 8). deelsLokaalRijen telde de
   vermeldingen in lokaalNiet, en een rij die om twee redenen hier niet
   draait (een ondiepe checkout en een job zonder setup-node en npm ci) stond
   er twee keer in. Viel er een reden weg terwijl de rij nog steeds anders
   draait, dan daalde de ratel. Nu telt elke rij een keer, en de redenen
   staan ernaast. */
test('deelsLokaalRijen telt een rij met twee redenen een keer, en deelsLokaalRedenen telt de redenen', t => {
  const W = require('../scripts/lib/werkstroom');
  const yaml = ['on: push', 'jobs:', '  kaal:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@x',
    '      - run: node scripts/check.js --kaal'].join('\n') + '\n';
  t.mock.method(W, 'werkstromen', () => [{ bestand: 'x.yml', doc: W.ontleed(yaml) }]);
  const regel = W.ontleed(yaml).jobs.kaal.steps[1].__regel;
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [{ doel: 'scripts/check.js', stand: 'draait', oordeel: { lokaal: true }, sleutel: 'K',
    gat: { werkstroom: 'x.yml', job: 'kaal', regel, stap: 'kaal', opdracht: 'node scripts/check.js --kaal' } }]);
  const uit = meet({ lagen: [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE, ['check', [process.execPath, ['scripts/check.js']]]] }] });
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/check.js');
  assert.deepEqual((m.lokaalNiet || []).map(x => [x.rij, x.soortReden]), [['x.yml:' + regel, 'checkout'], ['x.yml:' + regel, 'jobinrichting']]);
  assert.equal(uit.telling.deelsLokaalRijen, 1, 'een rij');
  assert.equal(uit.telling.deelsLokaalRedenen, 2, 'twee redenen');
  assert.match(uit.grens, /deelsLokaalRedenen/);
});

/* EEN BEEN DAT WEGVALT NAAST ZIJN TWEELING OP DEZELFDE REGEL (tegenkeuring
   ronde 8, mutant B1). Twee benen van een matrix met dezelfde sleutel: het
   plan houdt er een, en de ander valt weg. Op dezelfde regel van de YAML is
   dat dezelfde rij, en die staat al in lokaalNiet; zonder deze wacht stond hij
   er twee keer in. */
test('lokaalNiet: een weggevallen been op de regel van zijn tweeling telt niet nog eens', t => {
  const W = require('../scripts/lib/werkstroom');
  const yaml = ['on: push', 'jobs:', '  m:', '    runs-on: ubuntu-latest', '    strategy:', '      matrix:', '        x: [1, 2]', '    steps:',
    '      - uses: actions/checkout@x', '        with:', '          fetch-depth: 0', '      - uses: actions/setup-node@x', '      - run: npm ci',
    '      - run: node scripts/check.js --${{ matrix.x }}',
    '  vol:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@x', '        with:', '          fetch-depth: 0',
    '      - uses: actions/setup-node@x', '      - run: npm ci', '      - run: node scripts/check.js --vol'].join('\n') + '\n';
  t.mock.method(W, 'werkstromen', () => [{ bestand: 'x.yml', doc: W.ontleed(yaml) }]);
  const regel = W.ontleed(yaml).jobs.m.steps[3].__regel;
  const vol = W.ontleed(yaml).jobs.vol.steps[3].__regel;
  const gat = x => ({ werkstroom: 'x.yml', job: 'm', regel, stap: 'been ' + x, opdracht: 'node scripts/check.js --' + x,
    soort: 'toets', doel: 'scripts/check.js', artefact: true });
  assert.equal(W.oordeel(gat(2)).soortReden, 'artefact', 'de opzet: het weggevallen been draait hier ook niet');
  /* Een rij die hier draait, zodat het doel lokaal is en lokaalNiet telt. */
  const plan = [{ doel: 'scripts/check.js', stand: 'draait', oordeel: { lokaal: true }, sleutel: 'V',
    gat: { werkstroom: 'x.yml', job: 'vol', regel: vol, stap: 'vol', opdracht: 'node scripts/check.js --vol' } },
  { doel: 'scripts/check.js', stand: 'niet-lokaal', oordeel: { soortReden: 'artefact' }, sleutel: 'S', waarom: 'artefact', gat: gat(1) }];
  plan.weggevallen = [{ doel: 'scripts/check.js', sleutel: 'S', gat: gat(2) }];
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => plan);
  const uit = meet({ lagen: [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE, ['check', [process.execPath, ['scripts/check.js']]]] }] });
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/check.js');
  assert.deepEqual((m.lokaalNiet || []).map(x => [x.rij, x.soortReden]), [['x.yml:' + regel, 'artefact']]);
  assert.equal(uit.telling.deelsLokaalRijen, 1);
});

/* DE INRICHTING VAN DE JOB (herstelronde 5). Een rij die hier draait, draait
   in de werkboom met node_modules en op de node van het profiel. Een job die
   voor die rij geen pakketten installeert (npm ci), heeft in de keten geen
   node_modules; een job zonder setup-node draait op de node van de runner.
   De job `container` van ci.yml doet geen van beide, en containerproef.js
   monteerde hier toch een boom met node_modules. Zo'n rij staat in
   lokaalNiet, soort `jobinrichting`, een keer per regel. Een npm ci na de rij
   of in een andere werkmap telt niet. */
test('lokaalNiet: een rij die hier met node_modules en de node van het profiel draait, en in de keten zonder, staat erin', t => {
  const W = require('../scripts/lib/werkstroom');
  const job = (naam, stappen) => ['  ' + naam + ':', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@x',
    '        with:', '          fetch-depth: 0', ...stappen];
  const node = ['      - uses: actions/setup-node@x', '        with:', '          node-version-file: .nvmrc'];
  const ci = (map) => ['      - run: npm ci', ...(map ? ['        working-directory: ' + map] : [])];
  const draai = regel => ['      - run: node scripts/check.js --' + regel];
  const yaml = ['on: push', 'jobs:', ...job('kaal', draai(1)), ...job('alleennode', [...node, ...draai(2)]), ...job('vol', [...node, ...ci(), ...draai(3)]),
    ...job('na', [...node, ...draai(4), ...ci()]), ...job('elders', [...node, ...ci('sub'), ...draai(5)])].join('\n') + '\n';
  t.mock.method(W, 'werkstromen', () => [{ bestand: 'x.yml', doc: W.ontleed(yaml) }]);
  const doc = W.ontleed(yaml);
  const R = n => Object.values(doc.jobs).flatMap(j => j.steps).find(st => st.run === 'node scripts/check.js --' + n).__regel;
  const rij = (n, jobId) => ({ doel: 'scripts/check.js', stand: 'draait', oordeel: {},
    gat: { werkstroom: 'x.yml', job: jobId, regel: R(n), stap: '', opdracht: 'node scripts/check.js --' + n } });
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', () => [rij(1, 'kaal'), rij(1, 'kaal'), rij(2, 'alleennode'), rij(3, 'vol'), rij(4, 'na'), rij(5, 'elders')]);
  const uit = meet({ lagen: [{ id: 'proef', naam: 'PROEF', hard: true, stappen: [KETENRONDE, ['check', [process.execPath, ['scripts/check.js']]]] }] });
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/check.js');
  assert.deepEqual((m.lokaalNiet || []).map(x => [x.rij, x.soortReden]),
    [1, 2, 4, 5].map(n => ['x.yml:' + R(n), 'jobinrichting']));
  assert.match(m.lokaalNiet[0].waarom, /setup-node/);
  assert.match(m.lokaalNiet[0].waarom, /npm ci/);
  assert.doesNotMatch(m.lokaalNiet[1].waarom, /setup-node/);
  assert.match(m.lokaalNiet[1].waarom, /node_modules/);
});

test('lokaalNiet: de containerproef draait in de keten zonder node_modules en op de node van de runner', () => {
  const m = meet().sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/containerproef.js');
  assert.equal(m.lokaal, true);
  const r = (m.lokaalNiet || []).filter(x => x.soortReden === 'jobinrichting');
  assert.deepEqual(r.map(x => x.rij.split(':')[0]), ['ci.yml']);
  assert.match(r[0].waarom, /setup-node/);
  assert.match(r[0].waarom, /npm ci/);
});

/* HET REFERENTIEPROFIEL (eigenaarsbesluit D1, 20 december 2026). Dezelfde commit
   gaf alles tussen 35 en 53, naar gelang er docker, PostgreSQL, Redis, een
   browser, een schone boom en origin/main stonden. Nu telt een voorziening als
   aanwezig als een harde laag van de Slotsuite haar eist (`eist` in
   scripts/slotsuite.js, en de Slotsuite zakt zonder; test/ketenlokaal.test.js).
   Twee bewakers. Dezelfde telling op een machine waar alles staat en op een
   waar niets staat: de peiling, de refs, de stand van de boom en de codeboom
   zijn hier allemaal vervangen. En geen rij die als lokaal telt op een
   voorziening buiten het profiel, ook niet waar die hier wel staat. */
const ci = require('../scripts/ci-lokaal');
function opMachine(t, alles) {
  const nep = [
    t.mock.method(ci, 'voorzieningStaat', () => alles ? { er: true } : { er: false, hoe: 'niet op deze machine' }),
    t.mock.method(ci, 'gitRef', () => alles ? 'a'.repeat(40) : null),
    t.mock.method(ci, 'schoneCheckout', () => alles ? { schoon: true, bestanden: [] } : { schoon: false, bestanden: ['los.txt'] }),
    t.mock.method(require('../scripts/lib/stempel'), 'vuileBoom', () => ({ code: alles ? [] : ['M scripts/los.js'], anders: [] }))
  ];
  try { return meet(); } finally { for (const n of nep) n.mock.restore(); }
}
const lokaleDoelen = uit => uit.sporten.flatMap(s => s.mechanismen).filter(m => m.lokaal).map(m => m.doel).sort();

test('dezelfde telling op een machine waar alles staat en op een waar niets staat', t => {
  const alles = opMachine(t, true);
  const niets = opMachine(t, false);
  assert.deepEqual(niets.telling, alles.telling, 'het getal hangt af van de machine');
  assert.deepEqual(lokaleDoelen(niets), lokaleDoelen(alles));
  assert.deepEqual(niets.profiel, alles.profiel);
  assert.deepEqual(meet().telling, alles.telling, 'en op deze machine net zo');
});

test('geen rij telt als lokaal op een voorziening buiten het profiel, ook niet waar die hier staat', t => {
  const echt = ci.plan;
  const opties = [];
  const rijen = [];
  t.mock.method(ci, 'plan', function (o) { opties.push(o); const uit = echt.call(this, o); rijen.push(...uit); return uit; });
  const uit = opMachine(t, true);
  /* Twee plannen: de volledige lokale ronde (de maat), en de ronde van de
     keten-laag van de Slotsuite (het strengere getal). Allebei op het profiel. */
  assert.deepEqual(opties.map(o => !!o.alle), [true, false], 'de volledige ronde en de ronde van de keten-laag');
  for (const o of opties) {
    assert.equal(typeof o.voorziening, 'function', 'het plan krijgt het profiel en peilt de machine niet');
    assert.equal(o.register, false, 'en de volgorde hangt niet aan een vorige ronde op deze machine');
  }
  const profiel = new Set(uit.profiel.aanwezig);
  for (const r of rijen) if (['draait', 'gedekt', 'dubbel'].includes(r.stand)) {
    // Een replay levert zijn eigen diensten; de host moet alle overige
    // voorzieningen, inclusief Docker voor die diensten, daadwerkelijk dragen.
    const model = r.replayModel;
    for (const v of model ? model.voorzieningen : r.gat.voorzieningen || [])
      assert.ok(profiel.has(v), r.gat.werkstroom + ':' + r.gat.regel + ' telt als lokaal op ' + v + ', buiten het profiel');
    if (model?.diensten?.length) {
      assert.ok(model.voorzieningen.includes('docker'));
      for (const v of r.gat.voorzieningen || []) if (['postgres', 'redis'].includes(v))
        assert.equal(require('../scripts/lib/diensten').bereikt(r.gat.env, [v], model.diensten), null);
    }
  }
  /* De afbouw vraagt PostgreSQL en Redis, en die eist geen laag: het plan
     telt zijn rij dus niet. De lange route van de kwalificatie start de
     diensten van zijn job zelf (scripts/kwalificatie.js, speel), maar speelt
     de afbouw sinds herstelronde 6 in een andere vorm: wat hij laadt, leest
     CI, en dat beslist in deze job (scripts/lib/runnersluiting.js). Dus is hij
     van de keten, met en zonder --afbouw in die laag. */
  const afbouw = rijen.filter(r => r.doel === 'npm run afbouw:software');
  assert.ok(afbouw.length, 'de afbouw staat in de keten');
  for (const r of afbouw) {
    assert.equal(r.stand, 'niet-lokaal');
    assert.equal(r.oordeel.soortReden, 'runnersluiting');
    assert.match(opties[0].voorziening('postgres', r.gat).hoe, /postgres valt buiten het referentieprofiel/);
    assert.match(opties[0].voorziening('redis', r.gat).hoe, /redis valt buiten het referentieprofiel/);
    assert.ok(r.gat.voorzieningen.includes('postgres') && r.gat.voorzieningen.includes('redis'), r.gat.voorzieningen.join(', '));
  }
  const mech = u => u.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'npm run afbouw:software');
  assert.equal(mech(uit).lokaal, false);
  const LAGEN = require('../scripts/slotsuite.js').LAGEN;
  const route = require('../scripts/bewijsladder').kwalificatieRoute(LAGEN);
  assert.equal(route.doelen.has('npm run afbouw:software'), false, 'de route speelt hem in een andere vorm');
  assert.deepEqual(route.anders.map(s => s.opdracht), ['npm run afbouw:software']);
  assert.deepEqual(require('../scripts/kwalificatie').lokaalRoute(require('path').join(__dirname, '..'),
    { GITHUB_SHA: 'x', RTG_CANDIDATE_IMAGE: 'x', RTG_CANDIDATE_BACKUP_IMAGE: 'x' }, { afbouw: true }).diensten.map(d => d.naam).sort(),
  ['postgres', 'redis'], 'de route start de diensten zelf');
  assert.equal(mech(meet({ lagen: zonderAfbouw(LAGEN) })).lokaal, false, 'zonder de lange route telt het profiel de afbouw niet');
});

/* De Slotsuite zonder de lange route van de kwalificatie (geen --afbouw). */
function zonderAfbouw(lagen) {
  return lagen.map(l => l.id !== 'kwalificatie' ? l : Object.assign({}, l, {
    stappen: l.stappen.map(s => [s[0], [s[1][0], s[1][1].filter(a => a !== '--afbouw')].concat(s[1].slice(2))].concat(s.slice(2))) }));
}

/* HET PROFIEL KOMT UIT DE SLOTSUITE, en alleen uit haar harde lagen: zonder een
   laag die niet hard is, slaagt de ronde toch. PostgreSQL en Redis tellen pas
   als een harde laag ze eist (stap 8 van de mijlpaal), en dan via die weg. */
test('het profiel is wat de harde lagen van de Slotsuite eisen, en het staat in het stempel', () => {
  const LAGEN = require('../scripts/slotsuite.js').LAGEN;
  const uit = meet();
  const verwacht = [...new Set(LAGEN.filter(l => l.hard).flatMap(l => l.eist || []))].sort();
  assert.deepEqual(uit.profiel, { soort: 'referentie', aanwezig: verwacht });
  assert.ok(verwacht.length >= 5 && !verwacht.includes('postgres') && !verwacht.includes('redis'), verwacht.join(', '));
  assert.match(uit.grens, /`profiel`/);
  const zacht = { id: 'pg', naam: 'PG', hard: false, eist: ['postgres', 'redis'] };
  const afbouw = u => u.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'npm run afbouw:software').lokaal;
  assert.deepEqual(meet({ lagen: LAGEN.concat([zacht]) }).profiel, uit.profiel, 'een laag die niet hard is, telt niet');
  /* Zonder de lange kwalificatie, die de afbouw al met haar eigen diensten
     speelt: dan is het profiel de enige weg. */
  const kort = meet({ lagen: zonderAfbouw(LAGEN) });
  assert.equal(afbouw(kort), false);
  assert.equal(afbouw(meet({ lagen: zonderAfbouw(LAGEN).concat([zacht]) })), false, 'ook niet met een laag die niet hard is');
  const hard = meet({ lagen: zonderAfbouw(LAGEN).concat([{ ...zacht, hard: true }]) });
  assert.deepEqual(hard.profiel.aanwezig, verwacht.concat(['postgres', 'redis']).sort());
  /* De afbouw telt sinds herstelronde 6 niet meer, ook niet met PostgreSQL en
     Redis in het profiel: wat hij laadt, beslist op CI. Dat een harde laag met
     die twee een rij laat tellen die alleen hen vraagt, staat daarom op een
     eigen rij, met het oordeel dat meet() het plan meegeeft. */
  assert.equal(afbouw(hard), false, 'een ander profiel maakt een andere handeling niet lokaal');
  const B = require('../scripts/bewijsladder');
  const fs = require('node:fs'), path = require('node:path');
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-profiel-'));
  try {
    fs.writeFileSync(path.join(map, 'pg.yml'), ['on:', '  pull_request:', 'jobs:', '  pg:', '    runs-on: ubuntu-latest', '    steps:',
      '      - run: node scripts/check.js', '        env:', '          DATABASE_URL: postgres://x@127.0.0.1:5432/x',
      '          REDIS_URL: redis://127.0.0.1:6379'].join('\n') + '\n');
    const stand = aanwezig => ci.plan({ map, gedekt: new Set(), voorziening: B.profielOordeel(aanwezig), register: false })
      .find(r => r.doel === 'scripts/check.js');
    assert.equal(stand(hard.profiel.aanwezig).stand, 'draait', 'met een harde laag die PostgreSQL en Redis eist, telt zo een rij wel');
    const zonder = stand(uit.profiel.aanwezig);
    assert.equal(zonder.stand, 'voorziening');
    assert.match(zonder.waarom, /postgres valt buiten het referentieprofiel/);
    assert.match(zonder.waarom, /redis valt buiten het referentieprofiel/);
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
  const inhoud = require('../scripts/bewijsladder').registerInhoud(uit, { commit: 'abc1234', op: '2026-12-20T00:00:00.000Z' });
  assert.deepEqual(inhoud.stempel, { commit: 'abc1234', op: '2026-12-20T00:00:00.000Z', profiel: uit.profiel });
  assert.equal(inhoud.profiel, undefined, 'een keer, in het stempel');
  assert.deepEqual(inhoud.telling, uit.telling);
});

/* ============================================================================
   LOOPT HET REGISTER ACHTER? (stap 13 van de mijlpaal, 20 december 2026)

   scripts/norm.js leest telling.alleenKeten, telling.ketenEigen (sinds D3) en
   telling.deelsLokaalRijen uit BEWIJSLADDER.json voor zijn ratels. --controle keek alleen of de restbak was
   gegroeid, en dan kon het register 21 zeggen terwijl een verse meting 23 gaf.
   Nu gaat de hele telling tegen een verse meting, en het profiel van het stempel
   tegen dat van de Slotsuite. Dat het getal niet van de machine afhangt, bewaken
   de twee toetsen van het profiel hierboven; daarom heet een verschil hier "het
   register loopt achter" en niet "een andere machine".
   ========================================================================== */
const ladder = require('../scripts/bewijsladder');
const SCRIPT = require('node:path').join(__dirname, '..', 'scripts', 'bewijsladder.js');
const versRegister = uit => JSON.parse(JSON.stringify(ladder.registerInhoud(uit, { commit: 'abc1234', op: '2026-12-20T00:00:00.000Z' })));

test('--controle: een register met een ander getal of een ander profiel loopt achter', () => {
  const uit = meet();
  assert.deepEqual(ladder.controle(uit, versRegister(uit)), { register: true, gegroeid: [], profiel: null, telling: [], semantiek: false });

  const lager = versRegister(uit);
  lager.telling.alleenKeten -= 2;
  assert.deepEqual(ladder.controle(uit, lager).telling,
    [{ sleutel: 'alleenKeten', register: uit.telling.alleenKeten - 2, vers: uit.telling.alleenKeten }]);

  /* Een sleutel die het register nog niet draagt, en een die de meter niet meer kent. */
  const oud = versRegister(uit);
  delete oud.telling.deelsLokaalRijen;
  oud.telling.weg = 1;
  assert.deepEqual(ladder.controle(uit, oud).telling.map(v => [v.sleutel, v.register, v.vers]),
    [['deelsLokaalRijen', undefined, uit.telling.deelsLokaalRijen], ['weg', 1, undefined]]);

  /* Een stempel zonder profiel is van voor D1, een ander profiel is een besluit:
     allebei achter, ook als het getal toevallig gelijk is. */
  const zonder = versRegister(uit);
  delete zonder.stempel.profiel;
  assert.deepEqual(ladder.controle(uit, zonder).profiel, { register: null, vers: uit.profiel });
  const ander = versRegister(uit);
  ander.stempel.profiel.aanwezig = ander.stempel.profiel.aanwezig.filter(n => n !== 'docker');
  assert.deepEqual(ladder.controle(uit, ander).profiel.register.aanwezig, uit.profiel.aanwezig.filter(n => n !== 'docker'));
  assert.deepEqual(ladder.controle(uit, ander).telling, []);

  /* De restbak, zoals eerst, en geen register is geen register. */
  const meer = { ...uit, zonderTrede: [{ doel: 'scripts/nieuw.js', keten: ['ci.yml'], lokaal: false }] };
  assert.deepEqual(ladder.controle(meer, versRegister(uit)).gegroeid.map(z => z.doel), ['scripts/nieuw.js']);
  assert.equal(ladder.controle(uit, null).register, false);
});

test('--controle zakt op een register dat achterloopt, en zegt per verschil wat er staat', t => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-bewijsladder-'));
  t.after(() => fs.rmSync(map, { recursive: true, force: true }));
  const uit = meet();
  const schrijf = (naam, wijzig) => {
    const j = versRegister(uit);
    wijzig(j);
    fs.writeFileSync(path.join(map, naam), JSON.stringify(j));
    return path.join(map, naam);
  };
  const draai = pad => spawnSync(process.execPath, [SCRIPT, '--controle', '--tegen', pad], { encoding: 'utf8' });

  const n = uit.telling.alleenKeten;
  const achter = draai(schrijf('achter.json', j => { j.telling.alleenKeten = n - 2; delete j.stempel.profiel; }));
  assert.equal(achter.status, 1, 'een register van ' + (n - 2) + ' bij een verse meting van ' + n + ' gaat door:\n' + achter.stdout + achter.stderr);
  assert.match(achter.stderr, new RegExp('^achter\\.json loopt achter op telling\\.alleenKeten \\(' + (n - 2) + ' vastgelegd, ' + n + ' gemeten\\)$', 'm'));
  assert.match(achter.stderr, /^achter\.json loopt achter op het profiel \(\(ontbreekt\) vastgelegd, .*docker.* gemeten\)/m);
  assert.match(achter.stderr, /^draai: npm run bewijsladder:vast/m, 'registerklopt toont deze regel; zonder hem weet de lezer niet wat te doen');

  const vers = draai(schrijf('vers.json', () => {}));
  assert.equal(vers.status, 0, vers.stdout + vers.stderr);
  assert.match(vers.stdout, /klopt met de keten en met vers\.json/);

  const geen = draai(path.join(map, 'bestaat-niet.json'));
  assert.equal(geen.status, 1);
  assert.match(geen.stderr, /Geen bestaat-niet\.json om tegen te vergelijken -- draai: npm run bewijsladder:vast/);
});

/* DE ECHTE CONTROLE. Dit bestand draagt @rtg-registercontrole, dus
   scripts/registerklopt.js start hem, en daarmee de stap `registers` van
   pr:ready:voorbereiding (scripts/lib/pr-voorbereiding.js). Zakt hij, dan noemt
   de melding elke sleutel met "loopt achter" en de opdracht met "draai: npm
   run": precies de regels die registerklopt de lezer laat zien. */
test('BEWIJSLADDER.json is wat een verse meting zegt (npm run bewijsladder:controle)', () => {
  assert.ok(require('../scripts/registerklopt').vind().includes(require('node:path').basename(__filename)),
    'registerklopt start dit bestand niet; dan draait deze controle niet voor een PR');
  const r = require('node:child_process').spawnSync(process.execPath, [SCRIPT, '--controle'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr + r.stdout);
});

/* EN HET REGISTER KOMT ALLEEN VAN EEN SCHONE BOOM. Gemeten zoals AFGELEID.json en
   STEMPELVEILIGHEID.json het meten: de eigenaar roept eisSchoneBoom() aan in zijn
   code (niet in een zin), en de schrijfregel hangt nog achter --vastleggen. */
test('BEWIJSLADDER.json wordt alleen op een schone boom vastgelegd', () => {
  const rij = require('../scripts/afgeleid').meet().find(r => r.naam === 'BEWIJSLADDER.json');
  assert.equal(rij.eigenaar, 'scripts/bewijsladder.js');
  assert.equal(rij.grendelt, true, 'scripts/bewijsladder.js legt zijn register vast zonder de schone-boompoort');
  const sv = require('../scripts/stempelveiligheid').meet().rijen.find(r => r.naam === 'bewijsladder.js');
  assert.equal(sv.klasse, 'SCHONE_BOOM_VEREIST');
  assert.equal(sv.achterVlag, sv.schrijfplekken, 'en alleen achter --vastleggen');
});

/* P0 consolideert de deltapoort onder de gedeelde voorbereiding.
   De ladder telt die wrapper; deze proef bewaakt de binnenliggende bronstap. */
test('de deltapoort blijft in de gedeelde voorbereiding en wordt niet dubbel als losse CI-poort geteld', () => {
  const W = require('../scripts/lib/werkstroom');
  const poorten = W.poorten();
  assert.ok(poorten.some(p => p.doel === 'scripts/pr-ready.js' && p.opdracht.includes('voorbereiding')));
  assert.ok(!poorten.some(p => p.doel === 'scripts/deltapoort.js'));
  const stappen = require('../scripts/lib/pr-voorbereiding').STAPPEN;
  assert.deepEqual(stappen.filter(s => s.id === 'delta'), [
    { fase: 'bron', id: 'delta', script: 'scripts/deltapoort.js', args: ['--toon'] }
  ]);
  const mechanismen = meet().sporten.flatMap(s => s.mechanismen);
  assert.ok(mechanismen.some(m => m.doel === 'scripts/pr-ready.js'));
  assert.ok(!mechanismen.some(m => m.doel === 'scripts/deltapoort.js'));
});

/* DE CENSUS ZONDER ZIJN PRODUCENT (herstelronde 7). ronde.yml:705 (`npm run
   samenhang`) leest DEKKING-LCOV.info, en dat maakt een shellstap eerder in
   zijn job uit de lcov van de hele suite. Hier heette de rij gedekt: de
   Slotsuite draait samenhang bij de poorten, voor elke toets en zonder dat
   bestand, en dan meldt de census de servermodules NIET GEMETEN. Dat is een
   controle minder, en dus een andere handeling. Zonder andere rij die hier
   draait, is het doel keten, met de rij in andereVorm. */
test('samenhang leest een bestand dat zijn job in de keten eerst maakt, en is daarom keten', () => {
  const uit = meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/samenhang.js');
  assert.ok(m, 'samenhang staat op de ladder');
  assert.equal(m.lokaal, false);
  const rij = (m.andereVorm || []).find(x => x.opdracht === 'npm run samenhang' && x.rij.startsWith('ronde.yml:'));
  assert.ok(rij, JSON.stringify(m));
  assert.equal(rij.soortReden, 'producent');
  assert.match(rij.waarom, /DEKKING-LCOV\.info/);
});

/* DE TRIAGE ZONDER ZIJN SONDE (herstelronde 8). live-monitor.yml:65 draait
   `node scripts/triage.js --uit=sonde.json --tls=tls-bewijs.json`, en die twee
   bestanden schrijven de sonde en de TLS-proef een stap eerder zelf, naar het
   pad dat ze als argument krijgen. Hier heette de rij draait: lokaal las de
   triage geen invoer en stopte met exit 2 ("er is niets gemeten"), waar hij in
   de keten een rode sonde duidt. Bovendien draait hij in de keten alleen na
   die rode uitslag (`if: failure() && ...`). Zonder andere rij is het doel
   keten. */
test('de triage leest wat de sonde in zijn job eerst schrijft, en is daarom keten', () => {
  const uit = meet();
  const m = uit.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/triage.js');
  assert.ok(m, 'de triage staat op de ladder');
  assert.equal(m.lokaal, false, JSON.stringify(m));
  const rijen = ciH.plan({ alle: true, register: false, voorziening: zonderPeiling }).filter(r => r.doel === 'scripts/triage.js');
  assert.deepEqual(rijen.map(r => [r.gat.werkstroom + ':' + r.gat.regel, r.stand, r.oordeel.soortReden]),
    [['live-monitor.yml:65', 'niet-lokaal', 'producent']]);
  assert.match(rijen[0].oordeel.reden, /sonde\.json|tls-bewijs\.json/);
  assert.match(rijen[0].oordeel.reden, /regel 47/);
});

/* WELK PAD GEVOLGD IS, ZEGT DEZE BOOM (tegenkeuring D3 ronde 1). Een producent
   telt alleen voor een pad dat git niet volgt: een gevolgd bestand is de
   checkout. gevolgd() in scripts/lib/werkstroom.js draaide git met de omgeving
   van de shell, en dan las hij met een GIT_INDEX_FILE of GIT_DIR van een ander
   (een hook, een rebase, een worktree-script) een andere index, en kreeg een
   rij hier een producent die hij in de checkout niet heeft. Nu draait hij git
   met stempel.gitOmgeving(), zoals de stempel. */
test('welk pad gevolgd is, zegt de index van deze boom en niet GIT_INDEX_FILE of GIT_DIR uit de shell', t => {
  const map = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'rtg-gevolgd-'));
  t.after(() => require('node:fs').rmSync(map, { recursive: true, force: true }));
  const prog = "const W = require('./scripts/lib/werkstroom'); console.log(JSON.stringify(W.poorten().map(g => " +
    "[g.werkstroom, g.regel, g.opdracht, (g.producenten || []).map(p => p.pad)])))";
  const draai = env => {
    const r = require('node:child_process').spawnSync(process.execPath, ['-e', prog], { cwd: require('node:path').join(__dirname, '..'),
      env: Object.assign({}, process.env, env), encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout);
  };
  const echt = draai({});
  assert.ok(echt.some(g => g[3].length), 'de opzet: er zijn rijen met een producent');
  assert.deepEqual(draai({ GIT_INDEX_FILE: require('node:path').join(map, 'lege-index') }), echt);
  assert.deepEqual(draai({ GIT_DIR: require('node:path').join(map, 'geen-git') }), echt);
});

/* DE PARITEIT IS DE HELE REDEN DAT DEZE METER BESTAAT. Zolang dit getal boven
   nul staat, zijn lokaal en keten twee kwaliteitswerelden -- en dat hoort
   zichtbaar te zijn in plaats van weggerekend. */
test('wat alleen in de keten draait, wordt geteld en niet verzwegen', () => {
  const uit = meet();
  const nietHier = uit.sporten.flatMap(s => s.mechanismen.filter(m => !m.lokaal));
  const alleenKeten = nietHier.filter(m => !m.ketenEigen).map(m => m.doel);
  const eigen = nietHier.filter(m => m.ketenEigen).map(m => m.doel);
  assert.equal(uit.telling.vermeldingenAlleenKetenLokaliseerbaar, alleenKeten.length);
  /* DE SOM VAN DE VERMELDINGEN (tegenkeuring D3 ronde 1). Het commentaar zei
     dat vermeldingenAlleenKeten alle ruwe vermeldingen bewaart, maar sinds D3
     telt hij alleen de lokaliseerbare. De keten-eigen vermeldingen en hun som
     staan ernaast, en de som is wat het veld voor D3 telde: zo leest ook dit
     getal nooit als een daling. */
  assert.equal(uit.telling.vermeldingenKetenEigen, eigen.length);
  assert.equal(uit.telling.vermeldingenAlleenKetenTotaal, nietHier.length);
  assert.equal(uit.telling.vermeldingenAlleenKetenTotaal, uit.telling.vermeldingenAlleenKetenLokaliseerbaar + uit.telling.vermeldingenKetenEigen, 'de som klopt niet');
  assert.equal(uit.telling.alleenKetenLokaliseerbaar, new Set(alleenKeten).size);
  assert.equal(uit.telling.ketenEigen, new Set(eigen).size);
  for (const doel of nietHier.map(m => m.doel)) assert.ok(doel, 'een mechanisme zonder naam telt niet mee');
  /* DE SOM (eigenaarsbesluit D3). alleenKetenTotaal is wat alleenKeten voor de
     splitsing telde, en de splitsing schuift alleen tussen de twee: een doel
     staat op elke sport in hetzelfde getal. */
  assert.equal(uit.telling.alleenKetenTotaal, new Set(nietHier.map(m => m.doel)).size);
  assert.equal(uit.telling.alleenKetenTotaal, uit.telling.alleenKetenLokaliseerbaar + uit.telling.ketenEigen, 'de som klopt niet');
  assert.deepEqual(alleenKeten.filter(d => eigen.includes(d)), [], 'een doel is op de ene sport keten-eigen en op de andere niet');
  assert.ok(uit.telling.ketenEigen > 0 && uit.telling.alleenKetenLokaliseerbaar > 0, 'de splitsing deelt niets');
  assert.equal(uit.telling.alleenKeten, uit.telling.alleenKetenTotaal, 'de bestaande norm leest het hele totaal');
  assert.equal(uit.telling.vermeldingenAlleenKeten, nietHier.length);
});

/* DE SPLITSING VERANDERT GEEN SPORT (eigenaarsbesluit D3). Een keten-eigen
   mechanisme draait hier niet, en dat blijft het voor de stand en de graad van
   zijn sport. Dezelfde meting zonder splitsing (de deling geeft niets terug)
   heeft per sport dezelfde stand, graad en mechanismen, en telt in alleenKeten
   wat de splitsing in alleenKetenTotaal telt. */
const KK = require('../scripts/lib/ketenklasse');
test('de splitsing verandert geen sport: dezelfde stand, graad en mechanismen als zonder', t => {
  const met = meet();
  const echt = KK.deel;
  t.mock.method(KK, 'deel', () => new Map());
  const zonder = meet();
  t.mock.restoreAll();
  assert.equal(KK.deel, echt);
  const kaal = u => u.sporten.map(s => Object.assign({}, s, { mechanismen: s.mechanismen.map(m => { const { ketenEigen, ...rest } = m; return rest; }) }));
  assert.deepEqual(kaal(met), kaal(zonder));
  for (const s of met.sporten) {
    assert.deepEqual(standVan(s.mechanismen), { stand: s.stand, waarom: s.waarom }, s.id);
    for (const m of s.mechanismen.filter(x => x.ketenEigen)) {
      assert.equal(m.lokaal, false, m.doel + ' is keten-eigen en draait hier');
      assert.equal(L.graadVan(m), m.graad, m.doel);
    }
  }
  assert.equal(zonder.telling.ketenEigen, 0);
  assert.equal(zonder.telling.alleenKeten, met.telling.alleenKetenTotaal);
  assert.equal(zonder.telling.vermeldingenKetenEigen, 0);
  assert.equal(zonder.telling.vermeldingenAlleenKeten, met.telling.vermeldingenAlleenKetenTotaal);
  assert.equal(zonder.telling.alleenKetenGewoneRonde, met.telling.alleenKetenGewoneRonde,
    'classificatie verlaagt ook het strengere totaal niet');
  assert.equal(zonder.telling.vermeldingenAlleenKetenGewoneRonde, met.telling.vermeldingenAlleenKetenGewoneRonde);
  assert.equal(zonder.telling.alleenKetenGewoneRondeLokaliseerbaar - met.telling.alleenKetenGewoneRondeLokaliseerbaar, met.telling.ketenEigen);
  const { alleenKetenLokaliseerbaar, ketenEigen, vermeldingenAlleenKetenLokaliseerbaar, vermeldingenKetenEigen,
    alleenKetenGewoneRondeLokaliseerbaar, vermeldingenAlleenKetenGewoneRondeLokaliseerbaar, ...rest } = met.telling;
  const { alleenKetenLokaliseerbaar: a, ketenEigen: k, vermeldingenAlleenKetenLokaliseerbaar: v, vermeldingenKetenEigen: ve,
    alleenKetenGewoneRondeLokaliseerbaar: g, vermeldingenAlleenKetenGewoneRondeLokaliseerbaar: vg, ...restZonder } = zonder.telling;
  assert.deepEqual(rest, restZonder, 'de splitsing raakt een ander getal');
});

/* ELK KETEN-EIGEN DOEL BEWIJST ZIJN KLASSE, nagerekend uit het plan en de
   werkstromen met eigen, grovere regels dan die van scripts/lib/ketenklasse.js.
   Wat deze toets nagaat, per klasse, voor elke rij van het doel (de weggevallen
   tweelingen erbij), en niets meer:
     - geheim: de rij krijgt een `secrets.*` of het token onder een naam die de
       regel van het doel in ZONDER_GEHEIM noemt, en de code die daar het
       anker is, staat letterlijk in de bron;
     - vorige-run: de opdracht of de omgeving noemt inputs.ci_run of een
       andere inputs.*_run (een run, geen commit of hash);
     - platform: de job draait op een letterlijke macos-runner, een vorm van
       het doel in ZONDER_MACOS past op de opdracht, en de code die daar het
       anker is, staat letterlijk in de bron;
     - productie: de rij krijgt vars.RTG_LIVE_URL mee als RTG_LIVE_URL, geeft
       "$RTG_LIVE_URL" door, en de job draait alleen als die variabele er is;
     - runner: de stap geeft wat `find` in duurmetingen aan .toetsduur vindt
       door, na een download van toetsduur-* naar duurmetingen in dezelfde job,
       en een andere job uploadt een .toetsduur als toetsduur-*;
     - wie erft, noemt zijn producenten, en die zijn keten-eigen met dezelfde
       klasse; zijn rij leest van de stap van zo'n producent.
   Wat deze toets NIET nagaat: dat de code van het doel met die invoer doet wat
   de klasse zegt (zonder het geheim niet kan, het adres meet, de paden leest).
   Dat dragen de ankers in de code (ketenklasse.js) en de toets op de levende
   restlijst hieronder; deze toets leest alleen hun aanwezigheid. */
test('elk keten-eigen doel bewijst zijn klasse uit zijn rijen, los nagerekend', () => {
  const uit = meet();
  /* Het plan zoals meet() het leest (ketenPlan op het profiel, met de
     weggevallen rijen van het hele plan): een mock op ci.plan ziet twee
     plannen, de volledige ronde en die van de keten-laag van de Slotsuite. */
  const BL = require('../scripts/bewijsladder');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const rijen = BL.ketenPlan(LAGEN, BL.referentieprofiel(LAGEN));
  const eigen = new Map(uit.sporten.flatMap(s => s.mechanismen).filter(m => m.ketenEigen).map(m => [m.doel, m]));
  assert.ok(eigen.size > 0);
  const werkstromen = WH.werkstromen();
  const doc = g => werkstromen.find(w => w.bestand === g.werkstroom).doc;
  const stappen = (d, job) => (d.jobs[job] || {}).steps || [];
  const expr = g => [g.opdracht].concat(Object.values(g.env || {})).join(' ');
  const bron = f => require('../scripts/lib/bron').zonderCommentaar(fsH.readFileSync(pathH.join(__dirname, '..', f), 'utf8'));
  const gezien = new Set();
  for (const [doel, m] of eigen) {
    assert.ok(Object.keys(KK.KLASSEN).includes(m.ketenEigen.klasse), doel + ' draagt een klasse buiten de verzameling');
    const erft = m.ketenEigen.producent || [];
    for (const d of erft) assert.equal((eigen.get(d) || { ketenEigen: {} }).ketenEigen.klasse, m.ketenEigen.klasse, doel + ' erft van ' + d);
    const van = rijen.filter(r => r.doel === doel).concat((rijen.weggevallen || []).filter(r => r.doel === doel));
    assert.ok(van.length, doel + ' heeft geen rij in de keten');
    assert.deepEqual(van.filter(r => ['draait', 'gedekt', 'dubbel'].includes(r.stand)).map(r => r.gat.regel), [], doel + ' draait hier');
    assert.deepEqual(new Set(m.ketenEigen.rijen.map(x => x.rij + ' ' + x.opdracht)), new Set(van.map(r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.gat.opdracht)), doel);
    assert.ok(m.ketenEigen.rijen.every(x => typeof x.bewijs === 'string' && x.bewijs.length > 20), doel + ' heeft een rij zonder bewijs');
    for (const r of van) {
      const g = r.gat, waar = doel + ' ' + g.werkstroom + ':' + g.regel, d = doc(g), job = d.jobs[g.job];
      const stapVan = p => rijen.filter(x => x.gat.werkstroom === g.werkstroom && x.gat.job === g.job && x.gat.regel === p.regel).map(x => x.doel);
      if (erft.length) {
        assert.ok((g.producenten || []).some(p => stapVan(p).some(x => erft.includes(x))), waar + ' erft, maar leest van geen producent');
        gezien.add('erft');
        continue;
      }
      const k = m.ketenEigen.klasse;
      gezien.add(k);
      if (k === 'geheim') {
        const regel = KK.ZONDER_GEHEIM[doel];
        assert.ok(regel, waar + ' heeft geen regel in ZONDER_GEHEIM');
        assert.match(String((g.env || {})[regel.naam]), /\$\{\{\s*(?:secrets\.\w+|github\.token)\s*\}\}/, waar);
        for (const b of regel.bron) assert.ok(bron(b.bestand).includes(b.tekst), waar + ': ' + b.bestand);
      } else if (k === 'vorige-run') assert.match(expr(g), /\$\{\{\s*inputs\.\w+_run\s*\}\}/, waar);
      else if (k === 'platform') {
        assert.match(String(job['runs-on']), /^macos-/, waar);
        const regel = (KK.ZONDER_MACOS[doel] || []).find(v => v.opdracht.test(g.opdracht));
        assert.ok(regel, waar + ' heeft geen regel in ZONDER_MACOS voor deze vorm');
        for (const b of regel.bron) assert.ok(bron(b.bestand).includes(b.tekst), waar + ': ' + b.bestand);
      }
      else if (k === 'productie') {
        assert.equal((g.env || {}).RTG_LIVE_URL, '${{ vars.RTG_LIVE_URL }}', waar);
        assert.ok(g.opdracht.includes('"$RTG_LIVE_URL"'), waar);
        assert.match(String(job.if), /vars\.RTG_LIVE_URL != ''/, waar);
      } else {
        assert.equal(k, 'runner', waar);
        const i = stappen(d, g.job).findIndex(s => s.__regel === g.regel);
        assert.ok(i >= 0 && /\$\(find duurmetingen -name \.toetsduur -type f \| sed 's\/\^\/--\w+ \/'/.test(stappen(d, g.job)[i].run), waar);
        assert.ok(stappen(d, g.job).slice(0, i).some(s => /download-artifact/.test(s.uses || '') && s.with && s.with.pattern === 'toetsduur-*' && s.with.path === 'duurmetingen'), waar);
        assert.ok(Object.entries(d.jobs).some(([id, j]) => id !== g.job && (j.steps || []).some(s => /upload-artifact/.test(s.uses || '') && s.with &&
          String(s.with.name).startsWith('toetsduur-') && s.with.path === '.toetsduur')), waar);
      }
    }
  }
  /* Elke klasse en de erfregel hebben hier een doel: anders rekent deze toets
     een tak na die op de echte data niets ziet, en belooft hij meer dan hij
     nagaat. */
  assert.deepEqual([...gezien].sort(), Object.keys(KK.KLASSEN).concat(['erft']).sort());
});

/* DE WEGGEVALLEN TWEELING TELT MEE (tegenkeuring D3 ronde 1). Valt een rij als
   tweeling uit het plan (scripts/ci-lokaal.js: dezelfde opdracht in een andere
   job), dan draait hij in de keten toch. Bewijst hij geen klasse, dan is het
   doel lokaliseerbaar. Zonder die rijen in de deling werd zo'n doel keten-eigen
   en daalde alleenKeten zonder reden; op de echte data heeft geen keten-eigen
   doel een weggevallen rij, dus alleen een tweeling erbij laat het zien. */
test('een keten-eigen doel met een lokaliseerbare weggevallen tweeling, telt in alleenKeten', t => {
  const echt = ci.plan;
  const doel = 'scripts/outputcollect.js';
  const uit = meet();
  const van = u => u.sporten.flatMap(s => s.mechanismen).find(m => m.doel === doel);
  assert.equal(van(uit).ketenEigen.klasse, 'vorige-run');
  t.mock.method(ci, 'plan', function (o) {
    const rijen = echt.call(this, o);
    /* De weggevallen rijen komen uit het hele plan (bewijsladder.js ketenPlan). */
    if (!o.alle) return rijen;
    const r = rijen.find(x => x.doel === doel);
    /* Dezelfde opdracht in een andere job, zonder de invoer die een andere run
       noemt. Het plan zet `weggevallen` alleen-lezen, zoals scripts/ci-lokaal.js. */
    const uit = rijen.slice();
    Object.defineProperty(uit, 'weggevallen', { value: (rijen.weggevallen || []).concat([{ gat: Object.assign({}, r.gat, { job: 'tweeling', env: {} }),
      sleutel: r.sleutel, stand: 'weggevallen', naam: r.naam, doel }]) });
    return uit;
  });
  const met = meet();
  t.mock.restoreAll();
  assert.equal(van(met).lokaal, false);
  assert.equal(van(met).ketenEigen, undefined, JSON.stringify(van(met).ketenEigen));
  assert.equal(met.telling.alleenKetenLokaliseerbaar, uit.telling.alleenKetenLokaliseerbaar + 1);
  assert.equal(met.telling.alleenKeten, uit.telling.alleenKeten);
  assert.equal(met.telling.ketenEigen, uit.telling.ketenEigen - 1);
  assert.equal(met.telling.alleenKetenTotaal, uit.telling.alleenKetenTotaal);
});

/* DE RESTLIJST LEEFT: elk doel erop staat op de ladder, draait hier niet, en
   is keten-eigen met de klasse van zijn regel. Een regel voor een doel dat hier
   ging draaien, dat zijn bewijs in de code verloor of uit de keten verdween,
   is dood en laat deze toets zakken. */
test('de restlijst is levend: elk doel erop is keten-eigen met zijn klasse, en zijn code draagt het bewijs', () => {
  const uit = meet();
  const mechanismen = uit.sporten.flatMap(s => s.mechanismen);
  for (const [doel, regel] of Object.entries(KK.RESTLIJST)) {
    const m = mechanismen.find(x => x.doel === doel);
    assert.ok(m, doel + ' staat niet meer op de ladder');
    assert.equal(m.lokaal, false, doel + ' draait hier');
    assert.equal((m.ketenEigen || {}).klasse, regel.klasse, doel + ': ' + JSON.stringify(m.ketenEigen));
    assert.equal(m.ketenEigen.waarom, regel.waarom);
    assert.equal(KK.bronOntbreekt(regel, require('node:path').join(__dirname, '..')), null, doel);
  }
});

/* EEN ANDERE VORM HIER VERANDERT DE AARD NIET, DE VORM VAN DE RIJ WEL
   (tegenkeuring D3 ronde 2). Draait de Slotsuite de sonde hier tegen een lokale
   server, dan is dat een ander experiment (BEWIJSMACHINE.md par. 6a): de live
   productie meet hij hier nog steeds niet. Hier stond dat het doel dan in
   alleenKeten viel (+2, met de triage), maar alleen voor een stap van de
   Slotsuite: test/sonde-bewaking.test.js doet hetzelfde in haar testlaag, en
   dat zag de regel niet. D3 noemt een trigger, een rij van de keten die hier
   draait. Nu blijft de klasse staan, met de vorm erbij in `andereVorm`; draait
   een laag de sonde in de vorm van zijn rij (het merk), dan draait hij hier en
   telt hij in geen van beide. De som volgt.
   EN WIE ZIJN BESTAND LEEST, VALT MEE (tegenkeuring D3 ronde 1). De triage leest
   sonde.json en tls-bewijs.json uit dezelfde stap; elk bestand dat hij leest,
   moet van een keten-eigen doel komen. */
test('een keten-eigen doel dat de Slotsuite in een andere vorm draait, blijft keten-eigen; in de vorm van zijn rij niet', () => {
  const echt = require('../scripts/slotsuite.js').LAGEN;
  const uit = meet();
  const met = stap => meet({ lagen: echt.concat([{ id: 'proef', naam: 'PROEF', hard: true, stappen: [stap] }]) });
  const van = doel => u => u.sporten.flatMap(s => s.mechanismen).find(m => m.doel === doel);
  const sonde = van('scripts/sonde.js'), triage = van('scripts/triage.js');
  assert.equal(sonde(uit).ketenEigen.klasse, 'productie');
  assert.equal(sonde(uit).ketenEigen.andereVorm, undefined);
  assert.ok(triage(uit).ketenEigen, 'de triage is keten-eigen');
  const anders = met(['sonde hier', [process.execPath, ['scripts/sonde.js', 'http://127.0.0.1:3000']]]);
  assert.equal(sonde(anders).lokaal, false);
  assert.deepEqual(sonde(anders).andereVorm.map(x => x.rij), ['live-monitor.yml:47']);
  assert.equal(sonde(anders).ketenEigen.klasse, 'productie');
  assert.deepEqual(sonde(anders).ketenEigen.rijen, sonde(uit).ketenEigen.rijen);
  assert.match(sonde(anders).ketenEigen.andereVorm, /^de Slotsuite draait het doel hier in een andere vorm: een ander experiment/);
  assert.equal(triage(anders).ketenEigen.klasse, 'productie', 'de triage leest wat de sonde van de productie schrijft, en dat blijft zo');
  for (const k of ['alleenKeten', 'ketenEigen', 'alleenKetenTotaal', 'vermeldingenAlleenKeten', 'vermeldingenKetenEigen'])
    assert.equal(anders.telling[k], uit.telling[k], k);
  const zelfde = met(['sonde in zijn vorm', [process.execPath, ['scripts/sonde.js', '"$RTG_LIVE_URL"']],
    { keten: { werkstroom: 'live-monitor.yml', regel: 47, doel: 'scripts/sonde.js' } }]);
  assert.equal(sonde(zelfde).lokaal, true);
  assert.equal(sonde(zelfde).ketenEigen, undefined);
  assert.equal(triage(zelfde).ketenEigen, undefined, 'de triage leest sonde.json van een doel dat hier draait');
  assert.equal(zelfde.telling.alleenKetenLokaliseerbaar, uit.telling.alleenKetenLokaliseerbaar + 1);
  assert.equal(zelfde.telling.alleenKeten, uit.telling.alleenKeten - 1);
  assert.equal(zelfde.telling.ketenEigen, uit.telling.ketenEigen - 2);
});

/* DE GRENS TELT NIETS MET DE HAND. Hier stond "zeven van die mechanismen lezen
   een artefact uit een andere job en kunnen lokaal per definitie niet draaien".
   Op deze tak (20 december 2026) hadden zes van de 23 er een rij met een
   artefact, en een artefact sluit lokaal niet uit: de dekkingsvloer, de dekking
   en de attributie lezen er in de keten een en draaien lokaal in dezelfde vorm
   in de Slotsuite. Een getal in een zin veroudert zonder dat iemand het ziet;
   wat telt, staat in de telling, en de reden per rij in het plan. */
test('de grens noemt geen getal met de hand, en geen reden die het plan weerspreekt', t => {
  const echt = ci.plan;
  let rijen = null;
  t.mock.method(ci, 'plan', function (o) { rijen = echt.call(this, o); return rijen; });
  const uit = meet();
  assert.doesNotMatch(uit.grens, /\b(?:een|twee|drie|vier|vijf|zes|zeven|acht|negen|tien|elf|twaalf|\d+) van (?:die|de) mechanismen\b/i,
    'de grens telt met de hand; dat getal staat niet in de telling en veroudert ongezien');
  const lokaal = new Set(uit.sporten.flatMap(s => s.mechanismen).filter(m => m.lokaal).map(m => m.doel));
  const artefactEnLokaal = rijen.filter(r => r.stand === 'niet-lokaal' && (r.oordeel || {}).soortReden === 'artefact' && lokaal.has(r.doel));
  assert.ok(artefactEnLokaal.length, 'geen lokaal mechanisme met een artefactrij in de keten; herzie dan deze toets');
  assert.doesNotMatch(uit.grens, /per definitie/, 'de grens noemt iets onmogelijk wat hier draait: ' +
    [...new Set(artefactEnLokaal.map(r => r.doel))].join(', '));
  assert.match(uit.grens, /ci-lokaal\.js --lijst --alle/, 'de grens zegt niet waar de reden per rij staat');
});

/* DE TWEE LEZINGEN STAAN IN HET REGISTER (tegenkeuring D3 ronde 3). De grens
   noemde de erfregel en de grond INVOER als vaste regels; dat het lezingen van
   deze tak zijn en geen besluit van de eigenaar, en wat ze kosten, stond alleen
   in KEURING.md par. 7 en in de kop van scripts/lib/ketenklasse.js. De prijs is
   een meting met mutanten en staat er met een datum; de telling ernaast mag
   niet ongezien van de telling van de meter afwijken, en dat geldt voor beide
   getallen. */
/* DE MAAT IS EEN BESLUIT VAN DE EIGENAAR (21 december 2026, 's avonds). De
   grens legde drie lijnen voor (zonder --alle, --alle zonder de herspeelde
   jobs, --alle met), en zei dat de eigenaar nog moest kiezen. Hij koos de
   volledige lokale ronde. Nu zegt de grens dat, en ook wat het NIET betekent:
   wat alleen onder --alle draait, draait niet in de Slotsuite. Het strengere
   getal staat ernaast en is dat van de meter, en elke tekst die nog een keuze
   voorlegt, D4 anders uitlegt of zegt dat de Slotsuite de jobreplays draait,
   is weg. */
test('de grens zegt de maat van de eigenaar, met het strengere getal van de meter ernaast, en legt niets meer voor', () => {
  const uit = meet();
  const t = uit.telling;
  assert.match(uit.grens, /DE MAAT VAN LOKAAL is een besluit van de eigenaar \(21 december 2026, 's avonds, via meerkeuze: "Volledige lokale ronde"\)/);
  assert.ok(uit.grens.includes('`' + L.VOLLEDIGE_RONDE.join(' ') + '` het op het referentieprofiel draait'), 'de grens noemt de opdracht van het besluit');
  assert.match(uit.grens, /zoals de optie het noemde: ongeveer 2,5 uur/);
  assert.match(uit.grens, /zo staat het in D4: de herspeelde jobs tellen als lokaal en draaien nooit in de gewone ronde/);
  assert.match(uit.grens, /draait NIET in de Slotsuite maar in die volledige lokale ronde: de keten-laag van de Slotsuite draait scripts\/ci-lokaal\.js zonder --alle en met de grens van elke andere stap \(90 minuten\), zoals op main/);
  const getal = /hier is alleenKeten (\d+), en als alleen de keten-stap van de Slotsuite telde, was het (\d+) \(`alleenKetenGewoneRonde`; vermeldingen (\d+) en (\d+)\)/.exec(uit.grens);
  assert.ok(getal, 'de grens noemt niet beide getallen');
  assert.deepEqual(getal.slice(1).map(Number), [t.alleenKeten, t.alleenKetenGewoneRonde, t.vermeldingenAlleenKeten, t.vermeldingenAlleenKetenGewoneRonde]);
  /* En voor de sporten (naherstel 1 van de maat, tegenkeuring, eerlijkheid). */
  const sport = /Voor de sporten ook: hier staan er (\d+) en zijn er (\d+) een stap weg, en als alleen de keten-stap van de Slotsuite telde, stonden er (\d+) en waren er (\d+) een stap weg \(`staatGewoneRonde` en `stapGewoneRonde`; per sport `standGewoneRonde`\)/.exec(uit.grens);
  assert.ok(sport, 'de grens noemt de stand van de sporten niet op beide maten');
  assert.deepEqual(sport.slice(1).map(Number), [t.staat, t.stap, t.staatGewoneRonde, t.stapGewoneRonde]);
  const alleenVol = uit.sporten.filter(s => s.stand === 'staat' && s.standGewoneRonde !== 'staat').map(s => s.id);
  assert.ok(uit.grens.includes(alleenVol.length ? 'Alleen door de volledige lokale ronde staan: ' + alleenVol.join(', ') + '.' : 'Geen sport staat alleen door de volledige lokale ronde.'),
    'de grens noemt niet welke sporten alleen door de volledige ronde staan: ' + alleenVol.join(', '));
  assert.match(uit.grens, /Afgewezen: "Alleen wat de Slotsuite draait" en "Slotsuite draait --alle mee"/);
  for (const weg of [/drie lijnen/i, /\(a\) zoals nu/, /lezing A/, /D4 gaat terug/, /D4 blijft staan/, /tot hij beslist/, /de eigenaar kiest/i, /buiten-de-ronde/,
    /telt hier als keten/, /rondeGrens/, /86 uur/, /Slotsuite draait de (?:herspeelde jobs|jobreplay)/i, /geen besluit van de eigenaar legt vast/])
    assert.doesNotMatch(uit.grens, weg, 'de grens zegt nog ' + weg);
  /* Wat de grens over D4 zegt, is wat het plan doet: de herspeelde jobs draaien in de
     volledige ronde, en de keten-stap van de Slotsuite speelt er geen. */
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const profiel = L.referentieprofiel(LAGEN);
  const vol = L.ketenPlan(LAGEN, profiel);
  assert.ok(vol.some(r => r.replay && r.stand === 'draait'), 'de volledige ronde speelt de herspeelde jobs');
  assert.ok(L.gewoneRondePlan(LAGEN, profiel, vol).filter(r => r.replay).every(r => r.stand !== 'draait'), 'de Slotsuite speelt er geen (D4)');
  /* De oude prijs bevatte de meetronde, die ook onder --alle niet meer draait. */
  assert.doesNotMatch(uit.grens, /140 minuten per ronde erbij/);
  const meetronde = vol.filter(r => r.doel === 'scripts/meetronde.js');
  assert.ok(meetronde.length && meetronde.every(r => r.stand !== 'draait'), 'de meetronde draait onder --alle niet');
  assert.match(uit.grens, /waarvan 84 de meetronde, die ook onder --alle niet meer draait/);
});

/* WAT "ZOALS OP MAIN" DEKT (naherstel 2 van de maat, tegenkeuring,
   eerlijkheid). Bij de keten-laag stond op vier plekken "zoals op main", en
   KEURING.md las alsof main `--eis-schoon` draait. Op main (10561c4c) draait
   de laag kaal scripts/ci-lokaal.js, zonder eisen, en die ci-lokaal kent geen
   --eis-schoon. Wat de eigenaar vastlegde, is alleen: geen --alle en de grens
   van elke andere stap. Nu zegt elke plek precies dat deel, en erbij dat de
   laag verder strenger is dan op main: --eis-schoon, de eisen van haar rijen,
   en webkit, waarmee het referentieprofiel groeide. */
test('bij de keten-laag dekt "zoals op main" alleen zonder --alle en de gewone grens, en de laag is verder strenger', () => {
  const fs = require('fs'), path = require('path');
  const plat = s => s.replace(/\s+/g, ' ');
  const tekst = fs.readFileSync(path.join(__dirname, '..', 'KEURING.md'), 'utf8');
  const par7 = plat(tekst.slice(tekst.indexOf('\n## 7. '), tekst.indexOf('\n## 8. ')));
  const ladder = plat(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'bewijsladder.js'), 'utf8'));
  const kopRonde = ladder.slice(ladder.indexOf('/* DE MAAT VAN LOKAAL'), ladder.indexOf('const VOLLEDIGE_RONDE'));
  const slot = plat(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'slotsuite.js'), 'utf8'));
  const kopLaag = slot.slice(slot.indexOf('/* WAT DE KETEN-LAAG EIST'), slot.indexOf("{ id: 'keten'"));
  const grens = plat(meet().grens);
  for (const [naam, x, hash] of [['KEURING.md par. 7', par7, true], ['de kop bij VOLLEDIGE_RONDE', kopRonde], ['de kop bij de keten-laag', kopLaag, true], ['de grens', grens]]) {
    assert.ok(x.length > 200, naam + ' niet gevonden');
    assert.match(x, /zonder `?--alle`? en met de grens van elke andere stap \(90 minuten\), zoals op main/i, naam + ': wat "zoals op main" dekt');
    const verder = x.indexOf('strenger dan op main');
    assert.ok(verder >= 0, naam + ' zegt niet dat de laag verder strenger is dan op main');
    for (const w of ['--eis-schoon', 'webkit', 'referentieprofiel'].concat(hash ? ['22c680545'] : []))
      assert.ok(x.slice(verder, verder + 700).includes(w), naam + ' noemt ' + w + ' niet bij wat strenger is');
    assert.doesNotMatch(x, /--eis-schoon`? zonder `?--alle`?, met de grens van elke andere stap, zoals op main/, naam + ' leest alsof main --eis-schoon draait');
    assert.doesNotMatch(x, /zonder --alle, zoals op main/, naam);
  }
  /* Wat de tekst over de laag zegt, is wat de laag doet. */
  const keten = require('../scripts/slotsuite').LAGEN.find(l => l.id === 'keten');
  assert.deepEqual(keten.stappen.map(s => s[1][1]), [['scripts/ci-lokaal.js', '--eis-schoon']]);
  assert.ok(keten.eist.includes('webkit') && L.referentieprofiel(require('../scripts/slotsuite').LAGEN).includes('webkit'), 'de laag eist webkit, en dus het profiel');
});

test('de grens zegt dat de erfregel en de grond INVOER lezingen zijn, met wat ze kosten', () => {
  const uit = meet();
  assert.match(uit.grens, /De erfregel \(triage\) en de grond INVOER \(native-release attest en verify\) zijn lezingen van deze tak en geen besluit van de eigenaar/);
  /* Een download van een andere run: de werkstromen van DEZE boom, niet die van die run (naherstel 1, tegenkeuring). */
  assert.match(uit.grens, /in de werkstromen van deze boom van een build op macOS komt; welke versie van de werkstroom die andere run draaide, is lokaal niet na te gaan/);
  assert.match(uit.grens, /donortotaal lag boven de bestaande grens21/);
  assert.match(uit.grens, /geen normverbetering en geen uitgevoerde proef/);
  assert.equal(uit.telling.alleenKeten, uit.telling.alleenKetenLokaliseerbaar + uit.telling.ketenEigen);

});

/* DE EINDKOP IN KEURING.md PAR. 7 IS DIE VAN DE METER (integratie, 22
   december 2026). Herstel A schreef in par. 7 "Gemeten op de eindkop van deze
   tak: `alleenKeten` 22", met `deelsLokaalRijen` 49 en de zin dat de ratel
   `bewijsDeelsLokaalRijen` op de eindmeting hoort. De bouwer zette er twee
   stappen achter (de storm van ronde.yml#beproeving en webkit in de
   keten-laag), en die zin bleef staan: samen noemde par. 7 een eindkop die
   het niet meer was, en de registerronde leest daar het getal van de ratel.
   De kop van scripts/lib/ketenklasse.js zei hetzelfde over de prijs ("Dat is
   ook de prijs op de maat"). De grens houdt de toets hierboven bij de meter;
   par. 7 nu ook: precies een alinea noemt de eindkop, met de getallen van de
   meter, de ratel op zijn deelsLokaalRijen en de prijs bij zijn alleenKeten.
   De kop van ketenklasse.js noemt geen prijs van nu, maar wijst naar de grens. */
test('KEURING bewaart donorhistorie zonder die als actuele gezamenlijke meting te presenteren', () => {
  const tekst = require('fs').readFileSync(require('path').join(__dirname, '..', 'KEURING.md'), 'utf8');
  assert.match(tekst, /eerdere donorverkenningen hieronder blijven historisch bewijs/);
  assert.match(tekst, /volledige noemer en grens \*\*21\*\*/);
  assert.match(tekst, /kandidaatgebonden runbewijs blijven uitvoering en uitkomst onbekend/);
  assert.doesNotMatch(tekst, /(?:Gemeten op de|De) eindkop van deze tak/);
  assert.match(tekst, /Historische donorverkenning op8033d8d/);
});

/* ============================================================================
   DE BEWIJSGRAAD VAN EEN SPORT -- de zwakste premisse, niet de sterkste.

   Op 15 september 2026 stond de sport `geraakt` op `staat` omdat TWEE van zijn
   vier mechanismen een gestempeld register achterlaten. Maar `attributie.js`
   schrijft naar een artefact van vijf dagen en `impactbereik.js` draait nergens.
   De stand nam de sterkste premisse, en zo leest een sport als gesloten terwijl
   zijn bewijs niet gedragen wordt.

   Een conclusie is nooit harder dan haar zachtste premisse. En de graden zijn de
   VIER die dit huis al heeft (BESTUUR.md par. 3) -- geen vijfde woordenlijst.
   ========================================================================== */
const L = require('../scripts/bewijsladder');

test('de graden zijn de vier van het huis, in deze volgorde', () => {
  assert.deepEqual(L.GRADEN, ['onbekend', 'vermoed', 'gemeten', 'bewezen']);
});

test('de graad van een mechanisme komt uit zijn feiten en uit niets anders', () => {
  assert.equal(L.graadVan({ register: null, stempel: null, lokaal: false, keten: [] }), 'onbekend',
    'alleen wie NERGENS draait, vertelt ons niets');
  assert.equal(L.graadVan({ register: 'X.json', stempel: null, lokaal: true, keten: ['ci.yml'] }), 'vermoed',
    'een register zonder stempel hoort bij geen enkele commit');
  assert.equal(L.graadVan({ register: 'X.json', stempel: true, lokaal: false, keten: ['ci.yml'] }), 'gemeten',
    'gestempeld maar maar aan een kant');
  assert.equal(L.graadVan({ register: 'X.json', stempel: true, lokaal: true, keten: ['ci.yml'] }), 'bewezen');
});

/* DE FOUT DIE DEZE METER ZELF BIJNA MAAKTE. De eerste versie gaf `onbekend` aan
   elk mechanisme zonder register, en toen heette tien van de twaalf sporten
   `onbekend`. Maar scripts/check.js schrijft geen JSON en geeft wel degelijk een
   oordeel via zijn exitcode. Een poort met een uitspraak gelijkstellen aan een
   poort die nergens draait, is meten wat je niet bedoelt. */
test('een poort die draait maar geen register schrijft is vermoed, niet onbekend', () => {
  assert.equal(L.graadVan({ register: null, stempel: null, lokaal: false, keten: ['ci.yml'] }), 'vermoed');
  assert.equal(L.graadVan({ register: null, stempel: null, lokaal: true, keten: [] }), 'vermoed');
});

/* DIT IS DE TOETS DIE ERTOE DOET. Drie sterke mechanismen en een zwakke geven
   samen de ZWAKKE graad -- zou hij de sterkste nemen, dan leest de sport als
   gesloten terwijl een van zijn premissen niets draagt. */
test('een sport draagt de graad van zijn ZWAKSTE mechanisme', () => {
  const sterk = { doel: 'a.js', register: 'A.json', stempel: true, lokaal: true, keten: ['ci.yml'] };
  const zwak = { doel: 'zwak.js', register: 'Z.json', stempel: null, lokaal: true, keten: ['ci.yml'] };
  const uit = L.graadSport([sterk, sterk, sterk, zwak]);
  assert.equal(uit.graad, 'vermoed');
  assert.match(uit.graadWaarom, /zwak\.js/, 'en hij noemt welke premisse de zwakste is');
});

test('zonder mechanisme is de graad onbekend, niet bewezen', () => {
  assert.equal(L.graadSport([]).graad, 'onbekend');
});

/* De sport waar dit allemaal om begon, tegen de ECHTE meting. */
test('de sport `geraakt` draagt vandaag niet meer dan `vermoed`', () => {
  const u = L.meet();
  const g = u.sporten.find((s) => s.id === 'geraakt');
  assert.ok(g, 'de sport bestaat');
  assert.ok(L.GRADEN.indexOf(g.graad) <= L.GRADEN.indexOf('gemeten'),
    'zolang attributie.js zijn uitslag niet draagt, kan deze sport niet bewezen zijn -- graad nu: ' + g.graad);
});

/* ==========================================================================
   HERSTELRONDE 6: DE WEGGEVALLEN RIJ, DE INRICHTING OP REGEL, EN DE MUTANTEN
   DIE DE TEGENKEURING LIET STAAN.
   ========================================================================== */
const fsH = require('node:fs');
const osH = require('node:os');
const pathH = require('node:path');
const WH = require('../scripts/lib/werkstroom');
const ciH = require('../scripts/ci-lokaal');
const zonderPeiling = () => ({ er: true });
function metMap(bestanden, f) {
  const map = fsH.mkdtempSync(pathH.join(osH.tmpdir(), 'rtg-ladderfixture-'));
  try {
    for (const [naam, regels] of Object.entries(bestanden)) fsH.writeFileSync(pathH.join(map, naam), regels.join('\n') + '\n');
    return f(map);
  } finally { fsH.rmSync(map, { recursive: true, force: true }); }
}
const nietVan = (map, doel) => {
  const rijen = ciH.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: zonderPeiling });
  return L.lokaalNietVan(doel, true, rijen, new Set(), null, WH.werkstromen(map), new Map()).map(x => [x.rij, x.soortReden]);
};

/* Een stap met dezelfde sleutel als een eerdere viel uit het plan, en stond
   dan nergens: niet in lokaalNiet, en welke van twee jobs bleef, hing af van
   de volgorde in de YAML (ronde.yml:702; een job zonder npm ci voor of na een
   job met). */
test('een weggevallen rij staat in lokaalNiet, en de volgorde van de jobs verandert dat niet', () => {
  const met = ['  met:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v6', '        with:', '          fetch-depth: 0',
    '      - uses: actions/setup-node@v6', '      - run: npm ci', '      - run: node scripts/wetten.js --controle'];
  const zonder = ['  zonder:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v6', '        with:', '          fetch-depth: 0',
    '      - run: node scripts/wetten.js --controle'];
  const kop = ['on:', '  pull_request:', 'jobs:'];
  const regelVan = (regels, job) => regels.indexOf('      - run: node scripts/wetten.js --controle', regels.indexOf('  ' + job + ':')) + 1;
  for (const volgorde of [[met, zonder], [zonder, met]]) {
    const regels = kop.concat(...volgorde);
    const uit = metMap({ 'w.yml': regels }, map => nietVan(map, 'scripts/wetten.js'));
    assert.deepEqual(uit, [['w.yml:' + regelVan(regels, 'zonder'), 'jobinrichting']], volgorde[0][0]);
  }
  /* Twee keer dezelfde opdracht in een job, met een waarde van de keten: de
     tweede viel weg, en ontbrak dan. */
  const lees = '      - run: node scripts/wetten.js --lees "$GITHUB_WORKSPACE/journaal.log"';
  const twee = kop.concat(['  twee:', '    runs-on: ubuntu-latest', '    steps:', lees, '      - run: node scripts/check.js', lees]);
  assert.deepEqual(metMap({ 'w.yml': twee }, map => nietVan(map, 'scripts/wetten.js')), [['w.yml:7', 'ketenwaarde'], ['w.yml:9', 'ketenwaarde']]);
});

/* DEZELFDE OPDRACHT OP EEN ANDERE NODE IS GEEN TWEELING (herstelronde 7). De
   sleutel en de inrichting van een rij droegen de bouw en de diepte van de
   checkout, niet wat de job verder vraagt. Een job met setup-node 22 en een
   met de node van .nvmrc, elk met `node scripts/wetten.js --controle`: de
   tweede viel weg. Stond de job met 22 eerst, dan was wetten.js hier nergens
   lokaal (de rij van .nvmrc viel weg naast een rij die hier niet draait);
   stond hij als tweede, dan viel hij weg naast een draaiende tweeling en
   stond de rij op node 22 nergens. De volgorde van de YAML besliste. */
test('dezelfde opdracht op een andere node valt niet weg, en de volgorde van de jobs verandert niets', () => {
  const job = (naam, node) => ['  ' + naam + ':', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v6', '        with:', '          fetch-depth: 0',
    '      - uses: actions/setup-node@v6', '        with:', '          ' + node, '      - run: npm ci', '      - run: node scripts/wetten.js --controle'];
  const nvmrc = job('nvmrc', "node-version-file: '.nvmrc'"), andere = job('andere', "node-version: '22'");
  const kop = ['on:', '  pull_request:', 'jobs:'];
  const regelVan = (regels, naam) => regels.indexOf('      - run: node scripts/wetten.js --controle', regels.indexOf('  ' + naam + ':')) + 1;
  const peil = v => v === 'node:22' ? { er: false, hoe: 'node 22 valt buiten het profiel' } : { er: true };
  for (const volgorde of [[nvmrc, andere], [andere, nvmrc]]) {
    const regels = kop.concat(...volgorde);
    metMap({ 'w.yml': regels }, map => {
      const rijen = ciH.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: peil });
      const stand = Object.fromEntries(rijen.filter(r => r.doel === 'scripts/wetten.js').map(r => [r.gat.job, r.stand]));
      assert.deepEqual(stand, { nvmrc: 'draait', andere: 'voorziening' }, volgorde[0][0]);
      assert.deepEqual(rijen.weggevallen, [], volgorde[0][0]);
      assert.deepEqual(L.lokaalNietVan('scripts/wetten.js', true, rijen, new Set(), null, WH.werkstromen(map), new Map()).map(x => [x.rij, x.soortReden]),
        [['w.yml:' + regelVan(regels, 'andere'), 'voorziening']], volgorde[0][0]);
    });
  }
});

/* DE WEGGEVALLEN RIJ, VAN BEIDE KANTEN (herstelronde 7, tegenkeuring). De
   tak die een weggevallen rij met zijn EIGEN oordeel in lokaalNiet zet, en de
   tak die hem erin zet omdat zijn tweeling hier niet draait, konden allebei
   weg zonder dat een toets zakte: in de fixture van ronde 6 gaven ze dezelfde
   reden. Hier verschillen ze. Twee jobs draaien `node scripts/samenhang.js`;
   in `maakt` maakt een shellstap eerst DEKKING-LCOV.info, dat samenhang
   leest (soort `producent`), in `leest` niet. Dezelfde werkstroom, opdracht,
   omgeving en inrichting: de tweede valt weg. */
const samenhangJob = (naam, maakt, ingericht) => ['  ' + naam + ':', '    runs-on: ubuntu-latest', '    steps:',
  '      - uses: actions/checkout@v6', '        with:', '          fetch-depth: 0']
  .concat(ingericht ? ['      - uses: actions/setup-node@v6', '        with:', "          node-version-file: '.nvmrc'", '      - run: npm ci'] : [])
  .concat(maakt ? ['      - run: cat delen/*.info > DEKKING-LCOV.info'] : [], ['      - run: node scripts/samenhang.js']);
const samenhangRegel = (regels, naam) => regels.indexOf('      - run: node scripts/samenhang.js', regels.indexOf('  ' + naam + ':')) + 1;
test('een weggevallen rij: zijn eigen oordeel telt, en een tweeling die hier niet draait, dekt hem niet', () => {
  const kop = ['on:', '  pull_request:', 'jobs:'];
  for (const eerst of ['maakt', 'leest']) {
    const jobs = { maakt: samenhangJob('maakt', true, true), leest: samenhangJob('leest', false, true) };
    const regels = kop.concat(jobs[eerst], jobs[eerst === 'maakt' ? 'leest' : 'maakt']);
    const maakt = 'w.yml:' + samenhangRegel(regels, 'maakt'), leest = 'w.yml:' + samenhangRegel(regels, 'leest');
    metMap({ 'w.yml': regels }, map => {
      const rijen = ciH.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: zonderPeiling });
      assert.equal(rijen.weggevallen.length, 1, eerst);
      const uit = L.lokaalNietVan('scripts/samenhang.js', true, rijen, new Set(), null, WH.werkstromen(map), new Map()).map(x => [x.rij, x.soortReden]);
      /* Eerst `maakt`: die rij blijft en draait hier niet, dus de opdracht
         draait hier nergens, en `leest` staat er met de reden van zijn
         tweeling. Eerst `leest`: die draait, en `maakt` valt weg met zijn
         eigen oordeel; dat hij dezelfde opdracht is als een rij die hier
         draait, maakt hem niet lokaal. */
      assert.deepEqual(uit, eerst === 'maakt' ? [[maakt, 'producent'], [leest, 'producent']] : [[maakt, 'producent']], eerst);
    });
  }
});

/* En de tweeling die alleen in de vorm van een laag draait (het merk): dan
   draait de weggevallen rij in die vorm mee, en gaat hij door de toetsen van
   checkout, inrichting en runnersluiting met zijn eigen job. Zonder die regel
   (gelijkOok) bleef hij daar buiten. */
test('een weggevallen rij naast een tweeling met het merk van een laag gaat mee in de toetsen van zijn eigen job', () => {
  const kop = ['on:', '  pull_request:', 'jobs:'];
  const regels = kop.concat(samenhangJob('maakt', true, false), samenhangJob('leest', false, false));
  const maakt = 'w.yml:' + samenhangRegel(regels, 'maakt'), leest = 'w.yml:' + samenhangRegel(regels, 'leest');
  metMap({ 'w.yml': regels }, map => {
    const rijen = ciH.plan({ map, alle: true, gedekt: new Set(), register: false, voorziening: zonderPeiling });
    assert.equal(rijen.weggevallen.length, 1);
    const uit = L.lokaalNietVan('scripts/samenhang.js', true, rijen, new Set([maakt + ' scripts/samenhang.js']), null, WH.werkstromen(map), new Map());
    assert.deepEqual(uit.map(x => [x.rij, x.soortReden]), [[maakt, 'jobinrichting'], [leest, 'jobinrichting']]);
  });
});

/* De runnersluiting een keer per regel van de YAML: de benen van een matrix
   zijn dezelfde rij. */
test('de runnersluiting staat een keer per regel, ook met twee benen', () => {
  const been = b => ({ doel: 'scripts/x.js', stand: 'draait', gat: { werkstroom: 'w.yml', job: 'j', regel: 7, stap: 's',
    opdracht: 'node scripts/x.js --been ' + b, runnerSluiting: [{ bestand: 'scripts/lib/y.js', naam: 'CI' }] } });
  assert.deepEqual(L.lokaalNietVan('scripts/x.js', true, [been('a'), been('b')], new Set(), null, [], new Map()).map(x => [x.rij, x.soortReden]),
    [['w.yml:7', 'runnersluiting']]);
});

/* Het merk van een laag hoort bij een stap die het doel van de rij ook DRAAIT.
   Een stap met een merk en een ander script (een omhulsel, een voorbereiding)
   zet de rij niet in de vorm van de keten, en wat hij laadt, is niet wat de
   rij laadt. */
test('het merk en zijn sluiting tellen alleen voor een stap die het doel draait', () => {
  const merk = (args, sluiting) => [args[0], ['node', args], { keten: { werkstroom: 'w.yml', regel: 3, doel: 'scripts/a.js', sluiting } }];
  const lagen = [{ id: 'x', hard: true, stappen: [merk(['scripts/a.js', '--x'], [{ bestand: 'p.js', naam: 'CI' }]),
    merk(['scripts/b.js'], [{ bestand: 'q.js', naam: 'GITHUB_SHA' }])] }];
  assert.deepEqual([...L.merkSluitingVan(lagen)], [['w.yml:3 scripts/a.js', [{ bestand: 'p.js', naam: 'CI' }]]]);
  assert.deepEqual([...L.gelijkvormVan(lagen)], ['w.yml:3 scripts/a.js']);
  const alleenOmhulsel = [{ id: 'y', hard: true, stappen: [lagen[0].stappen[1]] }];
  assert.deepEqual([...L.merkSluitingVan(alleenOmhulsel)], []);
  assert.deepEqual([...L.gelijkvormVan(alleenOmhulsel)], []);
  /* Een zachte laag dekt niets, ook niet met het merk (naherstel 2). */
  const zacht = [Object.assign({}, lagen[0], { hard: false })];
  assert.deepEqual([...L.merkSluitingVan(zacht)], []);
  assert.deepEqual([...L.gelijkvormVan(zacht)], []);
});

/* De stap van een rij op zijn regel, exact. Een regel die geen stap begint,
   heeft geen stap: dan telt er niets als ervoor, ook niet de stappen voor
   de eerstvolgende stap. */
test('inrichtingMist: een regel die geen stap begint, vindt de volgende stap niet', () => {
  const yml = ['on:', '  pull_request:', 'jobs:', '  j:', '    runs-on: ubuntu-latest', '    steps:',
    '      - uses: actions/setup-node@v6', '        with:', "          node-version-file: '.nvmrc'",
    '      - run: npm ci', '      - run: node scripts/wetten.js --controle'].join('\n') + '\n';
  const stromen = [{ bestand: 'w.yml', doc: WH.ontleed(yml) }];
  const rij = WH.poortenVan('w.yml', yml).find(g => g.opdracht === 'node scripts/wetten.js --controle');
  assert.deepEqual(L.inrichtingMist(rij, stromen), [], 'op zijn eigen regel: setup-node en npm ci staan ervoor');
  const tussen = WH.ontleed(yml).jobs.j.steps[0].__regel + 1;
  assert.deepEqual(L.inrichtingMist(Object.assign({}, rij, { regel: tussen }), stromen).length, 2, 'regel ' + tussen + ' begint geen stap');
});

/* `git diff` IS EEN MECHANISME (herstelronde 7). Commit 4c5e6785 maakte de
   rij `git diff --exit-code` van ci.yml (job norm) los een tautologie en zei
   dat die rij bij geen mechanisme hoort. Hij hoort bij `git diff` in de sport
   snel, en dat mechanisme telt lokaal alleen omdat de volledige lokale ronde
   (--alle) de hele job herspeelt (eigenaarsbesluit D4). De keten-laag van de
   Slotsuite draait zonder --alle (D4: nooit in de gewone ronde) en speelt hem
   niet; in het strengere getal telt git diff dus als keten. Valt de replay of
   --alle weg, dan moet deze toets dat zeggen, en niet de ladder stil. */
test('het mechanisme git diff telt lokaal alleen door de herspeelde job norm onder --alle', t => {
  const vanDoel = uit => uit.sporten.flatMap(s => s.mechanismen.map(x => Object.assign({ sport: s.id }, x))).filter(x => x.doel === 'git diff');
  const m = vanDoel(L.meet());
  assert.deepEqual(m.map(x => [x.sport, x.lokaal, (x.lokaalNiet || []).length]), [['snel', true, 0]], 'de volledige lokale ronde speelt de job norm');
  const rijen = ciH.plan({ alle: true, register: false, voorziening: zonderPeiling }).filter(r => r.doel === 'git diff');
  assert.deepEqual(rijen.map(r => [r.gat.werkstroom + ' / ' + r.gat.job, r.stand, r.replay && r.replay.reeks]), [['ci.yml / norm', 'draait', 'ci.yml#norm']]);
  const los = ciH.plan({ alle: true, replay: false, register: false, voorziening: zonderPeiling }).filter(r => r.doel === 'git diff');
  assert.deepEqual(los.map(r => [r.stand, r.oordeel.soortReden]), [['niet-lokaal', 'tautologie']], 'los is het een tautologie');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const gewoon = L.gewoneRondePlan(LAGEN, L.referentieprofiel(LAGEN)).filter(r => r.doel === 'git diff');
  assert.deepEqual(gewoon.map(r => [r.stand, r.soortReden || r.oordeel.soortReden, !!r.replay]), [['niet-lokaal', 'tautologie', false]],
    'de keten-laag van de Slotsuite speelt hem niet (D4), en los is hij een tautologie');
  /* Zonder de replay telt hij als keten, ook in de volledige ronde. */
  const echt = ciH.plan;
  t.mock.method(ciH, 'plan', function (o) { return echt.call(this, Object.assign({}, o, { replay: false })); });
  assert.deepEqual(vanDoel(L.meet()).map(x => [x.sport, x.lokaal]), [['snel', false]], 'zonder de herspeelde job is git diff keten');
});

/* DE MAAT VAN LOKAAL (eigenaarsbesluit van 21 december 2026, 's avonds, via
   meerkeuze: "Volledige lokale ronde"). Een mechanisme telt als lokaal als
   scripts/ci-lokaal.js --alle het op het referentieprofiel draait, of de
   Slotsuite het dekt. Twee toetsen, en niet een gelijkheid meer: de eerste
   tekende het plan uit de keten-stap van de Slotsuite, en dat was een andere
   maat dan de eigenaar koos.
     (a) wat de ladder als lokaal telt (draait, gedekt of dubbel), is rij voor
         rij het plan van VOLLEDIGE_RONDE op het referentieprofiel, met wat
         ci-lokaal zelf met die vlaggen plant (--json), en geen vlag van de
         Slotsuite verandert dat;
     (b) de keten-stap van de Slotsuite is scripts/ci-lokaal.js ZONDER --alle,
         met de grens van elke andere stap, zoals op main (daar zonder
         --eis-schoon). */
test('(a) wat de ladder als lokaal telt, is rij voor rij het plan van de volledige lokale ronde op het referentieprofiel', () => {
  const L = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  assert.deepEqual([...L.VOLLEDIGE_RONDE], ['scripts/ci-lokaal.js', '--eis-schoon', '--alle'], 'de opdracht van het besluit');
  assert.ok(Object.isFrozen(L.VOLLEDIGE_RONDE), 'een plek, en niemand schuift er een vlag bij');
  const args = L.VOLLEDIGE_RONDE.slice(1);
  assert.deepEqual(ci.planOpties(args), { alle: true }, 'het plan van --alle; --eis-schoon verandert alleen de uitslag');
  const profiel = L.referentieprofiel(LAGEN);
  const basis = { register: false, gedekt: ci.gewoneRonde(LAGEN), voorziening: L.profielOordeel(profiel) };
  const plek = r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.sleutel + ' ' + r.stand;
  const ronde = ci.plan(Object.assign(ci.planOpties(args), basis));
  const ladder = L.ketenPlan(LAGEN, profiel);
  assert.deepEqual(ladder.map(plek), ronde.map(plek), 'rij voor rij, met de stand');
  const LOKAAL = ['draait', 'gedekt', 'dubbel'];
  assert.ok(ladder.some(r => r.replay && r.stand === 'draait'), 'de herspeelde jobs draaien in de volledige ronde (D4)');
  assert.ok(!ladder.some(r => r.soortReden === 'buiten-de-ronde'), 'geen rij heet buiten de ronde: dit plan IS de ronde');
  const r = spawnSync(process.execPath, ['scripts/ci-lokaal.js', ...args, '--json'], { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  assert.equal(r.status, 0, r.stderr);
  const naam = x => x.werkstroom + ':' + x.regel + ' ' + x.naam;
  assert.deepEqual(ladder.map(x => x.gat.werkstroom + ':' + x.gat.regel + ' ' + x.naam).sort(), JSON.parse(r.stdout).poorten.map(naam).sort(),
    'het plan van de ladder heeft de rijen van ci-lokaal zelf met deze vlaggen');

  /* Geen vlag van de keten-stap van de Slotsuite verandert wat de ladder lokaal
     telt: met --alle, zonder, als zachte laag of zonder die laag. Wat de
     Slotsuite dekt, komt uit haar harde lagen, en die blijven gelijk. */
  const metArgs = (a, hard) => LAGEN.map(l => l.id !== 'keten' ? l
    : Object.assign({}, l, { hard, stappen: l.stappen.map(s => [s[0], [s[1][0], ['scripts/ci-lokaal.js', ...a]].concat(s[1].slice(2))]) }));
  const lokaalVan = lagen => L.ketenPlan(lagen, profiel).filter(x => LOKAAL.includes(x.stand)).map(plek);
  const echt = lokaalVan(LAGEN);
  for (const [naam, lagen] of [['met --alle', metArgs(['--eis-schoon', '--alle'], true)], ['zonder --eis-schoon', metArgs([], true)],
    ['zacht', metArgs(['--eis-schoon'], false)], ['zonder keten-laag', LAGEN.filter(l => l.id !== 'keten')]])
    assert.deepEqual(lokaalVan(lagen), echt, naam);
  /* De meter ook niet; wat een harde laag eist, blijft (het profiel), alleen de vlaggen verschillen. */
  const lokaalIn = u => u.sporten.flatMap(s => s.mechanismen).filter(m => m.lokaal).map(m => m.doel).sort();
  const kop = L.meet();
  for (const a of [['--eis-schoon', '--alle'], []]) {
    const m = L.meet({ lagen: metArgs(a, true) });
    assert.deepEqual(lokaalIn(m), lokaalIn(kop), 'de meter met ' + (a.join(' ') || 'geen vlag'));
    assert.deepEqual([m.telling.alleenKeten, m.telling.ketenEigen], [kop.telling.alleenKeten, kop.telling.ketenEigen]);
  }
});

test('(b) de keten-stap van de Slotsuite is scripts/ci-lokaal.js zonder --alle, met de grens van elke andere stap', () => {
  const S = require('../scripts/slotsuite');
  const stappen = S.LAGEN.filter(l => l.hard).flatMap(l => (l.stappen || []).map(s => [l.id, s]))
    .filter(([, s]) => ((s[1] && s[1][1]) || []).some(a => typeof a === 'string' && /ci-lokaal\.js$/.test(a)));
  assert.equal(stappen.length, 1, 'een harde stap draait de lokale keten');
  const [laag, stap] = stappen[0];
  assert.equal(laag, 'keten');
  assert.deepEqual(stap[1], [process.execPath, ['scripts/ci-lokaal.js', '--eis-schoon']],
    'zonder --alle, en zonder omgeving, werkmap of eigen grens: zoals op main (daar zonder --eis-schoon)');
  assert.deepEqual(stap[1][1], [...S.KETENSTAP], 'de stap is KETENSTAP');
  assert.ok(!S.LAGEN.some(l => (l.stappen || []).some(s => ((s[1] && s[1][1]) || []).includes('--alle'))), 'geen laag draait --alle');
  assert.ok(!S.LAGEN.find(l => l.id === 'keten').grens, 'de keten-laag heeft geen eigen grens');
  assert.equal(require('../scripts/ci-lokaal').planOpties(stap[1][1].slice(1)).alle, undefined, 'het plan van de gewone ronde');
});

/* HET STRENGERE GETAL: ALLEEN DE KETEN-STAP VAN DE SLOTSUITE (tegenkeuring van
   naherstel 1, nu gewoneRondePlan). Op de echte Slotsuite is er een harde stap
   met de lokale keten en geen zachte; hier met een plan in de hand: een zachte
   laag die ci-lokaal draait (zakt hij, dan blijft de ronde groen) telt niet,
   en een rij die alleen in het hele plan staat, telt als keten, ook als hij
   daar `dubbel` is. ketenPlan leest geen van die vlaggen. */
test('gewoneRondePlan volgt alleen een harde stap, en wat alleen onder --alle staat (ook dubbel) telt daar als keten', t => {
  const L = require('../scripts/bewijsladder');
  const rij = (stand, regel) => ({ doel: 'scripts/check.js', stand, sleutel: 'K', gat: { werkstroom: 'x.yml', regel } });
  t.mock.method(require('../scripts/ci-lokaal'), 'plan', o => o.alle ? [rij('draait', 1), rij('dubbel', 2), rij('gedekt', 3), rij('draait', 4)] : [rij('draait', 1)]);
  const keten = (hard, ...args) => ({ id: hard ? 'keten' : 'zacht', naam: 'K', hard, stappen: [['de poorten', [process.execPath, ['scripts/ci-lokaal.js', '--eis-schoon', ...args]]]] });
  const standen = lagen => L.gewoneRondePlan(lagen, []).map(r => r.gat.regel + ' ' + r.stand + (r.soortReden ? ' ' + r.soortReden : ''));
  const gewoon = ['1 draait', '2 niet-lokaal buiten-de-ronde', '3 gedekt', '4 niet-lokaal buiten-de-ronde'];
  const vol = ['1 draait', '2 dubbel', '3 gedekt', '4 draait'];
  assert.deepEqual(standen([keten(true)]), gewoon, 'de harde stap zonder --alle');
  assert.deepEqual(standen([keten(true, '--alle')]), vol, 'de harde stap met --alle');
  assert.deepEqual(standen([keten(true), keten(false, '--alle')]), gewoon, 'een zachte stap met --alle ernaast verandert niets');
  const zacht = L.gewoneRondePlan([keten(false, '--alle')], []);
  assert.deepEqual(zacht.map(r => r.gat.regel + ' ' + r.stand), ['1 niet-lokaal', '2 niet-lokaal', '3 gedekt', '4 niet-lokaal'], 'alleen een zachte stap: niets draait');
  assert.match(zacht[0].waarom, /geen harde laag/);
  assert.throws(() => L.gewoneRondePlan([keten(true), keten(true, '--alle')], []), /meer dan een harde stap/, 'twee harde stappen: welke telt, zegt de ladder niet');
  /* De ladder zelf: het hele plan, met welke keten-laag ook. */
  for (const lagen of [[keten(true)], [keten(false, '--alle')], []])
    assert.deepEqual(L.ketenPlan(lagen, []).map(r => r.gat.regel + ' ' + r.stand), vol);
  /* Een vlag die het plan anders maakt dan de ladder tekent, weigert, ook in de keten-stap. */
  for (const vlag of ['--alleen=x', '--zonder=x', '--snel', '--alles', '--json'])
    assert.throws(() => L.gewoneRondePlan([keten(true, vlag)], []), /tekent de bewijsladder niet na/, vlag);
});

/* HET STRENGERE GETAL STAAT IN DE TELLING (A2), uit dezelfde meting. Hier
   onafhankelijk nagerekend: met een plan waarin het hele plan zelf de ronde van
   de keten-stap is (een rij die alleen onder --alle staat, niet-lokaal), is
   alleenKeten van de meter wat alleenKetenGewoneRonde zonder die nabootsing
   zegt. En met een keten-stap met --alle (de Slotsuite zou de volledige ronde
   draaien) zijn de twee getallen gelijk. */
test('alleenKetenGewoneRonde is wat alleenKeten zou zijn als alleen de keten-stap van de Slotsuite telde', t => {
  const L = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const uit = L.meet();
  const tel = uit.telling;
  assert.ok(tel.alleenKetenGewoneRonde >= tel.alleenKeten, 'strenger is nooit lager');
  assert.ok(tel.alleenKetenGewoneRonde > tel.alleenKeten, 'herzie deze toets: de Slotsuite draait nu alles wat de volledige ronde draait');
  const echt = ci.plan;
  const sleutel = r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.sleutel;
  t.mock.method(ci, 'plan', function (o) {
    if (!o || !o.alle) return echt.call(this, o);
    const alles = echt.call(this, o);
    const ronde = new Map(echt.call(this, Object.assign({}, o, { alle: false })).map(r => [sleutel(r), r]));
    const uit = alles.map(r => ronde.get(sleutel(r)) || (['draait', 'dubbel'].includes(r.stand)
      ? Object.assign(Object.create(Object.getPrototypeOf(r)), r, { stand: 'niet-lokaal', soortReden: 'buiten-de-ronde' }) : r));
    uit.weggevallen = alles.weggevallen;
    return uit;
  });
  const na = L.meet();
  t.mock.restoreAll();
  assert.deepEqual([na.telling.alleenKeten, na.telling.vermeldingenAlleenKeten], [tel.alleenKetenGewoneRonde, tel.vermeldingenAlleenKetenGewoneRonde]);
  assert.deepEqual([na.telling.alleenKetenGewoneRonde, na.telling.vermeldingenAlleenKetenGewoneRonde], [tel.alleenKetenGewoneRonde, tel.vermeldingenAlleenKetenGewoneRonde]);
  /* DE SPORTEN OOK (naherstel 1 van de maat, tegenkeuring, eerlijkheid). Per
     sport `standGewoneRonde` en in de telling staatGewoneRonde en
     stapGewoneRonde: de stand die de nabootsing geeft. Zonder dit las `staat`
     in het register als "de Slotsuite bewijst deze sport", ook voor een sport
     die alleen staat door rijen die alleen onder --alle draaien. */
  assert.deepEqual(na.sporten.map(s => [s.id, s.stand]), uit.sporten.map(s => [s.id, s.standGewoneRonde]), 'de stand per sport als alleen de keten-stap telde');
  assert.deepEqual([na.telling.staat, na.telling.stap, na.telling.jaren], [tel.staatGewoneRonde, tel.stapGewoneRonde, tel.jaren]);
  assert.ok(tel.staatGewoneRonde <= tel.staat, 'strenger staat er nooit meer');
  /* PER MECHANISME OOK (naherstel 2 van de maat, tegenkeuring, eerlijkheid).
     `lokaalGewoneRonde` is wat `lokaal` in de nabootsing is. Zonder dit stond
     een mechanisme dat alleen onder --alle draait, in het register en de
     tabel kaal als "beide", en dat leest als "de Slotsuite draait dit". */
  const per = (u, veld) => u.sporten.flatMap(s => s.mechanismen.map(m => s.id + ' ' + m.doel + ' ' + m[veld]));
  assert.deepEqual(per(uit, 'lokaalGewoneRonde'), per(na, 'lokaal'), 'per mechanisme: lokaal als alleen de keten-stap telde');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const metAlle = LAGEN.map(l => l.id !== 'keten' ? l
    : Object.assign({}, l, { stappen: l.stappen.map(s => [s[0], [s[1][0], [...L.VOLLEDIGE_RONDE]].concat(s[1].slice(2))]) }));
  const volUit = L.meet({ lagen: metAlle });
  const vol = volUit.telling;
  assert.deepEqual([vol.alleenKetenGewoneRonde, vol.vermeldingenAlleenKetenGewoneRonde], [tel.alleenKeten, tel.vermeldingenAlleenKeten]);
  assert.deepEqual([vol.alleenKeten, vol.ketenEigen], [tel.alleenKeten, tel.ketenEigen], 'de keten-laag verandert de maat niet');
  assert.deepEqual(volUit.sporten.map(s => [s.id, s.standGewoneRonde]), uit.sporten.map(s => [s.id, s.stand]));
  assert.deepEqual([vol.staatGewoneRonde, vol.stapGewoneRonde], [tel.staat, tel.stap]);
  assert.deepEqual(per(volUit, 'lokaalGewoneRonde'), per(uit, 'lokaal'), 'met --alle in de keten-stap per mechanisme gelijk');
});

/* DE TABEL ZEGT HET PER MECHANISME (naherstel 2 van de maat, tegenkeuring,
   eerlijkheid). Het register en de tabel per sport zeiden wat alleen door de
   volledige ronde staat; per mechanisme niet: negentien mechanismen die de
   Slotsuite niet draait, stonden er als "beide", zes zonder enige lokaalNiet
   (git diff, activering, verstrengeling, wekkers, tredeproef, zaakwig). Nu
   draagt elk mechanisme `lokaalGewoneRonde` uit dezelfde meting, en zegt de
   tabel bij elk lokaal mechanisme zonder dat veld dat het alleen in de
   volledige lokale ronde draait en niet in de Slotsuite. */
test('de tabel zegt bij elk mechanisme dat alleen in de volledige lokale ronde draait, dat de Slotsuite het niet draait', () => {
  const L = require('../scripts/bewijsladder');
  assert.equal(typeof L.etiketVan, 'function', 'de tabel leidt het etiket per mechanisme af');
  const uit = L.meet();
  const ms = uit.sporten.flatMap(s => s.mechanismen);
  assert.ok(ms.every(m => typeof m.lokaalGewoneRonde === 'boolean'), 'elk mechanisme draagt lokaalGewoneRonde');
  assert.ok(ms.every(m => m.lokaal || !m.lokaalGewoneRonde), 'wat de keten-stap draait, draait ook in de volledige ronde');
  const alleenVol = m => m.lokaal && m.keten.length > 0 && !m.lokaalGewoneRonde;
  const ZIN = 'alleen in de volledige lokale ronde en niet in de Slotsuite';
  assert.ok(ms.some(alleenVol), 'herzie deze toets: de Slotsuite draait nu elk lokaal mechanisme');
  for (const m of ms) assert.equal(L.etiketVan(m).includes(ZIN), alleenVol(m), m.doel + ': ' + L.etiketVan(m));
  assert.ok(L.etiketVan(ms.find(m => m.doel === 'git diff')).startsWith('gepland: beide, ' + ZIN), 'git diff, zonder lokaalNiet');
  /* Elke tak van etiketVan op een fixture (slotherstel, tegenkeuring 3, code,
     mutant BE1). De echte gegevens kennen geen herleid mechanisme dat alleen in
     de volledige ronde draait: de keten-stap draait de deltapoort en het
     normverval ook. Zonder de zin in die tak bleef de toets dus groen, en
     stond er dan "beide, lokaal alleen in de ...-vorm" bij een mechanisme dat
     de Slotsuite niet draait. */
  const proef = extra => L.etiketVan(Object.assign({ doel: 'scripts/x.js', keten: ['x.yml'], lokaal: true, lokaalGewoneRonde: false }, extra));
  const herleiding = [{ vorm: 'workflow_dispatch' }, { vorm: 'schedule' }, { vorm: 'workflow_dispatch' }];
  assert.equal(proef({ herleiding, alleenHerleid: true }), 'beide, ' + ZIN + ', lokaal alleen in de workflow_dispatch, schedule-vorm');
  assert.equal(proef({ herleiding, alleenHerleid: false }), 'beide, ' + ZIN + ', lokaal ook in de workflow_dispatch, schedule-vorm');
  assert.equal(proef({ herleiding, alleenHerleid: true, lokaalGewoneRonde: true }), 'beide, lokaal alleen in de workflow_dispatch, schedule-vorm');
  assert.equal(proef({ lokaalNiet: [{}, {}], herleiding }), 'beide, ' + ZIN + ', lokaal DEELS (2 stap(pen) alleen in de keten)');
  assert.equal(proef({ lokaalNiet: [{}], lokaalGewoneRonde: true }), 'beide, lokaal DEELS (1 stap(pen) alleen in de keten)');
  assert.equal(proef({}), 'beide, ' + ZIN);
  assert.equal(proef({ lokaalGewoneRonde: true }), 'beide');
  assert.equal(proef({ lokaal: false }), 'ALLEEN DE KETEN');
  assert.equal(proef({ lokaal: false, ketenEigen: { klasse: 'geheim' } }), 'alleen de keten, keten-eigen (geheim)');
  assert.equal(proef({ keten: [], lokaalGewoneRonde: true }), 'alleen lokaal');
  const r = require('node:child_process').spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const regels = r.stdout.replace(/\x1b\[\d+m/g, '').split('\n');
  assert.equal(regels.filter(x => x.includes(ZIN)).length, ms.filter(alleenVol).length, 'de tabel toont het etiket bij elke vermelding');
  for (const m of ms.filter(alleenVol))
    assert.ok(regels.some(x => x.includes(' ' + m.doel.replace(/^scripts\//, '')) && x.includes(L.etiketVan(m))), m.doel + ' in de tabel');
});

/* WAT EEN EXIT 0 VAN DE VOLLEDIGE RONDE NIET BEWIJST (naherstel 1 van de maat,
   tegenkeuring, eerlijkheid). KEURING.md par. 7 en de kop bij VOLLEDIGE_RONDE
   zeiden dat met --eis-schoon "een rij uit het plan die niet liep" de ronde
   laat zakken. Dat geldt alleen voor een rij die bij de start hier zou
   draaien. Een rij die de ladder op het referentieprofiel als `draait` telt,
   maar waarvoor hier een voorziening ontbreekt, blijft NIET GEDRAAID, en de
   ronde eindigt ONBEWEZEN met exit 0: de volledige ronde peilt het profiel
   niet, zoals de keten-laag van de Slotsuite (laagMist) dat wel doet. Dat
   raakt precies de twee WebKit-rijen die op deze tak lokaal werden, en die
   hier nooit gedraaid zijn. Hier: het gedrag zelf, en dat par. 7 en de kop
   het zeggen. En "ongeveer 2,5 uur" is het etiket van de keuze en geen
   gemeten duur: overal waar het staat, staat het zo. */
test('de volledige ronde zakt niet op een voorziening die hier ontbreekt, en par. 7, de kop en de grens zeggen dat', async t => {
  const fs = require('fs'), path = require('path'), os = require('os');
  const L = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const LAGEN = require('../scripts/slotsuite').LAGEN;
  const webkit = L.ketenPlan(LAGEN, L.referentieprofiel(LAGEN))
    .filter(r => ['test/kantoordeur.e2e.js', 'test/mobile-content.e2e.js'].includes(r.doel) && r.stand === 'draait');
  assert.deepEqual(webkit.map(r => r.gat.werkstroom + ':' + r.gat.job + ':' + r.doel).sort(),
    ['desktop-standard.yml:all-screens:test/mobile-content.e2e.js', 'desktop-standard.yml:webkit-kernroutes:test/kantoordeur.e2e.js'],
    'op het referentieprofiel draaien de twee WebKit-rijen');
  /* Een machine zonder webkit: dezelfde rijen, bij de start `voorziening`. */
  const hier = webkit.map(r => Object.assign(Object.create(Object.getPrototypeOf(r)), r, { stand: 'voorziening', waarom: 'webkit ontbreekt hier' }));
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-volle-ronde-'));
  const repo = path.join(map, 'repo');
  fs.mkdirSync(repo);
  const git = args => require('node:child_process').execFileSync('git', args, {
    cwd: repo, env: require('../scripts/lib/stempel').gitOmgeving(), stdio: 'pipe'
  });
  git(['init', '-q']);
  git(['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture']);
  const bronpoort = async root => ({ kandidaat: require('../scripts/lib/pr-voorbereiding').kandidaat(root) });
  const regels = [];
  let code;
  t.mock.method(console, 'log', (...a) => { regels.push(a.join(' ')); });
  try {
    code = await ci.ronde({ wortel: repo, bronpoort, argv: [process.execPath, ...L.VOLLEDIGE_RONDE], rijen: hier, extern: [], register: path.join(map, 'register.json'), hostslot: path.join(map, 'host.lock'),
      log: () => {}, draai: () => { throw new Error('in deze ronde draait niets'); } });
  } finally {
    t.mock.restoreAll();
    fs.rmSync(map, { recursive: true, force: true });
  }
  assert.equal(code, 0, 'de volledige ronde zakt hier op een ontbrekende voorziening: pas par. 7 en de kop bij VOLLEDIGE_RONDE aan');
  assert.ok(regels.some(r => /OORDEEL.*ONBEWEZEN/.test(r)), 'de ronde zegt ONBEWEZEN');
  const tekst = fs.readFileSync(path.join(__dirname, '..', 'KEURING.md'), 'utf8');
  const par7 = tekst.slice(tekst.indexOf('\n## 7. '), tekst.indexOf('\n## 8. ')).replace(/\s+/g, ' ');
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'bewijsladder.js'), 'utf8').replace(/\s+/g, ' ');
  const kop = bron.slice(bron.indexOf('/* DE MAAT VAN LOKAAL'), bron.indexOf('const VOLLEDIGE_RONDE'));
  for (const [naam, x] of [['KEURING.md par. 7', par7], ['de kop bij VOLLEDIGE_RONDE', kop]]) {
    assert.doesNotMatch(x, /een rij uit het plan die niet liep/, naam + ' zegt dat elke rij uit het plan die niet liep de ronde laat zakken');
    assert.match(x, /een rij die bij de start op deze machine zou draaien en niet liep/, naam);
    assert.match(x, /blijft NIET GEDRAAID, en de ronde eindigt ONBEWEZEN met exit 0/, naam);
    assert.match(x, /De volledige ronde peilt het profiel niet, zoals de keten-laag van de Slotsuite dat wel doet \(`?laagMist`?\)/, naam);
  }
  assert.match(par7, /Op deze tak zijn die twee rijen nooit lokaal gedraaid/);
  const grens = meet().grens;
  assert.match(grens, /blijft NIET GEDRAAID, en de ronde eindigt ONBEWEZEN met exit 0/, 'de grens van het register');
  const slot = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'slotsuite.js'), 'utf8').replace(/\s+/g, ' ');
  for (const [naam, x] of [['KEURING.md par. 7', par7], ['scripts/bewijsladder.js', bron], ['scripts/slotsuite.js', slot], ['de grens', grens]]) {
    const n = (x.match(/2,5 uur/g) || []).length;
    assert.ok(n > 0, naam + ' noemt de keuze niet');
    assert.equal((x.match(/zoals de optie het noemde: ongeveer 2,5 uur/g) || []).length, n, naam + ' noemt 2,5 uur als duur, en die is niet gemeten');
  }
});

/* TWEE KOPPEN DIE MEER ZEIDEN DAN ER GELDT (slotherstel van de maat, 22
   december 2026; tegenkeuring 3). (a) De kop bij laagMist zegt dat een
   voorziening uit het profiel als lokaal telt omdat een ronde zonder haar niet
   kan slagen. Voor een rij die alleen onder --alle draait is dat niet de
   reden: de Slotsuite draait hem niet, en de volledige ronde eindigt zonder
   zo'n voorziening ONBEWEZEN met exit 0 (de toets hierboven). Dat hij telt,
   rust op het besluit over de maat. (b) De kop van de beproevingslaag zei
   "de grens is die van de keten". De grens van de job dekt in de keten de
   hele job, en hier alleen de storm: een bovengrens. KEURING.md par. 7 noemde
   de grens niet. Hier: dat de tekst er staat, en dat hij klopt met de laag. */
test('de kop bij laagMist en de grens van de storm zeggen wat voor rijen onder --alle en voor de job niet geldt', () => {
  const fs = require('fs'), path = require('path');
  const plat = s => s.replace(/\s+/g, ' ');
  const slot = plat(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'slotsuite.js'), 'utf8'));
  const kopMist = slot.slice(slot.indexOf('/* WAT EEN LAAG EIST'), slot.indexOf('function laagMist('));
  assert.ok(kopMist.length > 200, 'de kop bij laagMist niet gevonden');
  assert.match(kopMist, /Voor een rij die alleen onder --alle draait, geldt die reden niet: de Slotsuite draait hem niet, de volledige lokale ronde eindigt zonder zo'n voorziening ONBEWEZEN met exit 0/);
  assert.match(kopMist, /rust op het eigenaarsbesluit van 21 december 2026 over de maat van lokaal en niet op een ronde die zakt; het strengere getal staat ernaast in telling\.alleenKetenGewoneRonde/);
  const kopStorm = slot.slice(slot.indexOf('/* DE BEPROEVING IN DE VORM VAN DE KETEN'), slot.indexOf('const BEPROEVING = '));
  const tekst = fs.readFileSync(path.join(__dirname, '..', 'KEURING.md'), 'utf8');
  const par7 = plat(tekst.slice(tekst.indexOf('\n## 7. '), tekst.indexOf('\n## 8. ')));
  for (const [naam, x] of [['de kop van de beproevingslaag', kopStorm], ['KEURING.md par. 7', par7]]) {
    assert.ok(x.length > 200, naam + ' niet gevonden');
    assert.match(x, /De grens van de job is daarbij een bovengrens: in de keten dekt hij de hele job, met de checkout, setup-node, de binding en `?npm ci`? erbij, en hier krijgt de storm hem alleen/i, naam);
    assert.match(x, /Een storm die er net onder blijft, slaagt hier en kan de keten afbreken/, naam);
  }
  /* Wat de tekst zegt, is wat de laag doet: de grens van de job staat hier op
     de ene stap die de storm is, en in de job staan er stappen voor. Krijgt de
     storm in ronde.yml een eigen grens, herzie dan deze toets en de tekst. */
  const W = require('../scripts/lib/werkstroom');
  const job = W.ontleed(fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'ronde.yml'), 'utf8')).jobs.beproeving;
  const storm = job.steps.findIndex(s => s && typeof s.run === 'string' && /^npm run beproeving\b/.test(s.run.trim()));
  assert.ok(storm > 0 && job.steps[storm]['timeout-minutes'] === undefined, 'de storm heeft geen eigen grens en staat niet vooraan in de job');
  assert.ok(job.steps.slice(0, storm).some(s => s && typeof s.run === 'string' && s.run.trim() === 'npm ci'), 'npm ci telt in de keten mee in de grens van de job');
  const laag = require('../scripts/slotsuite').LAGEN.find(l => l.id === 'beproeving');
  assert.deepEqual(laag.stappen.map(s => [s[0], s[1][4]]), [['de storm', Number(job['timeout-minutes']) * 60000]], 'de grens van de job, hier op de storm alleen');
});

/* WAT PAR. 7 OVER DE GESCHIEDENIS VAN DE TAK ZEGT (slotherstel van de maat, 22
   december 2026; tegenkeuring 3, code en eerlijkheid). Twee dingen stonden
   alleen in commitberichten of in het besluit. Drie tussencommits staan rood
   op een eigen toets (d3aa5c0a8 zette de naam van de verwachte commit in de
   Slotsuite, f8418a36d haalde hem er weer uit): de geschiedenis wordt niet
   herschreven, dus par. 7 noemt ze, voor wie bisect. En de twee WebKit-rijen
   tellen lokaal zonder groene lokale run: de eigenaar besloot op 22 december
   dat de eis blijft en de run volgt. Of de drie commits in deze kloon staan,
   kijkt de toets niet na: een ondiepe checkout heeft ze niet. */
test('KEURING.md par. 7 noemt de drie rode tussencommits en het besluit over de WebKit-rijen', () => {
  const fs = require('fs'), path = require('path');
  const tekst = fs.readFileSync(path.join(__dirname, '..', 'KEURING.md'), 'utf8');
  const alineas = tekst.slice(tekst.indexOf('\n## 7. '), tekst.indexOf('\n## 8. ')).split(/\n\s*\n/).map(a => a.replace(/\s+/g, ' '));
  const rood = alineas.filter(a => /tussencommits van deze tak staan rood/.test(a));
  assert.equal(rood.length, 1, 'par. 7 noemt de rode tussencommits niet in precies een alinea');
  for (const c of ['d3aa5c0a8', '0d8e179ad', '559dc4bc8', 'f8418a36d'])
    assert.ok(rood[0].includes(c), 'de alinea noemt ' + c + ' niet');
  assert.match(rood[0], /zakt in `test\/beproeving-ci-bewijs\.test\.js` de toets "alleen scripts\/beproeving-ci-bewijs\.js leest RTG_BEPROEVING_EXPECTED_COMMIT"/);
  assert.match(rood[0], /De geschiedenis is niet herschreven: wie over die drie commits bisect, ziet daar een rode toets/);
  const webkit = alineas.filter(a => /Op deze tak zijn die twee rijen nooit lokaal gedraaid/.test(a));
  assert.equal(webkit.length, 1);
  assert.match(webkit[0], /De eigenaar heeft dat op 22 december 2026 zo besloten \(via meerkeuze, gekozen: "WebKit eisen, telling 19"\): de eis blijft, de twee WebKit-rijen hebben nog geen groene lokale run, en die run volgt op een machine met WebKit/);
  /* "Telling 19" is de naam van de keuze, geen stand van nu: die staat in de eindkop. De eis zelf staat in de laag. */
  assert.ok(require('../scripts/slotsuite').LAGEN.find(l => l.id === 'keten').eist.includes('webkit'), 'de eis blijft: de keten-laag eist webkit');
});

/* HET STRENGERE GETAL LEEST DE KLASSE EN DE WEGGEVALLEN RIJEN VAN DE GEWONE
   RONDE (naherstel 1 van de maat, tegenkeuring, code). Op de echte gegevens
   geven het hele plan en de gewone ronde voor elk doel buiten beide dezelfde
   klasse, en dan bleef de toets hierboven groen als de afleiding de klassen
   van het hele plan las (mutant L4), de rijen van het hele plan (L6) of de
   weggevallen rijen niet doorgaf (L9). Hier verschillen ze wel: de sonde
   krijgt een rij die alleen onder --alle draait (in het hele plan lokaal, in
   de gewone ronde blijft hij productie), en evidence-base een weggevallen
   tweeling zonder geheim (in beide plannen lokaliseerbaar). Dezelfde
   onafhankelijke nabootsing als hierboven moet dan hetzelfde zeggen. */
test('het strengere getal leest de klasse en de weggevallen rijen van de gewone ronde, en niet die van het hele plan', t => {
  const L = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const echt = ci.plan;
  const sleutel = r => r.gat.werkstroom + ':' + r.gat.regel + ' ' + r.sleutel;
  const kloon = (r, extra) => Object.assign(Object.create(Object.getPrototypeOf(r)), r, extra);
  /* Het hele plan met de twee verschillen; de gewone ronde blijft wat hij is. */
  const anders = function (o) {
    const alles = echt.call(this, o);
    const sonde = alles.find(r => r.doel === 'scripts/sonde.js');
    const geheim = alles.find(r => r.doel === 'scripts/evidence-base.js');
    assert.ok(sonde && geheim, 'de sonde en evidence-base hebben een rij in het plan');
    const uit = alles.concat(kloon(sonde, { stand: 'draait', sleutel: sonde.sleutel + ' alleen-onder-alle' }));
    uit.weggevallen = (alles.weggevallen || []).concat(kloon(geheim, { stand: 'niet-lokaal', gat: Object.assign({}, geheim.gat, { env: {}, geheim: false }) }));
    return uit;
  };
  t.mock.method(ci, 'plan', function (o) { return o && o.alle ? anders.call(this, o) : echt.call(this, o); });
  const tel = L.meet();
  const mech = doel => tel.sporten.flatMap(s => s.mechanismen).find(m => m.doel === doel);
  assert.equal(mech('scripts/sonde.js').lokaal, true, 'de opzet: de sonde draait in het hele plan');
  assert.equal(mech('scripts/evidence-base.js').ketenEigen, undefined, 'de opzet: de tweeling zonder geheim maakt evidence-base lokaliseerbaar');
  t.mock.restoreAll();
  t.mock.method(ci, 'plan', function (o) {
    if (!o || !o.alle) return echt.call(this, o);
    const alles = anders.call(this, o);
    const ronde = new Map(echt.call(this, Object.assign({}, o, { alle: false })).map(r => [sleutel(r), r]));
    const uit = alles.map(r => ronde.get(sleutel(r)) || (['draait', 'dubbel'].includes(r.stand) ? kloon(r, { stand: 'niet-lokaal', soortReden: 'buiten-de-ronde' }) : r));
    uit.weggevallen = alles.weggevallen;
    return uit;
  });
  const na = L.meet();
  t.mock.restoreAll();
  assert.equal(na.sporten.flatMap(s => s.mechanismen).find(m => m.doel === 'scripts/sonde.js').ketenEigen.klasse, 'productie', 'in de gewone ronde blijft de sonde productie');
  assert.deepEqual([tel.telling.alleenKetenGewoneRonde, tel.telling.vermeldingenAlleenKetenGewoneRonde], [na.telling.alleenKeten, na.telling.vermeldingenAlleenKeten]);
});

/* EEN ZACHTE LAAG TELT ALSOF HIJ ER NIET IS (naherstel 2, tegenkeuring). Zakt
   een stap van een zachte laag, dan blijft de ronde groen; wat hij draait,
   draait hier dus niet aantoonbaar. ketenPlan en het referentieprofiel lazen
   alleen harde lagen, maar slotsuiteDoelen, gelijkvormVan, merkSluitingVan,
   kwalificatieRoute en ci-lokaal gewoneRonde (de bron van `gedekt`) elke laag:
   werd een laag met stappen zacht, dan bleven zijn doelen lokaal tellen. Latent,
   want vandaag is elke laag met stappen hard, maar open falen. Hier wordt elke
   laag met stappen of een bouw een voor een zacht gemaakt, en dan moet alles
   wat de ladder leest gelijk zijn aan een Slotsuite zonder die laag. Een doel
   dat dan nog lokaal is, draait de keten-laag zelf. */
test('een zachte laag telt alsof hij er niet is: zijn doelen, vormen, merken en route tellen niet', () => {
  const L = require('../scripts/bewijsladder');
  const ci = require('../scripts/ci-lokaal');
  const { LAGEN } = require('../scripts/slotsuite');
  const lokaal = m => m.sporten.flatMap(sp => sp.mechanismen.map(x => x.doel + ' ' + x.lokaal + ' ' + JSON.stringify(x.lokaalNiet || [])));
  const leest = lagen => {
    const g = ci.gewoneRonde(lagen), r = L.kwalificatieRoute(lagen);
    return JSON.stringify({ doelen: [...g].sort(), vormen: [...g.vormen].sort(), merken: [...g.merken].sort(), gelijk: [...L.gelijkvormVan(lagen)].sort(),
      merkSluiting: [...L.merkSluitingVan(lagen).keys()].sort(), route: r && [...r.doelen].sort() });
  };
  const lagen = LAGEN.filter(l => l.hard && !l.intern && ((l.stappen || []).length || l.bouw));
  assert.ok(lagen.length >= 8, 'de lagen met stappen: ' + lagen.map(l => l.id).join(', '));
  for (const laag of lagen) {
    const zacht = LAGEN.map(l => (l === laag ? Object.assign({}, l, { hard: false }) : l));
    const zonder = LAGEN.filter(l => l !== laag);
    assert.equal(leest(zacht), leest(zonder), laag.id + ': gewoneRonde, gelijkvorm, merken en route');
    const a = meet({ lagen: zacht }), b = meet({ lagen: zonder });
    assert.deepEqual(a.telling, b.telling, laag.id + ': de telling');
    assert.deepEqual(lokaal(a), lokaal(b), laag.id + ': lokaal en lokaalNiet per doel');
  }
  /* De interne keuring is zacht en heeft geen rij in de keten: die blijft tellen. */
  assert.ok(ci.gewoneRonde(LAGEN).has('scripts/keuring.js'));
});

/* DE TELLING OP HET REFERENTIEPROFIEL, LOS VAN HET REGISTER (herstelronde 7,
   tegenkeuring). De enige absolute controle was "BEWIJSLADDER.json is wat een
   verse meting zegt", en die staat rood tot de registerronde: de normwaarden
   zijn een besluit voor de eigenaar. Deze toets zet de meting van deze tak
   vast: welke mechanismen alleen in de keten draaien, en de tellingen. Een
   wijziging die een mechanisme lokaal maakt of terugzet naar de keten, zegt
   hier welk; de registerronde werkt deze lijst bij met het register. De
   na-controle van de kwalificatie (release-image.yml:111) als eigen rij van
   lokaalNiet maakte deelsLokaalRijen 50 en deelsLokaalRedenen 59 (tegenkeuring
   ronde 9): geen rij werd daarbij lokaal of keten. De grendel op de grond
   INVOER (tegenkeuring D3 ronde 3) zette scripts/native-release.js van
   keten-eigen (platform) naar alleenKeten: in de echte native-job staan npm ci
   voor de build en bron-release-bewijs ertussen, en in de rollback een test met
   $( ) voor de verify, dus attest en verify bewijzen niet dat hun kandidaat van
   een build op macOS komt. alleenKeten 20 werd 21, ketenEigen 11 werd 10. De
   meetronde ging terug naar de keten (proefdraai van de Slotsuite): ronde.yml
   geeft hem het journaal van de suite in zijn job, en die suite draait hier
   niet voor hem (soort producent). Op b450bb43 alleen werd alleenKeten daarmee
   20 tot 21; na de grendel werd het 21 tot 22, en deelsLokaal 34 werd 33.
   Naherstel 1 telde alleen wat de keten-laag van de Slotsuite draait (zonder
   --alle): alleenKeten 22 werd 41. De eigenaar besliste op 21 december 2026
   ('s avonds) dat de maat de volledige lokale ronde is (--alle, VOLLEDIGE_RONDE):
   dan staat de lijst van daarvoor, alleenKeten 41 werd 22, deelsLokaal 24
   werd 33, deelsLokaalRijen 34 werd 49, herleid 2 werd 1, en ketenEigen bleef
   10. Het strengere getal, als alleen de keten-stap van de Slotsuite telde,
   staat ernaast: 41, en 42 vermeldingen. Daarna leidde de Slotsuite de storm
   af uit ronde.yml#beproeving, met het merk van die rij: scripts/beproeving.js
   werd lokaal (de storm van performance-debt staat in lokaalNiet), alleenKeten
   22 werd 21, deelsLokaal 33 werd 34, deelsLokaalRijen 49 werd 50,
   deelsLokaalRedenen 58 werd 59, en het strengere getal 41 werd 40. Daarna
   eiste de keten-laag webkit, want hij draait de WebKit-rijen van
   desktop-standard.yml op een pull request: test/kantoordeur.e2e.js en
   test/mobile-content.e2e.js werden lokaal (met de ondiepe checkout in
   lokaalNiet), alleenKeten 21 werd 19, deelsLokaal 34 werd 36,
   deelsLokaalRijen 50 werd 52, deelsLokaalRedenen 59 werd 61, en het
   strengere getal 40 werd 38. Op 28 december 2026 kreeg de dekkingsjob van
   ronde.yml dezelfde omgeving als een toetsscherf (volle git-geschiedenis,
   PostgreSQL, Redis): `npm test` week daar niet langer af van wat lokaal
   draait, en deelsLokaal, de rijen en de redenen daalden met 1, 1 en 2. Op 30 december
   2026 kwam scripts/experience-a11y-deel.js erbij, omdat de Experience-scan op
   drie machines meet: mechanismen 85 werd 86, en deelsLokaal, de rijen en de
   redenen stegen met 1, 1 en 2 (de ondiepe checkout en GITHUB_RUN_ID, net als
   de andere rijen van desktop-standard.yml). Alleen in de keten bleef 30: de
   drie delen en de proef draaien ook hier. */
test('de telling op het referentieprofiel: welke mechanismen alleen in de keten draaien', () => {
  const m = L.meet();
  const keten = [...new Set(m.sporten.flatMap(s => s.mechanismen).filter(x => !x.lokaal).map(x => x.doel))].sort();
  assert.deepEqual(keten, [
    'node \"$RUNNER_TEMP/rtg-bronpoort/scripts/voorbereidingsbewijs.js\"',
    'node tooling/scripts/mutationproof.js',
    'npm run afbouw:software',
    'scripts/beproeving-ci-bewijs.js',
    'scripts/ci-pg-bewijs.js',
    'scripts/codeql-verdict.js',
    'scripts/evidence-base.js',
    'scripts/evidence-calibration.js',
    'scripts/evidence-control.js',
    'scripts/evidence.js',
    'scripts/gewichtdrift.js',
    'scripts/gewichtvoorstel.js',
    'scripts/imageherkomst.js',
    'scripts/meetronde.js',
    'scripts/native-rehearsal.js',
    'scripts/native-release.js',
    'scripts/outputcollect.js',
    'scripts/outputproof.js',
    'scripts/performance-debt.js',
    'scripts/publieke-tls-proef.js',
    'scripts/release-workflow-bewijs.js',
    'scripts/samenhang.js',
    'scripts/sonde.js',
    'scripts/takken.js',
    'scripts/toetsduur.js',
    'scripts/toetsroutes.js',
    'scripts/triage.js',
    'scripts/versheid.js',
    /* Draait in release-native.yml op macos-15, maar vraagt van het platform
       niets: de Slotsuite draait hem hier in elke ronde (laag tests), en geen
       anker in de code (ZONDER_MACOS) zegt dat het zonder macOS niet kan. Dus
       lokaliseerbaar (tegenkeuring D3 ronde 2). */
    'test/native-artifact.test.js',
  ]);
  /* De splitsing van D3: welke van hen keten-eigen zijn, en met welke klasse.
     Alle mechanismen blijven in alleenKeten; de lokaliseerbare deelverzameling staat apart. */
  assert.deepEqual(Object.fromEntries(m.sporten.flatMap(s => s.mechanismen).filter(x => x.ketenEigen).map(x => [x.doel, x.ketenEigen.klasse]).sort()), {
    'scripts/evidence-base.js': 'geheim',
    'scripts/gewichtdrift.js': 'runner',
    'scripts/gewichtvoorstel.js': 'geheim',
    'scripts/native-rehearsal.js': 'platform',
    'scripts/outputcollect.js': 'vorige-run',
    'scripts/publieke-tls-proef.js': 'productie',
    'scripts/release-workflow-bewijs.js': 'geheim',
    'scripts/sonde.js': 'productie',
    'scripts/toetsduur.js': 'runner',
    'scripts/triage.js': 'productie'
  });
  const dienstproef = m.sporten.find(s => s.id === 'eenheid').mechanismen.find(x => x.doel === 'scripts/openbao-proef.js');
  assert.ok(dienstproef, 'de nieuwe Transit-proef verklaart het extra mechanisme');
  assert.equal(dienstproef.uitvoeringsbewijs.stand, 'onbekend', 'een geregistreerde opdracht bewijst nog geen uitvoering');
  const staging = m.sporten.flatMap(s => s.mechanismen).find(x => x.doel === 'scripts/staging-repetitie.js');
  assert.deepEqual(staging.keten, ['ronde.yml']);
  assert.equal(staging.lokaal, true, 'dezelfde job met diensten en de gedeelde toolchain is lokaal herspeelbaar');
  assert.equal(staging.uitvoeringsbewijs.stand, 'onbekend', 'de bronplanregistratie bewijst geen geslaagde staging');
  const t = m.telling;
  assert.deepEqual([t.mechanismen, t.alleenKeten, t.ketenEigen, t.alleenKetenTotaal, t.vermeldingenAlleenKeten, t.vermeldingenKetenEigen, t.vermeldingenAlleenKetenTotaal, t.deelsLokaal, t.deelsLokaalRijen, t.deelsLokaalRedenen, t.herleid],
    [88, 29, 10, 29, 30, 10, 30, 37, 53, 64, 1], 'mechanismen, alleenKeten, ketenEigen, alleenKetenTotaal, vermeldingenAlleenKeten, vermeldingenKetenEigen, vermeldingenAlleenKetenTotaal, deelsLokaal, deelsLokaalRijen, deelsLokaalRedenen, herleid');
  assert.deepEqual([t.alleenKetenGewoneRonde, t.vermeldingenAlleenKetenGewoneRonde], [51, 52], 'het strengere getal: alleen de keten-stap van de Slotsuite');
  assert.deepEqual([t.staat, t.stap, t.staatGewoneRonde, t.stapGewoneRonde], [0, 12, 0, 12], 'een bronplan is op beide maten geen uitvoeringsbewijs');
  assert.deepEqual(m.sporten.filter(s => s.stand !== s.standGewoneRonde).map(s => [s.id, s.stand, s.standGewoneRonde]),
    [], 'geen bronplan promoveert een sport tot uitgevoerd bewijs');
});

/* inrichtingMist zocht de stap van de rij op zijn tekst. Een matrixbeen staat
   zo niet in de YAML, en dan telden alle stappen als ervoor, ook een
   setup-node en npm ci NA de rij. En de werkmap van een installatie las alleen
   de standaard van de job, niet die van de werkstroom. */
test('de inrichting van een rij: op zijn regel, zonder stap niets ervoor, en de werkmap zoals de runner hem leest', () => {
  const kop = ['on:', '  pull_request:', 'jobs:'];
  const yml = kop.concat([
    '  matrix:', '    runs-on: ubuntu-latest', '    strategy:', '      matrix:', '        breedte: [a, b]', '    steps:',
    '      - run: node scripts/wetten.js --controle --breedte ${{ matrix.breedte }}',
    '      - uses: actions/setup-node@v6', '      - run: npm ci',
    '  globaal:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/setup-node@v6', '      - run: npm install -g npm@11',
    '      - run: node scripts/wetten.js --controle',
    '  na:', '    runs-on: ubuntu-latest', '    steps:', '      - run: npm ci', '      - run: node scripts/wetten.js --controle',
    '      - uses: actions/setup-node@v6',
    '  kaal:', '    runs-on: ubuntu-latest', '    steps:', '      - run: cargo --version']).join('\n') + '\n';
  const stromen = [{ bestand: 'w.yml', doc: WH.ontleed(yml) }];
  const gaten = WH.poortenVan('w.yml', yml);
  const van = job => gaten.find(g => g.job === job && /^(?:node scripts\/wetten\.js|cargo)/.test(g.opdracht));
  const NODE = 'zet geen node met setup-node (in de keten de node van de runner, hier die van het profiel)';
  const NPM = 'installeert geen pakketten met npm ci (in de keten zonder node_modules, hier met)';
  const benen = WH.benen(van('matrix'), { perBeen: true });
  assert.equal(benen.length, 2);
  for (const b of benen) assert.deepEqual(L.inrichtingMist(b, stromen), [NODE, NPM], b.opdracht + ': setup-node en npm ci komen pas na de rij');
  assert.deepEqual(L.inrichtingMist(van('globaal'), stromen), [NPM], 'npm install -g zet geen node_modules neer');
  assert.deepEqual(L.inrichtingMist(van('na'), stromen), [NODE], 'setup-node na de rij telt niet');
  assert.deepEqual(L.inrichtingMist({ opdracht: 'cargo --version', werkstroom: 'w.yml', job: 'kaal', regel: van('kaal').regel, werkmap: '' }, stromen), [],
    'alleen een rij die node of npm draait');
  assert.deepEqual(L.inrichtingMist(Object.assign({}, van('globaal'), { regel: 9999 }), stromen), [NODE, NPM], 'zonder stap telt er niets als ervoor');
  /* De werkmap: de stap, anders de job, anders de werkstroom. */
  const wd = ['defaults:', '  run:', '    working-directory: app', 'on:', '  pull_request:', 'jobs:',
    '  j:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/setup-node@v6', '      - run: npm ci', '      - run: npm run x',
    '  k:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/setup-node@v6', '      - run: npm ci', '        working-directory: .',
    '      - run: npm run x'].join('\n') + '\n';
  const wdStromen = [{ bestand: 'd.yml', doc: WH.ontleed(wd) }];
  const stap = (job, i) => WH.ontleed(wd).jobs[job].steps[i].__regel;
  assert.deepEqual(L.inrichtingMist({ opdracht: 'npm run x', werkstroom: 'd.yml', job: 'j', regel: stap('j', 2), werkmap: 'app' }, wdStromen), [],
    'npm ci in app, de standaard van de werkstroom');
  assert.deepEqual(L.inrichtingMist({ opdracht: 'npm run x', werkstroom: 'd.yml', job: 'k', regel: stap('k', 2), werkmap: 'app' }, wdStromen), [NPM],
    'npm ci in de wortel zet geen node_modules in app');
});

/* hierRij: een tweeling die hier draait, draait hier (stand `dubbel`). */
test('hierRij: draait, gedekt en dubbel draaien hier, een andere stand alleen in de vorm van een laag', () => {
  const r = stand => ({ stand, doel: 'scripts/x.js', gat: { werkstroom: 'w.yml', regel: 4 } });
  for (const stand of ['draait', 'gedekt', 'dubbel']) assert.equal(L.hierRij(r(stand), new Set()), true, stand);
  for (const stand of ['niet-lokaal', 'voorziening', 'weggevallen']) assert.equal(L.hierRij(r(stand), new Set()), false, stand);
  assert.equal(L.hierRij(r('niet-lokaal'), new Set(['w.yml:4 scripts/x.js'])), true, 'het merk van een laag');
});

/* Een Slotsuite die LAGEN niet als lijst geeft, laat de meter zakken; een
   lege lijst zou zonder melding een leeg profiel meten. */
test('een Slotsuite zonder lijst LAGEN laat de meting zakken', () => {
  const id = require.resolve('../scripts/slotsuite.js');
  const was = require.cache[id];
  try {
    for (const LAGEN of [{}, undefined, 'x']) {
      require.cache[id] = { id, filename: id, loaded: true, exports: { LAGEN } };
      assert.throws(() => L.meet(), /geen LAGEN/, JSON.stringify(LAGEN));
    }
  } finally { if (was) require.cache[id] = was; else delete require.cache[id]; }
});


test('bronplan met gestempeld register of verzonnen run is geen uitvoeringsbewijs', () => {
  const m = { meetwijze: 'bronplan', doel: 'scripts/check.js', lokaal: true, keten: ['ci.yml'], register: 'X.json', stempel: true,
    uitvoeringsbewijs: { stand: 'groen', bron: 'verzonnen' } };
  assert.equal(L.graadVan(m), 'vermoed');
  assert.equal(standVan([m]).stand, 'stap');
  assert.match(standVan([m]).waarom, /bronplan/);
  assert.match(L.etiketVan(m), /gepland:.*uitvoering onbekend/);
  const uit = meet();
  assert.equal(uit.meetwijze, 'bronplan');
  assert.equal(uit.lokaleBeschikbaarheid, 'gepland');
  assert.deepEqual(uit.uitvoeringsbewijs, { stand: 'onbekend', bron: null });
  for (const sport of uit.sporten) for (const mechanisme of sport.mechanismen) {
    assert.equal(mechanisme.meetwijze, 'bronplan');
    assert.deepEqual(mechanisme.uitvoeringsbewijs, { stand: 'onbekend', bron: null });
    assert.ok(['onbekend', 'vermoed'].includes(mechanisme.graad));
  }
  assert.equal(uit.telling.graadBewezen, 0);
  assert.equal(uit.telling.graadGemeten, 0);
});

/* Besluit van de eigenaar van 27 december 2026: de grens ging eenmalig van 21 naar de gemeten
   30, en mag daarna alleen omlaag (NORM.json). Keten-eigen mechanismen tellen er gewoon in mee. */
test('de grens geldt voor alle mechanismen, ook voor de tien die keten-eigen zijn', () => {
  const n = require('../NORM.json'), t = require('../BEWIJSLADDER.json').telling;
  assert.ok(n.meters.bewijsAlleenKeten <= 30);
  assert.equal(t.alleenKeten, t.alleenKetenLokaliseerbaar + t.ketenEigen);
  assert.ok(t.alleenKeten <= n.meters.bewijsAlleenKeten);
  assert.ok(n.meters.bewijsKetenEigen <= 10);
  assert.ok(n.meters.bewijsDeelsLokaalRijen <= 53);
});


test('registercontrole weigert verzonnen uitvoeringsbewijs en opgewaardeerde graden bij gelijke telling', () => {
  const uit = meet();
  for (const wijzig of [
    r => { r.meetwijze = 'uitvoering'; },
    r => { r.uitvoeringsbewijs = { stand: 'groen', bron: 'verzonnen' }; },
    r => { r.sporten[0].stand = 'staat'; },
    r => { r.sporten[0].graad = 'bewezen'; },
    r => { r.sporten[0].mechanismen[0].graad = 'bewezen'; },
    r => { r.sporten[0].mechanismen[0].uitvoeringsbewijs = { stand: 'groen', bron: 'verzonnen' }; }
  ]) {
    const r = versRegister(uit); wijzig(r);
    const c = ladder.controle(uit, r);
    assert.deepEqual(c.telling, [], 'de telling blijft gelijk in deze aanval');
    assert.equal(c.semantiek, true, 'de bewijsbetekenis moet desondanks worden afgekeurd');
  }
});

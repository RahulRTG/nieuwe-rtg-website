/* ============================================================================
   DE WACHTERS -- en of ze echt kunnen zakken.

   LAT.md regel 10: een meter die je niet hebt zien uitslaan, meet niets.
   Deze toetsen bestaan daarom niet om te bevestigen dat de wacht groen wordt
   (dat is de makkelijke helft), maar om elk van zijn oordelen ECHT te laten
   omvallen: een onbekende Node-lijn, versiebronnen die het oneens zijn, een
   vlag die verdwijnt, een sonde die op TLS in plaats van op de app stukloopt.

   Waar dat het scherpst zit: `vlag gedrag telt nooit als overbodig`. Die
   toets legt een fout vast die deze wacht in zijn eerste versie ECHT maakte
   -- hij meldde --experimental-test-coverage als overbodig omdat de proef
   process.exit(0) was, en dat heeft geen enkele vlag nodig. Zonder deze
   toets komt die fout terug zodra iemand er een proef bij zet.

   Draai los: node --test test/grondwacht.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('node:child_process');

const grondwacht = require('../scripts/grondwacht.js');
const triage = require('../scripts/triage.js');

/* Een vaste kalender: de echte van nodejs.org verandert, en een toets die
   met de kalender meebeweegt toetst niets. Dit is een uitsnede van de vorm
   die nodejs/Release publiceert. */
const KALENDER = {
  v20: { start: '2023-04-18', lts: '2023-10-24', maintenance: '2024-10-22', end: '2026-04-30', codename: 'Iron' },
  v22: { start: '2024-04-24', lts: '2024-10-29', maintenance: '2025-10-21', end: '2027-04-30', codename: 'Jod' },
  v23: { start: '2024-10-16', maintenance: '2025-04-01', end: '2025-06-01' },
  v24: { start: '2025-05-06', lts: '2025-10-28', maintenance: '2026-10-20', end: '2028-04-30', codename: 'Krypton' },
  v25: { start: '2025-10-15', maintenance: '2026-04-01', end: '2026-06-01' }
};
const NU = new Date('2026-08-18T00:00:00Z');

/* ---------------------------------------------------------------- het einde */

test('eol: kent de fase en telt de dagen tot het einde', () => {
  const s = grondwacht.eol(KALENDER, 22, NU);
  assert.equal(s.eind, '2027-04-30');
  assert.equal(s.fase, 'onderhoud');       // maintenance ging in op 2025-10-21
  assert.equal(s.lts, true);
  assert.ok(s.dagen > 250 && s.dagen < 260, 'nog ruim 250 dagen, kreeg ' + s.dagen);
});

test('eol: een lijn die al voorbij is heet voorbij, met negatieve dagen', () => {
  const s = grondwacht.eol(KALENDER, 20, NU);   // eind 2026-04-30, dus al gepasseerd
  assert.equal(s.fase, 'voorbij');
  assert.ok(s.dagen < 0, 'dagen moet negatief zijn, kreeg ' + s.dagen);
});

/* DE MUTATIE: draait het huis op een major die de kalender niet kent, dan mag
   de wacht NIET groen worden. Stil doorlopen is hier het gevaarlijkste
   gedrag, want dat is precies de situatie waarin niemand meer patcht. */
test('eol: een onbekende major gooit, hij wordt niet stil overgeslagen', () => {
  assert.throws(() => grondwacht.eol(KALENDER, 99, NU), /kent v99 niet/);
  assert.throws(() => grondwacht.eol({}, 22, NU), /kent v22 niet/);
});

test('eol: een major zonder einddatum in de kalender gooit ook', () => {
  assert.throws(() => grondwacht.eol({ v22: { start: '2024-04-24' } }, 22, NU), /kent v22 niet/);
});

test('opvolger: kiest de hoogste lijn die al LTS is en nog niet afloopt', () => {
  assert.equal(grondwacht.opvolger(KALENDER, 22, NU).major, 24);
});

/* De oneven lijnen (23, 25) zijn hoger dan 22 maar nooit LTS. Een wacht die
   daarheen zou wijzen stuurt je naar een runtime die zelf binnen een halfjaar
   dood is. */
test('opvolger: slaat oneven niet-LTS-lijnen over', () => {
  const alleenOneven = { v22: KALENDER.v22, v23: KALENDER.v23, v25: KALENDER.v25 };
  assert.equal(grondwacht.opvolger(alleenOneven, 22, NU), null);
});

test('opvolger: een lijn die nog geen LTS is telt nog niet mee', () => {
  const vroeg = new Date('2025-06-01T00:00:00Z');   // v24 wordt pas LTS op 2025-10-28
  assert.equal(grondwacht.opvolger(KALENDER, 22, vroeg), null);
});

/* ------------------------------------------------------------ een waarheid */

const bron = (naam, major, verplicht = true) => ({ naam, major, verplicht, hoe: 'zet hem gelijk' });

test('eenWaarheid: alle bronnen eens is geen bevinding', () => {
  const u = grondwacht.eenWaarheid([bron('package.json', 22), bron('.nvmrc', 22), bron('ci.yml#1', 22, false)]);
  assert.deepEqual(u.bevindingen, []);
  assert.equal(u.major, 22);
});

/* DE MUTATIE die er het meest toe doet: de CI op 24 en de container op 22 is
   geen schoonheidsfoutje maar een gat in het bewijs. Groen in de CI zegt dan
   niets over de runtime die de klant raakt. */
test('eenWaarheid: bronnen die het oneens zijn geven een HARDE bevinding', () => {
  const u = grondwacht.eenWaarheid([bron('Dockerfile', 22), bron('ci.yml#1', 24, false)]);
  const b = u.bevindingen.find(x => x.code === 'VERSIES_ONEENS');
  assert.ok(b, 'VERSIES_ONEENS ontbreekt');
  assert.equal(b.ernst, 'hard');
  assert.match(b.wat, /Dockerfile=22/);
  assert.match(b.wat, /ci\.yml#1=24/);
  assert.equal(u.major, null, 'bij onenigheid mag de wacht geen winnaar verzinnen');
});

test('eenWaarheid: een ontbrekende verplichte bron is hard, een losse workflow zacht', () => {
  const u = grondwacht.eenWaarheid([bron('package.json engines.node', null), bron('ci.yml#1', null, false)]);
  const per = Object.fromEntries(u.bevindingen.map(b => [b.wat.split(' ')[0], b.ernst]));
  assert.equal(per['package.json'], 'hard');
  assert.equal(per['ci.yml#1'], 'zacht');
});

/* PIN EN BAND. engines.node is een band (">=22.13 <27"), geen pin. De wacht
   las daar eerst alleen de 22 uit en stond wekenlang rood op "engines=22,
   .nvmrc=26" (issue #293) -- terwijl CI en container het gewoon eens waren.
   Beide kanten worden hier vastgezet: een pin BINNEN de band is geen
   bevinding, een pin ERBUITEN is hard. */
const band = (tekst) => ({ naam: 'package.json engines.node', major: grondwacht.bandUit(tekst).min, band: grondwacht.bandUit(tekst), tekst, verplicht: true, hoe: 'x' });

test('eenWaarheid: een pin binnen de engines-band is geen onenigheid', () => {
  const u = grondwacht.eenWaarheid([band('>=22.13 <27'), bron('.nvmrc', 26), bron('Dockerfile', 26)]);
  assert.deepEqual(u.bevindingen, []);
  assert.equal(u.major, 26, 'de pin is de draaiende waarheid, niet de bodem van de band');
});

test('eenWaarheid: een pin buiten de engines-band is HARD', () => {
  for (const pin of [27, 20]) {
    const u = grondwacht.eenWaarheid([band('>=22.13 <27'), bron('.nvmrc', pin), bron('Dockerfile', pin)]);
    const b = u.bevindingen.find(x => x.code === 'VERSIE_BUITEN_BAND');
    assert.ok(b, `pin ${pin} buiten de band moet zakken`);
    assert.equal(b.ernst, 'hard');
    assert.match(b.wat, new RegExp(`\\.nvmrc=${pin}`));
  }
});

test('eenWaarheid: een band maakt pinnen die het oneens zijn niet eens', () => {
  const u = grondwacht.eenWaarheid([band('>=22 <27'), bron('.nvmrc', 24), bron('Dockerfile', 26)]);
  assert.ok(u.bevindingen.some(x => x.code === 'VERSIES_ONEENS'), 'beide binnen de band, toch oneens');
  assert.equal(u.major, null);
});

test('bandUit: leest een enkel interval, en weigert wat het niet zeker weet', () => {
  assert.deepEqual(grondwacht.bandUit('>=22.13 <27'), { min: 22, max: 26 });
  assert.deepEqual(grondwacht.bandUit('>=22'), { min: 22, max: Infinity });
  assert.deepEqual(grondwacht.bandUit('<=24'), { min: 0, max: 24 });
  assert.deepEqual(grondwacht.bandUit('<26.4'), { min: 0, max: 26 });
  assert.deepEqual(grondwacht.bandUit('^22.0.0'), { min: 22, max: 22 });
  assert.deepEqual(grondwacht.bandUit('22'), { min: 22, max: 22 });
  assert.equal(grondwacht.bandUit('^22 || ^24'), null, 'twee intervallen: dan de strenge lezing');
  assert.equal(grondwacht.bandUit('lts/*'), null);
  assert.equal(grondwacht.bandUit('>=27 <22'), null);
  assert.equal(grondwacht.bandUit(null), null);
});

test('majorUit: leest de major uit elke vorm waarin hij hier voorkomt', () => {
  for (const [tekst, verwacht] of [['22', 22], ['v22', 22], ['22.11.0', 22], ['>=22', 22], ['^22.0.0', 22], ['22-slim', 22]]) {
    assert.equal(grondwacht.majorUit(tekst), verwacht, tekst);
  }
  assert.equal(grondwacht.majorUit(null), null);
  assert.equal(grondwacht.majorUit('lts/*'), null);
});

/* --------------------------------------------------------------- de bronnen */

test('versiebronnen: leest package.json, .nvmrc, Dockerfile en elke workflow', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wacht-'));
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify({ engines: { node: '>=22' }, scripts: {} }));
  fs.writeFileSync(path.join(tmp, '.nvmrc'), '22\n');
  fs.writeFileSync(path.join(tmp, 'Dockerfile'), 'FROM rust:1.97-slim AS motor\nFROM node:22-slim\n');
  fs.mkdirSync(path.join(tmp, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(tmp, '.github/workflows/ci.yml'), "        with:\n          node-version: '22'\n          node-version: \"24\"\n");

  const bronnen = grondwacht.versiebronnen(tmp);
  const kaart = Object.fromEntries(bronnen.map(b => [b.naam, b.major]));
  assert.equal(kaart['package.json engines.node'], 22);
  assert.equal(kaart['.nvmrc'], 22);
  assert.equal(kaart['Dockerfile'], 22, 'de rust-FROM mag de node-FROM niet verdringen');
  assert.equal(kaart['.github/workflows/ci.yml#1'], 22);
  assert.equal(kaart['.github/workflows/ci.yml#2'], 24, 'elke node-version in een workflow telt apart');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('versiebronnen: een lege map levert lege bronnen, geen stille 22', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-wacht-leeg-'));
  const bronnen = grondwacht.versiebronnen(tmp);
  assert.ok(bronnen.every(b => b.major === null), 'niets aanwezig, dus niets vastgelegd');
  assert.ok(bronnen.length >= 3, 'de verplichte bronnen worden wel genoemd');
  fs.rmSync(tmp, { recursive: true, force: true });
});

/* ---------------------------------------------------------------- de vlaggen */

test('vlaggenInGebruik: haalt de vlaggen uit de scripts zelf, ontdubbeld', () => {
  const v = grondwacht.vlaggenInGebruik({ scripts: {
    a: 'node --experimental-sqlite server.js',
    b: 'node --experimental-sqlite --test test/*.js',
    c: 'node --experimental-test-coverage --test',
    d: 'node gewoon.js'
  } });
  assert.deepEqual(v, ['--experimental-sqlite', '--experimental-test-coverage']);
});

/* DE MUTATIE: verdwijnt de vlag uit node, dan start elk script dat hem draagt
   niet meer. Dat is een storing en dus hard. */
test('vlagbevindingen: een vlag die node niet meer accepteert is HARD', () => {
  const nep = () => ({ metVlag: false, zonderVlag: true });
  const b = grondwacht.vlagbevindingen(['--experimental-sqlite'], nep);
  assert.equal(b.length, 1);
  assert.equal(b[0].code, 'VLAG_WEG');
  assert.equal(b[0].ernst, 'hard');
});

test('vlagbevindingen: een toegangsvlag die zonder vlag ook werkt is opruimwerk', () => {
  const nep = () => ({ metVlag: true, zonderVlag: true });
  const b = grondwacht.vlagbevindingen(['--experimental-sqlite'], nep);
  assert.equal(b[0].code, 'VLAG_OVERBODIG');
  assert.equal(b[0].ernst, 'zacht');
});

test('vlagbevindingen: een toegangsvlag die nog echt nodig is geeft niets', () => {
  const nep = () => ({ metVlag: true, zonderVlag: false });
  assert.deepEqual(grondwacht.vlagbevindingen(['--experimental-sqlite'], nep), []);
});

/* DE REGRESSIE. Een gedragsvlag verandert alleen HOE node draait; de code
   loopt zonder die vlag net zo goed, dus "werkt ook zonder" bewijst daar
   niets. De eerste versie van deze wacht meldde hem toch als overbodig. */
test('vlagbevindingen: een gedragsvlag telt nooit als overbodig', () => {
  const nep = () => ({ metVlag: true, zonderVlag: true });
  assert.deepEqual(grondwacht.vlagbevindingen(['--experimental-test-coverage'], nep), [],
    'een gedragsvlag die zonder vlag ook loopt is normaal, geen bevinding');
});

test('vlagbevindingen: een gedragsvlag die node weigert is nog steeds hard', () => {
  const nep = () => ({ metVlag: false, zonderVlag: true });
  const b = grondwacht.vlagbevindingen(['--experimental-test-coverage'], nep);
  assert.equal(b[0].code, 'VLAG_WEG');
  assert.equal(b[0].ernst, 'hard');
});

/* Een vlag zonder proef mag niet stil doorglippen: dan denkt de lezer van het
   rapport dat hij bewaakt wordt terwijl er niets gemeten is. */
test('vlagbevindingen: een vlag zonder proef meldt dat hij niet bewaakt wordt', () => {
  const b = grondwacht.vlagbevindingen(['--experimental-onbekend'], () => { throw new Error('mag niet gemeten worden'); });
  assert.equal(b[0].code, 'VLAG_ONGETOETST');
});

/* vlagstand meet met een ECHTE node, geen nabootsing. Als deze toets zakt is
   de meting zelf stuk en niet de code eronder. */
test('vlagstand: meet met een echte node en ziet een onzinvlag geweigerd worden', () => {
  const echt = grondwacht.vlagstand('--experimental-sqlite', "require('node:sqlite')");
  assert.equal(echt.metVlag, true, 'node:sqlite hoort met de vlag te laden');
  const onzin = grondwacht.vlagstand('--experimental-bestaat-niet', '0');
  assert.equal(onzin.metVlag, false, 'node hoort een onbekende vlag te weigeren');
});

/* ------------------------------------------------------------------ triage */

test('triage: onbereikbare naam is DNS en geen appstoring', () => {
  const u = triage.duid([{ pad: '/', fout: 'getaddrinfo ENOTFOUND rtg.example.com', status: 0 }]);
  assert.equal(u.laag, 'dns');
  assert.equal(u.terugrollen, false, 'een naam die niet oplost repareer je niet met een vorige versie');
});

test('triage: een verlopen certificaat is TLS en geen appstoring', () => {
  const u = triage.duid([{ pad: '/', fout: 'CERT_HAS_EXPIRED', status: 0 }]);
  assert.equal(u.laag, 'tls');
  assert.equal(u.terugrollen, false);
});

test('triage: een rood streng TLS-bewijs blijft bruikbaar als de gewone sonde ontbreekt', () => {
  const reizen = triage.voegBewijzenSamen(null, {
    geslaagd: false,
    foutcode: 'RTG_TLS_ANTWOORD',
    fout: 'readiness-antwoord overschrijdt de bewijsgrens'
  });
  const u = triage.duid(reizen);
  assert.equal(u.laag, 'rand', 'TLS kwam al rond; een te groot HTTP-antwoord is geen certificaatfout');
  assert.equal(u.terugrollen, false);
  assert.equal(u.totaal, 1, 'het rode TLS-bewijs is zelf een gemeten reis');
});

test('triage: de publieke vrijgaveproef duidt certificaat- en routefouten afzonderlijk', () => {
  assert.equal(triage.laagVanTlsBewijs({ foutcode: 'RTG_TLS_HOSTNAME' }), 'tls');
  assert.equal(triage.laagVanTlsBewijs({ foutcode: 'RTG_TLS_READY' }), 'deels');
  assert.equal(triage.laagVanTlsBewijs({ foutcode: 'RTG_TLS_APP_URL' }), 'onbekend');
  assert.equal(triage.laagVanTlsBewijs({ foutcode: 'RTG_TLS_KWANTUM' }), 'tls');
  assert.equal(triage.laagVanTlsBewijs({ foutcode: 'RTG_TLS_KWANTUM_ONMEETBAAR' }), 'tls');
});

/* Een rand zonder hybride sleuteluitwisseling kan weken zo staan: de verbinding
   komt rond en niemand merkt iets. Juist daarom mag die melding nooit voor een
   echte storing gaan staan, en mag zij niemand naar het certificaat sturen. */
test('triage: een klassieke rand is een TLS-bevinding, maar gaat nooit voor een storing', () => {
  const klassiek = { geslaagd: false, foutcode: 'RTG_TLS_KWANTUM',
    fout: 'app.example.com kan geen hybride sleuteluitwisseling: een handdruk met alleen hybride groepen wordt geweigerd.' };
  const goed = [{ pad: '/', status: 200 }, { pad: '/api/gezond', status: 200 }];

  const alleen = triage.duid(triage.voegBewijzenSamen(goed, klassiek));
  assert.equal(alleen.laag, 'tls');
  assert.equal(alleen.terugrollen, false);
  assert.match(alleen.waarom, /geen hybride sleuteluitwisseling/);
  assert.doesNotMatch(alleen.waarom + alleen.doen, /verlopen|vervaldatum/, 'het certificaat is hier niet stuk');

  const geld = triage.duid(triage.voegBewijzenSamen(goed.concat({ reis: 'grootboek', status: 500, gelukt: false }), klassiek));
  assert.equal(geld.laag, 'geld', 'een grootboek dat niet sluit gaat voor');
  assert.match(geld.waarom, /Los daarvan: .*hybride sleuteluitwisseling/, 'en de bevinding blijft staan');

  const plat = triage.duid(triage.voegBewijzenSamen([{ pad: '/', status: 500 }, { pad: '/api/gezond', status: 502 }], klassiek));
  assert.equal(plat.laag, 'app');
  assert.equal(plat.terugrollen, true, 'een app die plat ligt blijft een reden om terug te rollen');
});

test('triage-CLI schrijft bewijs als alleen de rode vrijgaveproef leesbaar is', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-triage-zonder-sonde-'));
  try {
    const tls = path.join(tmp, 'tls.json');
    fs.writeFileSync(tls, JSON.stringify({
      geslaagd: false,
      foutcode: 'RTG_TLS_ANTWOORD',
      fout: 'readiness-antwoord overschrijdt de bewijsgrens'
    }));
    const resultaat = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'triage.js'),
      '--uit=' + path.join(tmp, 'ontbrekende-sonde.json'), '--tls=' + tls], {
      cwd: tmp,
      encoding: 'utf8'
    });
    assert.equal(resultaat.status, 1, resultaat.stdout + resultaat.stderr);
    const bewijs = JSON.parse(fs.readFileSync(path.join(tmp, 'TRIAGE.json'), 'utf8'));
    assert.equal(bewijs.laag, 'rand');
    assert.match(bewijs.bewijsfout, /sonde-uitvoer onleesbaar/);
    assert.equal(bewijs.terugrollen, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

/* DE MUTATIE die het duurste onderscheid maakt: alles bereikbaar maar alles
   500 betekent dat de app zelf stuk is, en DAT is het geval waarin de vorige
   versie terugzetten wel helpt. */
test('triage: overal 5xx is de app, en dan mag er teruggerold worden', () => {
  const u = triage.duid([
    { pad: '/', status: 500 },
    { pad: '/api/gezond', status: 500 },
    { pad: '/apps/app.html', status: 502 }
  ]);
  assert.equal(u.laag, 'app');
  assert.equal(u.terugrollen, true);
});

test('triage: een 502 op alles is de rand, niet de app erachter', () => {
  const u = triage.duid([{ pad: '/', status: 502, fout: 'ECONNREFUSED' }, { pad: '/api/gezond', status: 0, fout: 'ECONNREFUSED' }]);
  assert.equal(u.laag, 'rand');
  assert.equal(u.terugrollen, false, 'een dichte rand komt niet door een vorige versie terug');
});

/* Eén reis stuk en de rest goed is GEEN volledige storing. Terugrollen op een
   enkele route is duurder dan de storing zelf. */
test('triage: een enkele stukke reis rolt nooit terug', () => {
  const u = triage.duid([
    { pad: '/', status: 200 },
    { pad: '/api/gezond', status: 200 },
    { pad: '/api/zoek', status: 500 }
  ]);
  assert.equal(u.laag, 'deels');
  assert.equal(u.terugrollen, false);
});

/* Het grootboek dat niet sluit is geen routefout maar een gebroken geldinvariant
   (BEWIJSLUS.md par. 8). De sonde geeft `reis` en geen `pad`, dus die vorm
   staat er letterlijk in: een toets die alleen `pad` voert, zag die reis nooit.
   MUTATIE: de grootboektak in scripts/triage.js weghalen -> dit wordt 'deels'
   en de eerste toets zakt. */
test('triage: een grootboek dat niet sluit is geld, en terugrollen herstelt het niet', () => {
  const u = triage.duid([
    { reis: 'gezond', status: 200, gelukt: true },
    { reis: 'voordeur', status: 200, gelukt: true },
    { reis: 'grootboek', status: 500, gelukt: false, reden: 'status 500 terwijl 200 werd verwacht' }
  ]);
  assert.equal(u.laag, 'geld');
  assert.equal(u.terugrollen, false, 'het verschil staat in de boekingen, niet in de uitrol');
  assert.match(u.doen, /bewijsbord/);
});

test('triage: valt alles om, dan is het de app, ook als het grootboek meedoet', () => {
  const u = triage.duid([
    { reis: 'gezond', status: 500, gelukt: false },
    { reis: 'grootboek', status: 500, gelukt: false }
  ]);
  assert.equal(u.laag, 'app', 'een 500 van een stukke app zegt niets over het geld');
});

test('triage: een grootboekreis die niet antwoordt is geen geldoordeel', () => {
  const u = triage.duid([
    { reis: 'gezond', status: 200, gelukt: true },
    { reis: 'grootboek', status: 404, gelukt: false }
  ]);
  assert.equal(u.laag, 'deels', 'alleen een 500 is het teken dat de sluitcontrole niet klopt');
});

test('triage: alles groen is geen incident', () => {
  const u = triage.duid([{ pad: '/', status: 200 }, { pad: '/api/gezond', status: 204 }]);
  assert.equal(u.laag, 'geen');
  assert.equal(u.terugrollen, false);
});

/* Regel 3: een meter zakt als zijn invoer ontbreekt. Nul reizen betekent dat
   de sonde niets heeft gemeten, en dat is nadrukkelijk niet "alles goed". */
test('triage: zonder reizen is de uitslag onbekend, niet groen', () => {
  const u = triage.duid([]);
  assert.equal(u.laag, 'onbekend');
  assert.equal(u.terugrollen, false);
  assert.match(u.waarom, /niets gemeten|geen reizen/i);
});

/* ---------------------------------------------------------------- wetwacht */

const wetwacht = require('../scripts/wetwacht.js');

test('wetwacht: normaliseren haalt opmaak, scripts en sessieruis weg', () => {
  const a = wetwacht.normaliseer('<html><script>sessie("abc")</script><p>Artikel  5</p><!-- x --></html>');
  const b = wetwacht.normaliseer('<html><script>sessie("xyz")</script><P>ARTIKEL 5</P></html>');
  assert.equal(a, b, 'dezelfde wettekst met andere ruis hoort dezelfde vorm te geven');
  assert.equal(a, 'artikel 5');
});

test('wetwacht: een datum in de voettekst verandert de afdruk niet', () => {
  const a = wetwacht.afdruk(wetwacht.normaliseer('<p>tekst</p><footer>Bijgewerkt 01-02-2026</footer>'));
  const b = wetwacht.afdruk(wetwacht.normaliseer('<p>tekst</p><footer>Bijgewerkt 17-08-2026</footer>'));
  assert.equal(a, b);
});

/* DE MUTATIE die de wacht bestaansrecht geeft: verandert de wettekst zelf,
   dan MOET er een melding komen met de documenten erbij die eraan hangen. */
test('wetwacht: een gewijzigde bron geeft een melding met de geraakte documenten', () => {
  const register = { bronnen: [{ code: 'avg', naam: 'AVG', bron: 'x', afdruk: 'oud', gezienOp: '2026-01-01', raakt: ['DPIA.md'] }] };
  const b = wetwacht.vergelijk(register, { avg: { afdruk: 'nieuw' } });
  assert.equal(b.length, 1);
  assert.equal(b[0].code, 'BRON_GEWIJZIGD');
  assert.deepEqual(b[0].raakt, ['DPIA.md']);
});

test('wetwacht: een ongewijzigde bron geeft niets', () => {
  const register = { bronnen: [{ code: 'avg', naam: 'AVG', bron: 'x', afdruk: 'zelfde', raakt: [] }] };
  assert.deepEqual(wetwacht.vergelijk(register, { avg: { afdruk: 'zelfde' } }), []);
});

/* Regel 3, nogmaals, want hier is hij het duurst: een onbereikbare wetbron is
   NIET "niets veranderd". */
test('wetwacht: een onbereikbare bron is onmeetbaar, geen stil groen', () => {
  const register = { bronnen: [{ code: 'avg', naam: 'AVG', bron: 'x', afdruk: 'oud', raakt: [] }] };
  const b = wetwacht.vergelijk(register, { avg: { fout: 'HTTP 503' } });
  assert.equal(b[0].code, 'BRON_ONBEREIKBAAR');
  assert.equal(b[0].ernst, 'onmeetbaar');
  const b2 = wetwacht.vergelijk(register, {});
  assert.equal(b2[0].code, 'BRON_ONBEREIKBAAR', 'helemaal geen meting is ook onbereikbaar');
});

test('wetwacht: een bron zonder nulpunt vraagt om vastleggen, niet om paniek', () => {
  const register = { bronnen: [{ code: 'avg', naam: 'AVG', bron: 'x', afdruk: null, raakt: [] }] };
  const b = wetwacht.vergelijk(register, { avg: { afdruk: 'eerste' } });
  assert.equal(b[0].code, 'NOG_GEEN_AFDRUK');
  assert.equal(b[0].ernst, 'zacht');
});

/* De wacht spreekt nooit een oordeel uit over wat de wijziging betekent; hij
   wijst alleen. Dat is de grens uit CONCERN.md, en die hoort ook in de
   tekst van de melding zelf te staan. */
test('wetwacht: de melding legt het oordeel bij een mens, niet bij de wacht', () => {
  const register = { bronnen: [{ code: 'avg', naam: 'AVG', bron: 'x', afdruk: 'oud', raakt: ['DPIA.md'] }] };
  const b = wetwacht.vergelijk(register, { avg: { afdruk: 'nieuw' } });
  assert.match(b[0].waarom, /een mens/, 'de melding hoort zelf te zeggen dat het oordeel mensenwerk is');
});

test('wetwacht: meet gebruikt de meegegeven haler en vangt zijn fouten', async () => {
  const bronnen = [{ code: 'a', bron: 'url-a' }, { code: 'b', bron: 'url-b' }];
  const m = await wetwacht.meet(bronnen, async url => {
    if (url === 'url-b') throw new Error('HTTP 503');
    return '<p>' + 'tekst '.repeat(300) + '</p>';
  });
  assert.ok(m.a.afdruk);
  assert.equal(m.b.fout, 'HTTP 503');
});

test('wetwacht: een wachtscherm of lege pagina is niet gemeten en wordt nooit een nulpunt', async () => {
  const m = await wetwacht.meet([{ code: 'leeg', bron: 'x' }, { code: 'echt', bron: 'y' }],
    async url => url === 'x' ? '<html><script>' + 'x'.repeat(9000) + '</script>Even geduld</html>' : '<p>' + 'artikel een. '.repeat(200) + '</p>');
  assert.match(m.leeg.fout, /wachtscherm of lege pagina/);
  assert.equal(m.leeg.afdruk, undefined);
  assert.match(m.echt.afdruk, /^[0-9a-f]{32}$/);
});

test('wetwacht: het Publicatiebureau gaat over https en in drie letters, en alleen 200 telt', async () => {
  const kop = o => ({ get: k => o[k] });
  const gebeld = [];
  const roep = async (adres, o) => {
    gebeld.push([adres, o.headers['accept-language']]);
    return gebeld.length === 1 ? { status: 303, headers: kop({ location: 'http://publications.europa.eu/resource/cellar/x' }) }
      : { status: 200, headers: kop({}), text: async () => 'de wet' };
  };
  assert.equal(await wetwacht.standaardHaler('https://publications.europa.eu/resource/celex/1', roep), 'de wet');
  assert.deepEqual(gebeld, [['https://publications.europa.eu/resource/celex/1', 'nld'], ['https://publications.europa.eu/resource/cellar/x', 'nld']]);
  await assert.rejects(wetwacht.standaardHaler('https://voorbeeld.test/', async () => ({ status: 202, headers: kop({}) })), /HTTP 202/);
  await assert.rejects(wetwacht.standaardHaler('https://voorbeeld.test/', async () => ({ status: 302, headers: kop({ location: 'http://voorbeeld.test/' }) })), /onversleuteld/);
});

test('wetwacht: het echte register laadt en elk raakt-doel bestaat', () => {
  const reg = wetwacht.leesRegister();
  assert.ok(reg.bronnen.length >= 4, 'AVG, AI-verordening, NIS2 en DORA horen er minstens in');
  for (const b of reg.bronnen) {
    for (const doel of b.raakt) {
      assert.ok(fs.existsSync(path.join(__dirname, '..', doel)), `${b.code} wijst naar ${doel}, maar dat bestaat niet`);
    }
  }
});

/* De slotcode: het cijfer waar de CI en de herstellus op afgaan. De eerste
   versie gaf 0 bij een ontbrekend nulpunt -- een maandronde die niets mat en
   toch slaagde. Deze toetsen leggen vast dat dat nooit terugkomt. */
test('wetwacht slotcode: geen nulpunt is KON NIET METEN (2), geen stil groen', () => {
  assert.equal(wetwacht.slotcode([{ code: 'NOG_GEEN_AFDRUK', ernst: 'zacht' }]), 2);
});

test('wetwacht slotcode: bij --vastleggen is het nulpunt net gezet, dan wel 0', () => {
  assert.equal(wetwacht.slotcode([{ code: 'NOG_GEEN_AFDRUK', ernst: 'zacht' }], true), 0);
});

test('wetwacht slotcode: onbereikbaar blijft 2, ook onder --vastleggen', () => {
  assert.equal(wetwacht.slotcode([{ code: 'BRON_ONBEREIKBAAR', ernst: 'onmeetbaar' }], true), 2,
    'vastleggen legt vast wat gemeten is; wat niet gemeten is blijft niet gemeten');
});

test('wetwacht slotcode: gewijzigd is 1, afgehandeld met vastleggen is 0, niets is 0', () => {
  assert.equal(wetwacht.slotcode([{ code: 'BRON_GEWIJZIGD', ernst: 'melden' }]), 1);
  assert.equal(wetwacht.slotcode([{ code: 'BRON_GEWIJZIGD', ernst: 'melden' }], true), 0);
  assert.equal(wetwacht.slotcode([]), 0);
});

/* De vooruitkijkende TLS-meting: de sonde meldt een certificaat dat binnen
   veertien dagen verloopt als mislukte reis, terwijl al het andere nog
   gewoon doorkomt. De triage moet dat als TLS duiden -- niet als 'deels'
   (dan gaat iemand in een route zoeken) en zeker niet als aanleiding om
   terug te rollen (een oude versie draagt hetzelfde certificaat). */
test('triage: een verlopend certificaat is TLS, ook als de reizen nog slagen', () => {
  const u = triage.duid([
    { pad: '/', status: 200 },
    { pad: '/api/gezond', status: 200 },
    { reis: 'tls-geldigheid', status: 0, gelukt: false, reden: 'certificaat verloopt over 9 dagen -- de vernieuwing hoort rond dag 30 te draaien' }
  ]);
  assert.equal(u.laag, 'tls', 'vooraankondiging hoort bij de TLS-laag, niet bij een route');
  assert.equal(u.terugrollen, false, 'een oude versie draagt hetzelfde certificaat');
});

/* De scanner die de opmaak eruit haalt is lineair en met de hand geschreven;
   dan horen de randen er expliciet in. De laatste toets is de reden dat hij
   bestaat: een sluittag met attributen (</script foo="bar">) glipte door het
   oude regex-patroon heen, en zoiets is precies waar half werkende filtering
   en een instabiele vingerafdruk beginnen. */
test('wetwacht: de scanner haalt script, style, commentaar en tags weg', () => {
  assert.equal(wetwacht.zonderOpmaak('<p>a</p><script>x=1</script>b<style>.c{}</style><!-- weg -->d').replace(/\s+/g, ' ').trim(), 'a b d');
});

test('wetwacht: hoofdletters en attributen in de tag maken niet uit', () => {
  assert.equal(wetwacht.zonderOpmaak('<SCRIPT type="text/javascript">gevaar()</SCRIPT>tekst').trim(), 'tekst');
});

test('wetwacht: een nooit gesloten script eet niet de hele wereld maar stopt netjes', () => {
  assert.equal(wetwacht.zonderOpmaak('voor<script>open blijft open').trim(), 'voor');
});

test('wetwacht: een sluittag met attributen sluit ook', () => {
  assert.equal(wetwacht.zonderOpmaak('<script>x</script data-a="b">na').trim(), 'na');
});

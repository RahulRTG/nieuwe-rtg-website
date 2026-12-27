/* DE WEKKERMETER -- en of hij werkelijk iets onderscheidt.

   scripts/wekkers.js telt wat werk kan beginnen zonder dat iemand een pad
   opvraagt: een klok, een busabonnee, een webhook. De tredeproef bewijst de
   HTTP-kant; dit is wat daarnaast staat, en het is de gevaarlijkste vorm van
   "uit" -- het ziet er dicht uit en het draait.

   Zo'n meter kan op twee manieren liegen, en ze wijzen tegengesteld:

     TE HOOG   door een gat te melden dat er niet is. Dat deed hij ook: de
               koppeling keek alleen naar de DOMEINEN van een envelop, en een
               routebestand is een `ingang:`-knoop die daar per definitie niet
               in staat. Zeven route-bestanden met een timer heetten daardoor
               ongeschakeld terwijl ze de functie dragen waar hun routes bij
               horen. Toets 1.
     TE LAAG   door de restpost weg te verklaren. De bus en de database horen
               niet aan een functieschakelaar; een wekker die wel bij een
               functie hoort, verklaar je niet weg maar geef je een functie.
               Toets 3.

   Draai los: node --test test/wekkers.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('../scripts/wekkers');

const env = (id, domeinen, ophangbestanden = []) => ({ id, domeinen, ophangbestanden });

test('1. een routebestand wordt gevonden via zijn OPHANGBESTAND', () => {
  /* De fout die deze meter maakte. Een ingang staat nooit in de domeinenlijst
     van een envelop, dus alleen daarop matchen meldt zeven gaten die er niet
     zijn. */
  const envelopen = [env('supplier', ['domein:horeca'], ['server/routes/supplier.js'])];
  assert.deepEqual(W.functiesVoorBestand('server/routes/supplier.js', envelopen), ['supplier']);
});

test('2. een kernbestand wordt gevonden via zijn DOMEIN', () => {
  const envelopen = [env('member', ['domein:gewoonten'], ['server/routes/member.js'])];
  assert.deepEqual(W.functiesVoorBestand('server/kern/gewoonten/index.js', envelopen), ['member']);
  assert.deepEqual(W.functiesVoorBestand('server/kern/vonk/index.js', envelopen), [],
    'en een bestand dat in geen enkele envelop zit, hoort leeg terug te komen');
});

test('3. de patronen zijn smal en dragen alle drie een naam', () => {
  /* Een patroon dat alles vangt, meldt honderden wekkers die er geen zijn, en
     dan wordt de lijst weggekeken. Deze toets houdt vast dat elk patroon een
     soort en een uitleg draagt, en dat ze op de echte vorm passen. */
  assert.ok(W.PATRONEN.length >= 2);
  for (const p of W.PATRONEN) {
    assert.ok(p.soort && p.wat, 'elk patroon draagt een soort en een uitleg');
    assert.ok(p.rx instanceof RegExp);
  }
  const klok = W.PATRONEN.find(p => p.soort === 'KLOK');
  assert.ok('  timer = setInterval(veeg, 30000);'.match(klok.rx), 'de klok herkent een echte setInterval');
  assert.ok(!'const setIntervalNaam = 1;'.match(new RegExp(klok.rx.source)),
    'en niet een naam die er alleen op lijkt');
});

test('3b. een ingang die het werk van een functie doet, telt NIET als verklaard', () => {
  /* De gevaarlijkste beweging in deze lijst: een gat dichtplakken met een
     reden. `vertegenwoordigt` zegt "deze ingang DOET wat een functie doet en
     komt niet langs haar schakelaar" -- dat is een bevinding, geen uitzondering,
     en hij hoort in een eigen teller die niet daalt door er tekst bij te
     schrijven. */
  const lijst = require('../scripts/lib/wekker-verklaringen');
  const met = lijst.filter(v => v.vertegenwoordigt);
  assert.ok(met.length, 'er zijn zulke ingangen (vandaag: smtp-in, imap, stun)');
  const R = require('../server/functies/register');
  for (const v of met) {
    assert.ok(R.OP_ID[v.vertegenwoordigt],
      'de genoemde functie bestaat: ' + v.vertegenwoordigt + ' (' + v.bestand + ')');
    assert.ok(v.reden && v.reden.length > 25, 'en er staat bij wat er dan misgaat');
  }
});

test('3c. de METING zelf telt de bevindingen, en ze zijn niet weg te schrijven', () => {
  /* Twee mutaties veranderden de meting zonder dat een toets zakte: de
     vertegenwoordigers bij de verklaarde gevallen tellen (3 -> 0) en het
     LUISTERAAR-patroon weghalen (62 -> 51 ingangen). Allebei zien er in de ratel
     uit als VOORUITGANG, want die telt omlaag. Precies de faalvorm waar deze
     hele meetronde tegen bestaat: preciezer worden mag nooit betekenen dat je
     de bevinding verstopt.

     Deze toets draait de echte meting -- hij leest bestanden, hij start niets --
     en houdt twee dingen vast: elke verklaarde vertegenwoordiger die als ingang
     wordt gevonden, telt ook in de bevinding; en de vier soorten worden alle
     vier gevonden. */
  const r = W.meet();
  const gevonden = new Set(r.lijst.map(w => w.bestand));
  const genoemd = r.functieUitMaarUitvoerbaarLijst.join(' | ');
  for (const v of require('../scripts/lib/wekker-verklaringen')) {
    if (!v.vertegenwoordigt || !gevonden.has(v.bestand)) continue;
    assert.ok(genoemd.includes(v.bestand),
      'een ingang die het werk van een functie doet, hoort in de bevinding: ' + v.bestand);
  }
  assert.ok(r.functieUitMaarUitvoerbaar > 0, 'en dat getal staat vandaag niet op nul');

  /* De vier soorten. Verdwijnt er een patroon, dan verdwijnen zijn ingangen uit
     het beeld en daalt elk getal -- zonder dat er iets is opgelost. */
  for (const soort of ['KLOK', 'BUS', 'LUISTERAAR', 'WERKER']) {
    assert.ok(r.perSoort[soort] > 0, 'de soort ' + soort + ' wordt nog gevonden');
  }
  /* En de drie eigen servers van dit huis, met naam: een IMAP-server, een
     SMTP-ontvanger en een STUN-server zijn deuren die geen /api/ dragen. */
  for (const b of ['server/imap-server.js', 'server/smtp-in-server.js', 'server/stun.js']) {
    assert.ok(gevonden.has(b), 'deze ingang hoort gevonden te worden: ' + b);
  }
});

test('4. de verklaringen dragen allemaal een reden', () => {
  /* Een verklaringenlijst zonder redenen is een skiplijst, en die groeit tot de
     meter niets meer meet. */
  const lijst = require('../scripts/lib/wekker-verklaringen');
  assert.ok(lijst.length, 'de lijst bestaat');
  for (const v of lijst) {
    assert.match(v.bestand, /^server\//, 'een verklaring wijst een echt bestand aan: ' + v.bestand);
    assert.ok(v.reden && v.reden.length > 25, 'en legt uit waarom: ' + v.bestand);
  }
});

/* ============================================================================
   DE VOLGORDE: WEKKERS.json alleen naast een verse ACTIVERING.json.

   In .github/workflows/ronde.yml ververst `activering:vast` de envelopen een stap
   voor `wekkers:vast`. Draaide de meter los, of voor zijn producent, dan legde
   hij de code van vandaag vast tegen de envelopen van een andere dag -- en
   WEKKERS.json is werkelijk eens gestempeld voor de ACTIVERING.json die er nu
   naast staat. Een geldige uitslag van het verkeerde experiment
   (BEWIJSMACHINE.md par. 6a). Het besluit staat in vastlegging(); de commit gaat
   erin, zodat deze toets niet van de stand van de werkboom afhangt.
   ========================================================================== */
test('5. een ACTIVERING.json die niet vers is voor HEAD, wordt niet vastgelegd', () => {
  const op = '2026-12-20T10:00:00.000Z';
  const act = stempel => ({ stempel, envelopen: [] });
  for (const [geval, stempel] of [
    ['geen stempel', undefined],
    ['geen commit', { op, commit: null, boomVuil: false }],
    ['vuile boom', { op, commit: 'abc1234', boomVuil: true, instrument: 'scripts/activering.js' }],
    ['een commit die hier niet bestaat', { op, commit: '0000000', boomVuil: false, instrument: 'scripts/activering.js' }]
  ]) {
    const uit = W.vastlegging(act(stempel), 'abc1234');
    assert.equal(uit.ok, false, geval);
    assert.match(uit.reden, /ACTIVERING\.json is niet vers/, geval);
    assert.equal(uit.tekst, undefined, geval + ': er is niets om te schrijven');
  }
  const vers = W.vastlegging(act({ op, commit: 'abc1234', boomVuil: false, instrument: 'scripts/activering.js' }), 'abc1234');
  assert.equal(vers.ok, true, vers.reden);
  const j = JSON.parse(vers.tekst);
  assert.equal(j.hoe, 'npm run wekkers:vast');
  assert.ok(j.stempel && j.stempel.op, 'het register draagt zijn eigen stempel');
  assert.equal(j.wekkers, vers.r.wekkers, 'en de meting die net is gedaan');
});

test('5b. schrijven gebeurt alleen onder de vlag, en alleen wat vastlegging() goedkeurde', () => {
  /* De weigering hierboven is waardeloos als de aanroep eromheen loopt. In de
     bron staat precies een schrijfplek, en die schrijft `uit.tekst` na een
     geslaagde vastlegging(); een gezakte geeft afsluitcode 1. */
  const fs = require('node:fs');
  const path = require('node:path');
  const { zonderCommentaar } = require('../scripts/lib/bron');
  const bron = zonderCommentaar(fs.readFileSync(path.join(__dirname, '..', 'scripts', 'wekkers.js'), 'utf8'));
  assert.equal((bron.match(/writeFileSync\s*\(/g) || []).length, 1);
  assert.match(bron, /argv\.includes\('--vastleggen'\)\)\s*\{\s*const uit = vastlegging\(leesActivering\(\)\);\s*if \(!uit\.ok\) \{[^}]*process\.exitCode = 1;\s*\} else \{\s*fs\.writeFileSync\(path\.join\(WORTEL, 'WEKKERS\.json'\), uit\.tekst\);/);
});

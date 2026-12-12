/* HET A11Y-OORDEEL OVER OPGEDEELDE METINGEN.

   De a11y-scan is opgedeeld over vier runners, en dat mocht alleen omdat zijn
   oordeel is losgemaakt van zijn meting (scripts/lib/a11yoordeel.js). Deze toets
   bewaakt de reden waarom dat nodig was, en hij doet dat zonder browser: het
   oordeel is een pure functie over tellingen.

   WAT ER FOUT KON GAAN, en dat is geen theorie maar de hele aanleiding: het
   budget in A11Y-INGELOGD.json geldt over de HELE ronde. Vier delen die elk hun
   eigen kwart tegen dat budget leggen, laten met z'n vieren vier keer zoveel
   door en melden alle vier groen. Daarom telt telOp() eerst op en velt veld()
   daarna een keer.

   MUTATIES die zijn gedraaid (LAT.md regel 2):
   - telOp() de contrastfouten laten NEMEN (max) in plaats van optellen
     -> "vier delen met elk een fout zijn samen vier fouten" ZAKT (RAAK)
   - in a11y-oordeel.js de schermtelling-controle uitgezet
     -> "een deel dat niets aflevert is geen groene ronde" ZAKT (RAAK)
   - veld() de zaakronde bij ingelogd laten optellen
     -> "elke ronde heeft zijn eigen grens" ZAKT (RAAK)

   Los: node --test test/a11yoordeel.test.js */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const vm = require('node:vm');
const oordeel = require('../scripts/lib/a11yoordeel');

/* Het echte register, want de grens die hier telt is de grens die de CI gebruikt. */
const GRENS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'A11Y-INGELOGD.json'), 'utf8'));
const scherm = () => ({
  states:Object.fromEntries(['uitgelogd','ingelogd','zaak'].map(n=>[n,{measured:true,structural:0,contrast:0}])),
  themes:Object.fromEntries(['champagne','bordeaux','royal'].map(n=>[n,{measured:true,structural:0,contrast:0}])),
  mobile:Object.fromEntries(['rechts','links'].map(n=>[n,{measured:true,viewportWidth:390,overflow:false,
    empty:false,barsOutside:0,mainActionDeclared:false,mainActionDefects:0}])),
  tablet:{measured:true,viewportWidth:834,overflow:false},
  touchTargets:{mobile:{measured:true,belowWcagMinimum:0,belowPremiumMinimum:0},
    tablet:{measured:true,belowWcagMinimum:0,belowPremiumMinimum:0}}
});

const deel = (n, { struct = 0, uit = 0, in_ = 0, zaak = 0, raak = 0, paginas = 67 } = {}) => ({
  deel: n + '/4', paginas, totaal: struct, raakTotaal: raak,
  schemaVersion:2,browser:{name:'chromium',version:'145.0.0.0'},
  routes:Object.fromEntries(Array.from({length:paginas},(_,i)=>['/proef/'+n+'/'+i,scherm()])),
  perRonde: [
    { naam: 'uitgelogd', struct: 0, contr: uit },
    { naam: 'ingelogd', struct: 0, contr: in_ },
    { naam: 'zaak', struct: 0, contr: zaak }
  ]
});

const bewezenDeel = (n, routes) => ({...deel(n, { paginas: routes.length }), schemaVersion:2,
  browser:{name:'chromium',version:'145.0.0.0'},
  routes:Object.fromEntries(routes.map(route=>[route,scherm()]))});

/* Voer het echte mobiele meetblok uit, niet een tweede implementatie ervan.
   Alleen de twee DOM-metingen zijn bestuurbaar; lus, teller, foutafhandeling
   en routeprojectie komen letterlijk uit de CI-producent. */
async function mobieleRaakproef(uitkomsten) {
  const bron = fs.readFileSync(path.join(__dirname, '..', 'scripts/a11y.js'), 'utf8');
  const begin = "    if (hand !== 'rechts') continue;   // het raakvlak hangt niet van de hand af";
  const einde = '\n  }\n  await telefoon.close();';
  const van = bron.indexOf(begin), tot = bron.indexOf(einde, van);
  assert.ok(van >= 0 && tot > van, 'de productie-meetlus moet exact vindbaar blijven');
  assert.equal(bron.indexOf(begin, van + begin.length), -1, 'geen tweede mobiele meetlus');
  const paden = Object.keys(uitkomsten), oproepen = [];
  const context = {
    paden, hand: 'rechts', raakTotaal: 0,
    routes: Object.fromEntries(paden.map(pad => [pad, { touchTargets: {} }])),
    tel: {}, RAAK: 'wcag', PREMIUM_RAAK: 'premium', raakvlak: { GRENS: 24 },
    console: { log() {}, error() {} },
    async hermeet(tel, soort) {
      const pad = paden[Math.floor(oproepen.length / 2)];
      oproepen.push([pad, soort]);
      const uit = uitkomsten[pad][soort];
      if (uit instanceof Error) throw uit;
      return { klein: uit };
    }
  };
  await vm.runInNewContext('(async () => { for (const pad of paden) {\n' +
    bron.slice(van, tot) + '\n} })()', context);
  return { context, oproepen };
}

test('mobiele raakvlakproductie bewaart een volledige gezonde meting', async () => {
  const { context, oproepen } = await mobieleRaakproef({
    '/eerste': { wcag: [], premium: [] }, '/volgende': { wcag: [], premium: [] }
  });
  assert.equal(context.raakTotaal, 0);
  assert.deepEqual(oproepen, [['/eerste', 'wcag'], ['/eerste', 'premium'], ['/volgende', 'wcag'], ['/volgende', 'premium']]);
  for (const pad of context.paden) {
    const uit = context.routes[pad].touchTargets.mobile;
    assert.equal(uit.measured, true);
    assert.equal(uit.belowWcagMinimum, 0);
    assert.equal(uit.belowPremiumMinimum, 0);
  }
  assert.deepEqual(oordeel.veld({ raakTotaal: context.raakTotaal }, GRENS).fouten, []);
});

test('mobiele raakvlakproductie telt echte WCAG-vondsten over routes op', async () => {
  const { context } = await mobieleRaakproef({
    '/eerste': { wcag: ['klein-a', 'klein-b'], premium: ['klein-a', 'klein-b'] },
    '/volgende': { wcag: ['klein-c'], premium: ['klein-c'] }
  });
  assert.equal(context.raakTotaal, 3);
  assert.equal(context.routes['/eerste'].touchTargets.mobile.belowWcagMinimum, 2);
  assert.equal(context.routes['/volgende'].touchTargets.mobile.belowWcagMinimum, 1);
  assert.match(oordeel.veld({ raakTotaal: context.raakTotaal }, GRENS).fouten.join(' '), /3 raakvlak\(ken\)/);
});

test('mobiele raakvlakproductie verliest geen WCAG-vondst als de premiumproef faalt', async () => {
  const { context, oproepen } = await mobieleRaakproef({
    '/eerste': { wcag: ['al-gemeten-klein'], premium: new Error('premium-meetfout') },
    '/volgende': { wcag: [], premium: [] }
  });
  assert.deepEqual(oproepen, [['/eerste', 'wcag'], ['/eerste', 'premium'], ['/volgende', 'wcag'], ['/volgende', 'premium']],
    'de fout mag ook de volgende route niet uit de scan halen');
  assert.equal(context.raakTotaal, 1, 'de reeds gemeten WCAG-fout blijft meetellen');
  const mislukt = context.routes['/eerste'].touchTargets.mobile;
  assert.equal(mislukt.measured, false, 'een mislukte premiumproef is geen volledig bewijs');
  assert.equal(mislukt.belowWcagMinimum, 1, 'het bekende deelresultaat blijft in het ruwe bewijs');
  assert.equal(mislukt.error, 'premium-meetfout');
  assert.equal(context.routes['/volgende'].touchTargets.mobile.measured, true);
  assert.match(oordeel.veld({ raakTotaal: context.raakTotaal }, GRENS).fouten.join(' '), /1 raakvlak\(ken\)/);
});

test('vier schone delen zijn samen een schone ronde', () => {
  const samen = oordeel.telOp([deel(1), deel(2), deel(3), deel(4)]);
  assert.equal(samen.paginas, 268);
  const uit = oordeel.veld(samen, GRENS);
  assert.deepEqual(uit.fouten, []);
});

/* DIT IS DE TOETS WAAR HET OM BEGONNEN IS. Vier delen met elk EEN contrastfout
   ingelogd: per deel is dat een tegen een budget van nul -- ook al fout, maar
   stel dat het budget ooit weer op 3 staat, dan komt elk deel er los doorheen en
   de ronde niet. Opgeteld zijn het er vier, en dat hoort het cijfer te zijn. */
test('vier delen met elk een fout zijn samen vier fouten, niet een', () => {
  const samen = oordeel.telOp([1, 2, 3, 4].map(n => deel(n, { in_: 1 })));
  const ingelogd = samen.perRonde.find(r => r.naam === 'ingelogd');
  assert.equal(ingelogd.contr, 4, 'de delen worden opgeteld en niet vergeleken');
  const ruim = JSON.parse(JSON.stringify(GRENS));
  ruim.ingelogd.contrast = 3;          // een budget waar EEN deel wel onder blijft
  const perDeel = oordeel.veld(oordeel.telOp([deel(1, { in_: 1 })]), ruim);
  assert.deepEqual(perDeel.fouten, [], 'een deel alleen komt onder dat budget door');
  const heleRonde = oordeel.veld(samen, ruim);
  assert.equal(heleRonde.fouten.length, 1, 'de hele ronde komt er niet doorheen -- en dat is het punt');
  assert.match(heleRonde.fouten[0], /4 contrastfouten ingelogd/);
});

test('elke ronde heeft zijn eigen grens', () => {
  /* Een fout in de zaakronde mag niet wegvallen tegen ruimte bij ingelogd, en
     andersom. Met alle grenzen op nul betekent dat: allebei apart gemeld. */
  const samen = oordeel.telOp([deel(1, { zaak: 2 }), deel(2, { in_: 1 }), deel(3), deel(4)]);
  const uit = oordeel.veld(samen, GRENS);
  assert.equal(uit.fouten.length, 2);
  assert.ok(uit.fouten.some(f => /contrastfouten ingelogd/.test(f)));
  assert.ok(uit.fouten.some(f => /in de zaakronde/.test(f)));
});

test('structuur en raakvlak tellen ook over de delen heen', () => {
  const struct = oordeel.veld(oordeel.telOp([deel(1, { struct: 1 }), deel(2), deel(3), deel(4)]), GRENS);
  assert.match(struct.fouten.join(' '), /1 structurele overtreding/);
  const raak = oordeel.veld(oordeel.telOp([deel(1), deel(2, { raak: 3 }), deel(3), deel(4)]), GRENS);
  assert.match(raak.fouten.join(' '), /3 raakvlak\(ken\)/);
});

test('per-schermmetingen worden uniek samengevoegd en duplicaten blijven zichtbaar', () => {
  const schoon=oordeel.telOp([bewezenDeel(1,['/apps/a.html']),bewezenDeel(2,['/apps/b.html'])]);
  assert.deepEqual(Object.keys(schoon.routes).sort(),['/apps/a.html','/apps/b.html']);
  assert.deepEqual(schoon.routeIssues,[]);
  const dubbel=oordeel.telOp([bewezenDeel(1,['/apps/a.html']),bewezenDeel(2,['/apps/a.html'])]);
  assert.deepEqual(dubbel.routeIssues,['DUPLICATE_ROUTE:/apps/a.html']);
  const legacy=deel(1);delete legacy.browser;delete legacy.routes;delete legacy.schemaVersion;
  const oud=oordeel.telOp([legacy]);
  assert.deepEqual(oud.routeIssues,['BROWSER_IDENTITY_MISSING:1/4','ROUTE_EVIDENCE_MISSING:1/4']);
});

/* En de andere kant: het oordeel over EEN hele ronde (zoals `npm run a11y`
   lokaal draait) moet exact hetzelfde zeggen als over vier delen die samen
   dezelfde tellingen dragen. Anders meten de twee wegen iets anders. */
test('vier delen zeggen hetzelfde als een hele ronde met dezelfde tellingen', () => {
  const samen = oordeel.veld(oordeel.telOp([deel(1, { in_: 2 }), deel(2, { zaak: 1 }), deel(3), deel(4)]), GRENS);
  const heel = oordeel.veld({
    paginas: 268, totaal: 0, raakTotaal: 0,
    perRonde: [{ naam: 'uitgelogd', struct: 0, contr: 0 },
      { naam: 'ingelogd', struct: 0, contr: 2 }, { naam: 'zaak', struct: 0, contr: 1 }]
  }, GRENS);
  assert.deepEqual(samen.fouten, heel.fouten);
  assert.equal(samen.samenvatting, heel.samenvatting);
});

/* De poort van scripts/a11y-oordeel.js zelf: hij weigert te oordelen over een
   ronde met een gat. Drie delen die samen 201 schermen zagen terwijl er 268
   zijn, is geen groene ronde maar een kapotte opstelling. */
test('een deel dat niets aflevert is geen groene ronde', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'a11ydeel-'));
  try {
    for (const n of [1, 2, 3]) fs.writeFileSync(path.join(map, 'deel-' + n + '.json'), JSON.stringify(deel(n)));
    const drie = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'a11y-oordeel.js'), map],
      { encoding: 'utf8' });
    assert.equal(drie.status, 1, 'drie van de vier delen hoort te zakken');
    assert.match(drie.stderr, /zagen 201 schermen/);

    const leeg = fs.mkdtempSync(path.join(os.tmpdir(), 'a11yleeg-'));
    const geen = spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'a11y-oordeel.js'), leeg],
      { encoding: 'utf8' });
    assert.equal(geen.status, 1, 'nul metingen hoort te zakken');
    assert.match(geen.stderr, /geen metingen gevonden/);
    fs.rmSync(leeg, { recursive: true, force: true });
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
  }
});

/* En het aantal delen zelf, want een ronde waarin deel 4 nooit startte laat de
   schermtelling ook kloppen zodra iemand de delen anders verdeelt. */
test('minder metingen dan beloofde delen zakt', () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'a11yaantal-'));
  try {
    for (const n of [1, 2, 3, 4]) fs.writeFileSync(path.join(map, 'deel-' + n + '.json'), JSON.stringify(deel(n)));
    fs.unlinkSync(path.join(map, 'deel-4.json'));
    const r = spawnSync(process.execPath,
      [path.join(__dirname, '..', 'scripts', 'a11y-oordeel.js'), map, '--delen=4'], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /3 meting\(en\) gevonden terwijl er 4 delen beloofd zijn/);
  } finally {
    fs.rmSync(map, { recursive: true, force: true });
  }
});

test('het bereik van de echte scanner bevat ook alle publieke HTML-bronnen', () => {
  const script=path.join(__dirname,'..','scripts','a11y.js');
  const bron=fs.readFileSync(script,'utf8');
  const eind=bron.indexOf('/* OPGEDEELD METEN');
  assert.ok(eind>0);
  const context={require:require('node:module').createRequire(script),__dirname:path.dirname(script),process,console};
  const routes=vm.runInNewContext(bron.slice(0,eind)+'\nALLE_PAGINAS;',context);
  const verwacht=require('../scripts/lib/schermbronnen').selectie('html-bronnen').documenten.map(d=>d.route);
  assert.deepEqual([...routes].sort(),verwacht.sort());
  for(const route of ['/','/explore/','/site/werelden/travelos.html','/site/passen/rtg-pass.html'])
    assert.ok(routes.includes(route),route+' ontbreekt');
});

test('alle unieke actuele routes leveren wel een controleerbaar totaaloordeel', () => {
  const routes=require('../scripts/lib/schermbronnen').selectie('html-bronnen').documenten.map(d=>d.route);
  const map=fs.mkdtempSync(path.join(os.tmpdir(),'a11yvolledig-'));
  try {
    const samengevoegd=path.join(map,'samengevoegd-uit.json');
    const delen=[[],[],[],[]];
    routes.forEach((route,index)=>delen[index%4].push(route));
    delen.forEach((groep,index)=>fs.writeFileSync(path.join(map,`deel-${index+1}.json`),
      JSON.stringify(bewezenDeel(index+1,groep))));
    const r=spawnSync(process.execPath,
      [path.join(__dirname,'..','scripts','a11y-oordeel.js'),map,'--delen=4','--meting='+samengevoegd],{encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,new RegExp(routes.length+' schermen in DRIE staten'));
    const meting=JSON.parse(fs.readFileSync(samengevoegd,'utf8'));
    assert.equal(meting.paginas,routes.length);
    assert.equal(Object.keys(meting.routes).length,routes.length);
    assert.deepEqual(meting.routeIssues,[]);
  } finally { fs.rmSync(map,{recursive:true,force:true}); }
});

test('alleen appdocumenten en 404 mogen niet als een volledige a11y-ronde slagen', () => {
  const routes=require('../scripts/schermen').alleSchermen().concat(['/site/404.html']);
  const map=fs.mkdtempSync(path.join(os.tmpdir(),'a11y-oud-bereik-'));
  try {
    fs.writeFileSync(path.join(map,'oud.json'),JSON.stringify(bewezenDeel(1,routes)));
    const r=spawnSync(process.execPath,[path.join(__dirname,'..','scripts','a11y-oordeel.js'),map],{encoding:'utf8'});
    assert.equal(r.status,1,'de publieke voordeur ontbreekt en moet het oordeel tegenhouden');
    assert.match(r.stderr,/schermen|ontbrekend/);
  } finally { fs.rmSync(map,{recursive:true,force:true}); }
});

for(const [naam,wijzig,patroon] of [
  ['tablet-raakvlak',r=>{r.touchTargets.tablet.belowWcagMinimum=1;},/tablet/],
  ['tablet-overloop',r=>{r.tablet.overflow=true;},/tablet/],
  ['telefoon-overloop',r=>{r.mobile.links.overflow=true;},/telefoon/],
  ['themacontrast',r=>{r.themes.royal.contrast=1;},/royal/],
  ['ontbrekende tabletmeting',r=>{delete r.tablet;},/onvolledig/],
  ['mislukte mobiele meting',r=>{r.mobile.rechts.measured=false;},/onvolledig/]
]) test('het gezamenlijke oordeel weigert '+naam,()=>{
  const d=bewezenDeel(1,['/proef']);wijzig(d.routes['/proef']);
  assert.match(oordeel.veld(oordeel.telOp([d]),GRENS).fouten.join('\n'),patroon);
});

test('een themabudget geldt over de hele ronde, ook bij opdelen',()=>{
  const delen=[1,2,3,4].map(n=>{const d=bewezenDeel(n,['/proef/'+n]);d.routes['/proef/'+n].themes.royal.contrast=1;return d;});
  const grens=structuredClone(GRENS);grens.themas.royal=3;
  assert.deepEqual(oordeel.veld(delen[0],grens).fouten,[]);
  assert.match(oordeel.veld(oordeel.telOp(delen),grens).fouten.join('\n'),/4 contrastfouten.*royal/);
});

test('een los scandeel kan geen eigen groen oordeel afleveren',()=>{
  const r=spawnSync(process.execPath,[path.join(__dirname,'..','scripts','a11y.js'),'--deel=1/330'],{encoding:'utf8'});
  assert.equal(r.status,2);assert.match(r.stderr,/deel vereist --meting/);
});

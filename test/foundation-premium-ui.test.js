/* De Foundation is één ervaring: elk los hulpmiddel, School, Klas en Campus
   draagt dezelfde premiumlaag. Deze toets voorkomt dat een nieuwe pagina als
   visueel eiland verschijnt of dat mobiel opnieuw buiten beeld groeit. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const HUIS = path.join(ROOT, 'public', 'apps', 'foundation');
const htmlBestanden = fs.readdirSync(HUIS).filter((naam) => naam.endsWith('.html')).sort();
const css = fs.readFileSync(path.join(HUIS, 'premium.css'), 'utf8');
const js = fs.readFileSync(path.join(HUIS, 'premium.js'), 'utf8');
const hub = fs.readFileSync(path.join(HUIS, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(HUIS, 'sw.js'), 'utf8');

const {soort}=require('../scripts/lib/desktop-ds-varianten');
function gedeeldeVorm(html, naam) {
  if (!/<html[^>]*\bdata-ds(?:[\s>]|=)/.test(html)) return /href="premium\.css"/.test(html) && /src="premium\.js"/.test(html);
  const vorm=/href="\/fonts\/fonts\.css"/.test(html) && /href="\/ds\/rtg-ds\.css"/.test(html)
    && /class="[^"\n]*\bds-scherm\b/.test(html) && /data-rtg-world="foundation"/.test(html)
    && !/<style\b|href="(?:premium|stijl)\.css"|href="\/shared\/[^"\n]*\.css"/.test(html);
  if (soort('/apps/foundation/'+naam)==='hulpruimte') return vorm
    && /\bds-hulpruimte\b/.test(html) && /<title>Wegwijzer<\/title>/.test(html)
    && /src="\/shared\/uitstap\.js"/.test(html) && !/src="(?:\/ds\/shell\.js|premium\.js|\/shared\/rtg-world-desktop\.js)"/.test(html);
  return vorm && /src="\/ds\/shell\.js"/.test(html);
}

test('een DS-vlag alleen vervangt geen volledige Foundation-presentatie', () => {
  const ds = fs.readFileSync(path.join(HUIS, 'studie.html'), 'utf8');
  assert.equal(gedeeldeVorm(ds), true);
  for (const mist of ['/fonts/fonts.css', '/ds/rtg-ds.css', '/ds/shell.js'])
    assert.equal(gedeeldeVorm(ds.replace(mist, '/ontbreekt')), false, mist);
  assert.equal(gedeeldeVorm(ds.replace('</head>', '<link href="premium.css" rel="stylesheet"></head>')), false);
  assert.equal(gedeeldeVorm(ds.replace('</head>', '<style>body{}</style></head>')), false);
  assert.equal(gedeeldeVorm(ds.replace('data-rtg-world="foundation"','data-rtg-world="living"')),false);
  for(const naam of ['onveilig.html','wegwijzer.html']){
    const hulp=fs.readFileSync(path.join(HUIS,naam),'utf8');assert.equal(gedeeldeVorm(hulp,naam),true);
    assert.equal(gedeeldeVorm(hulp.replace('/shared/uitstap.js','/ontbreekt'),naam),false);
    assert.equal(gedeeldeVorm(hulp.replace('</head>','<script src="/ds/shell.js"></script></head>'),naam),false);
  }
});

test('elk Foundation-scherm draagt de gedeelde premiumlaag', () => {
  assert.ok(htmlBestanden.length >= 70, 'de toets hoort het volledige Foundation-huis te bewaken');
  const zonderCss = htmlBestanden.filter((naam) => !gedeeldeVorm(fs.readFileSync(path.join(HUIS, naam), 'utf8'), naam));
  assert.deepEqual(zonderCss, [], 'zonder gedeelde vorm: ' + zonderCss.join(', '));
});

test('de premiumtaal bewaart goud, veiligheid en één beslissend actieaccent', () => {
  for (const kleur of ['--rtf-ink:#08090c', '--rtf-blue:#164a98', '--rtf-gold:#c39b4a', '--rtf-crimson:#a6002f', '--rtf-safe:#63d587']) {
    assert.ok(css.toLowerCase().includes(kleur), kleur + ' ontbreekt');
  }
  assert.match(css, /\.knop,\.doorgaan\{[^]*var\(--rtf-crimson\)/);
  assert.match(css, /\.veilig,\.school-veilig/);
});

test('hubtegels kunnen op telefoon niet door hun tekst uit het raster groeien', () => {
  assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /body\.rtg-stijl \.tile,\.tile\{[^]*min-width:0!important/);
  assert.match(css, /\.tile h2\{[^]*text-overflow:ellipsis/);
  assert.match(js, /icoon\.dataset\.code/);
});

test('de editorial entree houdt groei, gratis toegang en een veilige gezinsomgeving bij elkaar', () => {
  const projectie = fs.readFileSync(path.join(ROOT, 'public/shared/rtg-world-home.js'), 'utf8');
  const woorden = fs.readFileSync(path.join(ROOT, 'public/shared/rtg-world-home-copy.js'), 'utf8');
  assert.match(hub, /data-wh-foundation/);
  assert.match(projectie, /text\('grow'\)/);
  assert.match(projectie, /text\('free'\)/);
  assert.match(woorden, /Ruimte om te groeien\./);
  assert.match(woorden, /Altijd 100% gratis/);
  assert.match(hub, /FoundationOS is en blijft 100% gratis\./);
  assert.match(hub, /Veilige gezinsomgeving/);
  assert.doesNotMatch(hub, /const AVATARS = \['',''/);
});

test('de nieuwe vorm blijft ook offline onderdeel van de Foundation-schil', () => {
  assert.match(sw, /foundation\/premium\.css/);
  assert.match(sw, /foundation\/premium\.js/);
  assert.match(sw, /const CACHE = 'rtf-premium-foundation-/);
  assert.match(sw, /k\.startsWith\('rtf-premium-foundation-'\) && k !== CACHE/,
    'Foundation mag bij activeren niet de offline cache van RTG wissen');
});

/* DE HERITAGE-ROUTEKAART IS FAIL-CLOSED.
   Een nieuw echt scherm mag niet ongemerkt een vijfde kleur erven en een oude
   redirect mag geen tweede productoppervlak worden. Daarom wordt het manifest
   hier tegen de werkelijke HTML-boom gehouden: 299 schermen, 20 doorwijzers,
   ieder exact eenmaal. Kantoor-PDA en Zorgbalie waren al aliases volgens
   SCHERMEIGENAAR.json en hun meta/JS; hun overbodige basis-loader maakte hen
   geen productschermen. De totale boom blijft 319 documenten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const identiteit = require('../public/shared/rtg-world-identity.js');

const WORTEL = path.join(__dirname, '..');
const APPS = path.join(WORTEL, 'public', 'apps');

function htmlBestanden(map) {
  return fs.readdirSync(map, { withFileTypes: true }).flatMap((item) => {
    const volledig = path.join(map, item.name);
    if (item.isDirectory()) return htmlBestanden(volledig);
    return item.name.endsWith('.html') ? [volledig] : [];
  });
}

function route(bestand) {
  return '/' + path.relative(path.join(WORTEL, 'public'), bestand).split(path.sep).join('/');
}

const BESTANDEN = htmlBestanden(APPS).sort();
const ALLE_ROUTES = BESTANDEN.map(route).sort();
const isDoorwijzer = (bestand) => /<meta\b[^>]*http-equiv=["']refresh["']/i.test(fs.readFileSync(bestand, 'utf8'));
const ECHTE_ROUTES = BESTANDEN.filter((bestand) =>
  !isDoorwijzer(bestand)).map(route).sort();
const DOORWIJZERS = BESTANDEN.filter(isDoorwijzer).map(route).sort();

test('het manifest dekt 299 echte schermen en 20 redirects precies eenmaal', () => {
  /* DE MUTATIE: voeg een HTML-scherm toe zonder manifestregel, of zet één pad
     in twee werelden. De setvergelijking of de lengtetoets moet dan zakken. */
  const echtManifest = identiteit.VALUES.flatMap((wereld) => identiteit.MANIFEST[wereld]);
  const allesManifest = echtManifest.concat(identiteit.REDIRECTS);

  assert.equal(BESTANDEN.length, 319, 'de appboom hoort 319 HTML-bestanden te bevatten');
  assert.equal(ECHTE_ROUTES.length, 299, 'exact 299 blijvende schermen');
  assert.equal(DOORWIJZERS.length, 20, 'exact 20 oude adressen horen doorwijzers te blijven');
  assert.equal(echtManifest.length, 299, 'het vierwereldenmanifest hoort 299 schermen te bevatten');
  assert.deepEqual(identiteit.VALUES, ['living', 'travel', 'work', 'foundation'],
    'Core ondersteunt de werelden maar mag geen vijfde zichtbare wereld zijn');
  assert.equal(identiteit.REDIRECTS.length, 20, 'het redirectmanifest hoort 20 adressen te bevatten');
  assert.equal(new Set(allesManifest).size, allesManifest.length,
    'geen route mag in twee werelden of ook als redirect staan');
  assert.deepEqual(echtManifest.slice().sort(), ECHTE_ROUTES,
    'ieder blijvend scherm hoort exact één vaste wereldidentiteit te hebben');
  assert.deepEqual(identiteit.REDIRECTS.slice().sort(), DOORWIJZERS,
    'doorwijzers horen apart en volledig in het manifest te staan');
  assert.deepEqual(allesManifest.slice().sort(), ALLE_ROUTES,
    'manifest en fysieke appboom horen dezelfde routes te bevatten');
  const owners = JSON.parse(fs.readFileSync(path.join(WORTEL, 'SCHERMEIGENAAR.json'))).schermen;
  assert.deepEqual(Object.entries(owners).filter(([, value]) => value.rol === 'alias')
    .map(([pad]) => '/' + pad).sort(), DOORWIJZERS,
  'de bestaande alias-eigenaar, meta-doorverwijzing en wereldidentiteit moeten overeenkomen');
});

test('de bestaande coveragelezer leidt redirectprofielen af zonder nieuwe schermen of signatures', () => {
  const screens = require('../scripts/lib/experience/coverage').screenInventory(WORTEL);
  assert.equal(screens.length, 319);
  assert.deepEqual(screens.filter((screen) => screen.profile === 'redirect').map((screen) => screen.route).sort(), DOORWIJZERS);
  assert.deepEqual(screens.filter((screen) => screen.profile === 'interface').map((screen) => screen.route).sort(), ECHTE_ROUTES);
  assert.equal(screens.every((screen) => screen.profile !== 'redirect' || screen.owner.rol === 'alias'), true);
});

test('bestaande expliciete body-werelden spreken het manifest niet tegen', () => {
  /* DE MUTATIE: verplaats camera naar Work terwijl camera.html living zegt. */
  const afwijkingen = [];
  for (const bestand of BESTANDEN) {
    const verwacht = identiteit.classify(route(bestand));
    if (verwacht === 'redirect') continue;
    const html = fs.readFileSync(bestand, 'utf8');
    const gevonden = /<body\b[^>]*\bdata-rtg-world=["']([^"']+)["']/i.exec(html);
    if (gevonden && verwacht !== gevonden[1]) {
      afwijkingen.push(route(bestand) + ': body=' + gevonden[1] +
        ', manifest=' + verwacht);
    }
  }
  assert.deepEqual(afwijkingen, [], 'expliciete schermidentiteit blijft de hoogste autoriteit');
});

function nepBody(begin) {
  const waarden = Object.assign({}, begin);
  return {
    hasAttribute: (naam) => Object.prototype.hasOwnProperty.call(waarden, naam),
    getAttribute: (naam) => Object.prototype.hasOwnProperty.call(waarden, naam) ? waarden[naam] : null,
    setAttribute: (naam, waarde) => { waarden[naam] = String(waarde); },
    waarden
  };
}

test('classificatie normaliseert adressen en toepassen bewaakt het centrale manifest', () => {
  assert.equal(identiteit.classify('https://rtg.example/apps/rtg.html?pas=rtg#nu'), 'living');
  assert.equal(identiteit.classify('/apps/'), 'living');
  assert.equal(identiteit.classify('/apps/foundation/'), 'foundation');
  assert.equal(identiteit.classify('/apps/onbekend.html'), null);
  assert.equal(identiteit.classify('/apps/wallet.html'), 'redirect');

  const leeg = nepBody();
  assert.equal(identiteit.apply({ body: leeg, defaultView: { location: { pathname: '/apps/reizen.html' } } }), 'travel');
  assert.equal(leeg.waarden['data-rtg-skin'], 'heritage');
  assert.equal(leeg.waarden['data-rtg-world'], 'travel');

  const eigen = nepBody({ 'data-rtg-world': 'living' });
  assert.equal(identiteit.apply({ body: eigen }, '/apps/kantoor.html'), 'work');
  assert.equal(eigen.waarden['data-rtg-world'], 'work', 'een route kan het centrale wereldmanifest niet overschrijven');
  assert.equal(eigen.waarden['data-rtg-skin'], 'heritage');
});

test('basis laadt de routekaart vroeg en het heritage-blad laat en uniek', () => {
  const bron = fs.readFileSync(path.join(WORTEL, 'public', 'shared', 'basis', 'basis-01.js'), 'utf8');
  assert.equal((bron.match(/\.src = '\/shared\/rtg-world-identity\.js'/g) || []).length, 1);
  assert.equal((bron.match(/voegBasisStijlToe\('\/shared\/rtg-heritage\.css', 'rtgHeritageCss'\)/g) || []).length, 1);
  assert.ok(bron.includes("getElementById('rtgWorldIdentityJs')"));
  assert.ok(bron.includes('document.getElementById(id)'), 'de gedeelde stijllader ontdubbelt ieder centraal blad op id');
  assert.ok(bron.indexOf('/shared/rtg-world-identity.js') < bron.indexOf('/shared/i18n.js'),
    'wereldidentiteit hoort voor de overige gedeelde lagen te starten');
  /* Op een scherm van het RTG Design System (html[data-ds]) laadt het
     heritage-blad helemaal niet (ONTWERPSYSTEEM.md par. 5); elders nog steeds
     pas na de identiteit. */
  assert.ok(/window\.RTGWorldIdentity\.apply\([\s\S]*finally \{ if \(!ds\) laadHeritageBlad\(\); \}/.test(bron),
    'de heritage-stylesheet hoort pas na de identiteit te worden toegevoegd, en niet op een ds-scherm');
});


test('de gedeelde werkruimte kent uitsluitend centraal toegewezen gebieden', () => {
  const identity = require('../public/shared/rtg-world-identity');
  for (const [area,world] of [['reizen','travel'],['living','living'],['foundation','foundation'],['kantoor','work'],['persoonlijk','work'],['random','work'],['constructor','work'],['toString','work'],['__proto__','work']])
    assert.equal(identity.classify('/apps/werkruimte.html?gebied='+area),world);
  assert.equal(identity.classify('/apps/kantoor.html?gebied=living'),'work','een willekeurige route kan niet van wereld wisselen');
});

test('het zichtbare palet volgt het voorste blad zonder de route-identiteit te wijzigen', () => {
  const body = nepBody({'data-rtg-world':'living','data-rtg-blad-wereld':'travel'}), doc = {body};
  assert.equal(identiteit.syncPalette(doc),'travel');
  assert.equal(body.waarden['data-rtg-palette'],'travel');
  body.setAttribute('data-rtg-frame-world','foundation');
  assert.equal(identiteit.syncPalette(doc),'foundation','een desktopvenster ligt boven het Pass-blad');
  body.setAttribute('data-rtg-frame-world','geen');
  assert.equal(identiteit.syncPalette(doc),'travel','sluiten herstelt het onderliggende blad');
  body.setAttribute('data-rtg-blad-wereld','geen');
  assert.equal(identiteit.syncPalette(doc),'living','zonder blad herstelt de routekleur');
  assert.equal(body.waarden['data-rtg-world'],'living','de vaste context blijft behouden');
});

/* HET MANIFEST IS OP DE GEDEELDE ROUTES EEN AFGELEIDE VAN MAPPEN.

   `MAPPEN` in de app-main-bundel is de enige lijst werelden (WERELD.md); daaruit
   wordt WERELDLIJST.md geschreven, met dezelfde lezer als hier
   (scripts/lib/wereldregister.js -- een tweede lezer zou LAT.md regel 4 zijn).
   Het MANIFEST hierboven kent daarnaast een vaste kamer per scherm. Waar ze
   allebei een route noemen, is het manifest dus geen tweede eigenaar maar een
   afgeleide die met MAPPEN moet kloppen. Zo niet, dan zegt de wereldbank "dit
   hoort in Foundation" en verft de Edge het scherm als Living -- dat gebeurde met
   Vrienden, die op 7 september naar FoundationOS verhuisde (WERELDEN.md) en in
   het manifest bleef hangen.

   De routes die ALLEEN in het manifest staan (een paar honderd: kassa's, PDA's,
   juridische pagina's, foundationschermen die niet in een wereldbank hangen)
   krijgen hier geen tweede eigenaar: MAPPEN zegt over hen niets, en deze toets
   verzint dat niet. Dat hun enige wereld uit het manifest komt is een bestaande
   spanning met WERELD.md, en hij staat hier genoemd in plaats van opgelost.

   Een verschil dat bewust is, draagt zijn reden. Een verklaring die niet meer
   nodig is, laat de toets ook zakken: een uitzondering die blijft liggen nadat
   haar grond verdween, dekt de volgende drift af. */
const reg = require('../scripts/lib/wereldregister');
const WERELD_VAN = { LivingOS: 'living', WorkOS: 'work', TravelOS: 'travel', FoundationOS: 'foundation' };
const STAND = 'een stand binnen de ledenapp en geen eigen pagina: /apps/app.html heeft een vaste kamer (living), ' +
  'terwijl MAPPEN de stand in de wereld zet waar de mens hem gebruikt';
const UITZONDERINGEN = {
  'TravelOS tab:reizen': STAND,
  'TravelOS tab:terplaatse': STAND,
  'FoundationOS tab:zorg': STAND
};

function vergelijkMetMappen(uitzonderingen) {
  const afwijkingen = [], gedeeld = new Set();
  for (const w of reg.WERELDEN) for (const item of w.items) {
    const los = reg.los(item);
    if (!los.url || !los.url.startsWith('/')) continue;
    const pad = reg.kaal(los.url.split(' ')[0]);
    gedeeld.add(pad);
    const sleutel = w.naam + ' ' + item, verwacht = WERELD_VAN[w.naam], manifest = identiteit.classify(pad);
    if (manifest === verwacht) {
      if (sleutel in uitzonderingen) afwijkingen.push(sleutel + ': verklaard maar klopt al; haal de uitzondering weg');
      continue;
    }
    const reden = uitzonderingen[sleutel];
    if (typeof reden !== 'string' || reden.trim().length < 20) {
      afwijkingen.push(sleutel + ' -> ' + pad + ': MAPPEN=' + verwacht + ', manifest=' + manifest +
        (sleutel in uitzonderingen ? ' (uitzondering zonder reden)' : ''));
    }
  }
  for (const sleutel of Object.keys(uitzonderingen)) {
    const [wereld, item] = sleutel.split(' ');
    if (!reg.WERELDEN.some((w) => w.naam === wereld && w.items.includes(item))) {
      afwijkingen.push(sleutel + ': verklaard maar staat niet (meer) in MAPPEN');
    }
  }
  return { afwijkingen, gedeeld };
}

test('manifest en MAPPEN zeggen hetzelfde over de routes die ze delen', () => {
  /* DE MUTATIES: zet /apps/geld.html in het manifest bij work (MAPPEN zegt
     LivingOS), zet foundation/vrienden terug bij living, of maak de reden van
     tab:zorg leeg. Elk van de drie hoort hier bij naam te verschijnen. */
  const { afwijkingen, gedeeld } = vergelijkMetMappen(UITZONDERINGEN);
  assert.ok(gedeeld.size >= 60, 'er horen gedeelde routes te zijn; gevonden: ' + gedeeld.size);
  assert.deepEqual(afwijkingen, [], 'MAPPEN is de wereldlijst; het manifest volgt waar het dezelfde route noemt');
});

test('de vergelijking ziet een verschuiving en een reden die ontbreekt', () => {
  /* Zelfijking: een uitzondering zonder reden en een verzonnen uitzondering
     horen allebei te zakken, anders is de toets hierboven blind. */
  const zonderReden = Object.assign({}, UITZONDERINGEN, { 'FoundationOS tab:zorg': '' });
  assert.match(vergelijkMetMappen(zonderReden).afwijkingen.join('\n'), /tab:zorg.*zonder reden/);
  const verzonnen = Object.assign({}, UITZONDERINGEN, { 'LivingOS link:geldcommand': STAND });
  assert.match(vergelijkMetMappen(verzonnen).afwijkingen.join('\n'), /geldcommand: verklaard maar klopt al/);
});

test('elk wereldbureau draagt de wereld die het manifest hem geeft', () => {
  const bureaus = ['/apps/foundation/index.html', '/apps/foundation/os-publiek.html',
    '/apps/kantoor.html', '/apps/reizen.html', '/apps/rtg.html', '/apps/wereld.html'];
  for (const pad of bureaus) {
    const bestand = BESTANDEN.find(bestand => route(bestand) === pad);
    assert.ok(bestand, pad + ' bestaat');
    const html = fs.readFileSync(bestand, 'utf8');
    const body = /<body\b[^>]*>/i.exec(html)[0];
    const thuis = /\bdata-rtg-world=["']([^"']+)["']/i.exec(body);
    assert.ok(thuis, pad + ' heeft een expliciete wereldidentiteit');
    assert.equal(thuis[1], identiteit.classify(pad), pad);
    const legacy = /\bdata-world-home=["']([^"']+)["']/i.exec(body);
    if (legacy) assert.equal(legacy[1], thuis[1], pad + ' heeft geen tegenstrijdige legacywereld');
  }
});

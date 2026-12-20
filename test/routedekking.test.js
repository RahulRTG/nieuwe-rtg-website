/* DE ROUTEDEKKING: 100% VAN ALLE ROUTES, EN HET PERSONEEL KAN HET NAKIJKEN.

   Draai los: node --experimental-sqlite --test test/routedekking.test.js

   WAT HIER BEWEZEN WORDT, en waarom elk stuk ervan nodig is.

   1. DE EENHEID. Een route is een METHODE plus een PATROON. Dat was eerst een
      PAD onder /api/, en die twee versimpelingen kostten samen twintig routes
      die het cijfer niet kende: zeven pagina-routes (waaronder de bundelroutes
      die elke pagina van het huis dragen) en dertien methode/pad-paren die
      samenvielen met hun buurman -- op /api/scim/v2/Users/:id zette een toets
      op GET ook DELETE, PATCH en PUT op groen.

   2. DE POORT. Elke route die deze server NU registreert, staat in DEKKING.json
      als bewezen aangeraakt. Dit is de toets die "altijd 100%" waarmaakt: wie
      een route toevoegt zonder toets, ziet deze zakken -- in de gewone suite, en
      zonder dat er een norm bestaat om de eis mee te verlagen.

   3. HET SCHERM. Het kantoor rekent met dezelfde functie als de poort, achter
      dezelfde deur als de rest van het kantoor.

   DE MUTATIES (LAT.md regel 2), alle vier gedaan en alle vier zag ik de JUISTE
   toets zakken:
     - de HEAD-gelijkstelling uit kern/routedekking.js halen  -> toets 2 zakt
     - de ALL-tak eruit halen (dus stil overslaan)            -> toets 4 zakt
     - Math.floor terug naar Math.round                       -> toets 5 zakt
     - een route bij de app zetten zonder hem in DEKKING.json -> toets 6 zakt
   Toets 6 is de belangrijkste van de vier: die is de poort zelf. */
// @rtg-registercontrole
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');

const WORTEL = path.join(__dirname, '..');
const rd = require('../server/kern/routedekking');

/* ---------------------------------------------------------------------------
   1-5. DE REKENKANT. Geen server nodig, dus scherp en snel.
   --------------------------------------------------------------------------- */

test('een route is een METHODE plus een patroon: GET en POST op één pad zijn twee routes', () => {
  const kaart = [{ pad: '/api/pasprijzen', methoden: ['GET', 'POST'] }];
  const m = rd.meet(kaart, ['GET /api/pasprijzen']);
  assert.equal(m.totaal, 2, 'twee routes, niet één pad');
  assert.equal(m.geraakt, 1);
  assert.deepEqual(m.ongeraakt.map(r => r.methode + ' ' + r.pad), ['POST /api/pasprijzen'],
    'de POST is niet beproefd en hoort niet mee te liften op de GET');
  assert.equal(m.pct, 50);
});

test('HEAD komt langs de GET-laag en telt dus als de GET-route', () => {
  /* web/routing.js laat een HEAD-verzoek matchen op een GET-route, maar het
     journaal noteert req.method. Zonder de gelijkstelling telt dezelfde route
     twee keer verkeerd: als nooit aangeraakt EN als vreemd patroon. */
  const m = rd.meet([{ pad: '/scriptbundel.js', methoden: ['GET'] }], ['HEAD /scriptbundel.js']);
  assert.equal(m.nooitAangeraakt, 0, 'de GET-route is aangeraakt');
  assert.deepEqual(m.vreemd, [], 'en "HEAD /scriptbundel.js" is geen onbekend patroon');
});

test('een SCHERM-regel uit het journaal is geen route', () => {
  /* Hetzelfde journaal draagt ook paginabezoeken (server/routelog.js,
     noteerScherm). Die tellen hier niet mee -- ze hebben hun eigen meter -- en
     ze mogen al helemaal geen route dekken. */
  const m = rd.meet([{ pad: '/apps/index.html', methoden: ['GET'] }],
    ['SCHERM /apps/index.html deur.e2e.js navigatie']);
  assert.equal(m.nooitAangeraakt, 1, 'een schermbezoek dekt de route niet');
  assert.deepEqual(m.vreemd, [], 'en het is ook geen vreemd patroon');
});

test('een route zonder eigen methode (app.all) telt als NIET te meten, nooit als gedekt', () => {
  /* De valkuil: web/routing.js noteert een patroon alleen als de laag een
     methode draagt, dus een app.all()-route komt nooit in het journaal. Hem
     overslaan zou hem gratis groen geven -- en dat is de stilste manier om een
     route buiten elke meting te houden. */
  const m = rd.meet([{ pad: '/api/overal', methoden: ['ALL'] }], []);
  assert.equal(m.totaal, 0, 'hij staat niet als meetbare route in de telling');
  assert.deepEqual(m.onmeetbaar.map(r => r.pad), ['/api/overal']);
  assert.ok(m.gaten >= 1, 'maar hij is wel een GAT, dus de poort zakt erop');
});

test('het percentage rondt naar beneden af: 99 van 100 is geen 100%', () => {
  /* Een afgerond percentage dekte bij ruim tweeduizend routes tot een stuk of
     twaalf endpoints die nooit waren aangeraakt. Alleen echt alles geeft 100. */
  const kaart = [], geraakt = [];
  for (let i = 0; i < 1000; i++) {
    kaart.push({ pad: '/api/x' + i, methoden: ['POST'] });
    if (i) geraakt.push('POST /api/x' + i);
  }
  const m = rd.meet(kaart, geraakt);
  assert.equal(m.nooitAangeraakt, 1);
  assert.equal(m.pct, 99, 'één gat van duizend mag geen 100% heten');
  assert.equal(rd.meet(kaart, [...geraakt, 'POST /api/x0']).pct, 100, 'en alles is wél 100%');
});

/* ---------------------------------------------------------------------------
   6. DE POORT: ELKE ROUTE VAN NU STAAT IN HET BEWIJSSTUK.

   Dit is de toets die de eis handhaaft. Hij vraagt de routekaart aan de SERVER
   (scripts/routekaart.js start de app en leest app._routes() uit) en houdt die
   naast DEKKING.json. Een broncode-scanner kan dat niet: routes hangen hier op
   vier manieren, waarvan twee via een hulpje dat het pad zelf samenstelt.
   --------------------------------------------------------------------------- */

test('POORT: elke route die de server registreert staat in DEKKING.json als aangeraakt', () => {
  const bewijspad = path.join(WORTEL, 'DEKKING.json');
  assert.ok(fs.existsSync(bewijspad),
    'DEKKING.json ontbreekt. Zonder bewijsstuk is van geen enkele route bekend of hij beproefd is; ' +
    'dat is geen 100% en ook geen 0%, maar een ongemeten huis. Herstellen: npm run dekking:vast');
  const bewijs = JSON.parse(fs.readFileSync(bewijspad, 'utf8'));
  assert.ok(Array.isArray(bewijs.aangeraakt) && bewijs.aangeraakt.length > 100,
    'het bewijsstuk hoort de volle lijst aangeraakte routes te dragen (' +
    (bewijs.aangeraakt || []).length + ')');

  /* De kaart via het gedeelde hulpje (scripts/lib/routes.js) en niet met een
     eigen execFileSync: dat ene hulpje probeert een bezette poort (EADDRINUSE,
     vier scherven op een runner) precies een keer opnieuw en geeft bij een
     andere fout de stderr van het kind mee. Hier stond stderr op 'ignore', en
     in run 38236464497 zakte deze poort op "Command failed" zonder reden --
     terwijl dezelfde commit in de handmatige run groen was. */
  const kaart = require('../scripts/lib/routes').routekaart();
  assert.ok((kaart.routes || []).length > 1000, 'de routekaart geeft routes (' + (kaart.routes || []).length + ')');

  const m = rd.meet(kaart.routes, bewijs.aangeraakt);
  /* De lus over ongeraakt kan leeg zijn en bewijst dan niets; de bewering staat
     daarom op de TELLING, met de namen alleen in de melding (LAT.md regel 9). */
  const namen = m.ongeraakt.map(r => r.methode + ' ' + r.pad);
  assert.equal(m.gaten, 0,
    m.gaten + ' van de ' + m.totaal + ' routes zijn nooit door een toets aangeraakt of niet te meten:\n  ' +
    namen.slice(0, 25).join('\n  ') + (namen.length > 25 ? '\n  ... en nog ' + (namen.length - 25) : '') +
    (m.onmeetbaar.length ? '\n  niet te meten: ' + m.onmeetbaar.map(r => r.pad).join(', ') : '') +
    '\n\nSchrijf er een toets voor en leg de meting opnieuw vast (npm run dekking:vast). ' +
    'Er is geen norm om deze eis mee te verlagen.');
  assert.equal(m.pct, 100, 'de dekking is 100%');
  assert.equal(m.totaal, bewijs.gemeten.routesToen,
    'het bewijsstuk is van een andere routekaart dan de server nu heeft (' + bewijs.gemeten.routesToen +
    ' toen, ' + m.totaal + ' nu); leg de meting opnieuw vast met npm run dekking:vast');
  assert.deepEqual(m.vreemd, [],
    'het bewijsstuk noemt routes die de server niet meer registreert; het is dus ouder dan de code');
});

/* ---------------------------------------------------------------------------
   7-8. HET SCHERM VAN HET PERSONEEL.
   --------------------------------------------------------------------------- */

let srv, base, token;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-routedekking-'));

test.before(async () => {
  srv = await startServer({ env: { RTG_DATA_DIR: TMP, OFFICE_CODE: 'KANTOOR-DEKKING-1' } });
  base = srv.base;
  token = await kantoorAlsPersoon(base);
  assert.ok(token, 'het kantoor logt in');
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

const vraag = (body, mee) => fetch(base + '/api/office/routedekking', {
  method: 'POST',
  headers: Object.assign({ 'Content-Type': 'application/json' },
    mee === false ? {} : { Authorization: 'Bearer ' + token }),
  body: JSON.stringify(body || {})
}).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));

test('de routedekking zit achter de kantoordeur', async () => {
  assert.equal((await vraag({}, false)).status, 401, 'zonder kantoorsessie blijft de deur dicht');
  assert.equal((await vraag({})).status, 200, 'met kantoorsessie gaat hij open');
});

test('het kantoor ziet de volle stand, en kan er doorheen zoeken', async () => {
  const d = (await vraag({ limiet: 10 })).body;
  assert.equal(d.eis, 100, 'de eis staat op het scherm en is niet onderhandelbaar');
  assert.equal(d.stand, 'in orde',
    'de stand is "' + d.stand + '": ' + d.ongedekt + ' van ' + d.totaal + ' routes ongedekt' +
    (d.verdwenenSindsMeting.length ? ', ' + d.verdwenenSindsMeting.length + ' verdwenen sinds de meting' : ''));
  assert.equal(d.ongedekt, 0);
  assert.equal(d.pct, 100);
  assert.ok(d.totaal > 1000, 'alle routes van het huis, niet alleen /api/ (' + d.totaal + ')');
  assert.ok(d.gemeten && d.gemeten.op, 'het scherm zegt WANNEER er gemeten is');

  /* De pagina-routes horen erbij te staan. Dat is de hele reden dat deze meting
     is verbreed, dus is het hier een bewering en geen aanname. */
  assert.ok(d.perDomein.some(x => x.domein === 'pagina' && x.totaal >= 5),
    'ook de routes buiten /api/ staan in de telling: ' + JSON.stringify(d.perDomein.map(x => x.domein)));

  // doorbladeren
  assert.equal(d.lijst.resultaten.length, 10, 'een pagina van tien');
  assert.equal(d.lijst.totaal, d.totaal);
  assert.ok(d.lijst.paginas > 1);
  const twee = (await vraag({ limiet: 10, pagina: 2 })).body;
  assert.notDeepEqual(twee.lijst.resultaten, d.lijst.resultaten, 'pagina 2 is een andere pagina');

  // zoeken, en het eigen scherm moet zichzelf kunnen vinden
  const zoek = (await vraag({ zoek: 'routedekking' })).body;
  assert.ok(zoek.lijst.resultaten.some(r => r.pad === '/api/office/routedekking' && r.gedekt),
    'de dekkingsroute vindt zichzelf, en is zelf beproefd');

  // filteren op de gaten: bij 100% is dat met opzet een lege lijst
  const gaten = (await vraag({ alleenGaten: true })).body;
  assert.equal(gaten.lijst.totaal, 0, 'geen enkele route zonder toets');
  // en het filter WERKT, ook al is de uitkomst leeg: op een domein levert het wel iets
  const domein = (await vraag({ domein: 'office', limiet: 250 })).body;
  assert.ok(domein.lijst.totaal > 0 && domein.lijst.totaal < d.totaal, 'het domeinfilter knipt echt');
  assert.ok(domein.lijst.resultaten.every(r => r.pad.startsWith('/api/office/') || r.pad === '/api/office'),
    'en levert alleen office-routes');
});

/* ---------------------------------------------------------------------------
   9-14. HET SCHERM REKENT EEN KEER PER BEWIJSSTUK, NIET PER VERZOEK.

   De stand hangt af van de routekaart (vast na het opstarten) en van het
   bewijsstuk; de vraag van de lezer kiest daar alleen uit. Toch werd bij elk
   verzoek de hele kaart opnieuw geinventariseerd, twee keer: 40 tot 58 ms in
   een adem op de lus bij ruim vijfduizend routes. Dat rekenwerk blijft nu staan
   tot er een ander bewijsstuk ligt. Vier beweringen houden dat eerlijk: het
   antwoord is teken voor teken hetzelfde, een nieuw bewijsstuk komt door zonder
   herstart, er wordt echt maar een keer gerekend, en wat bewaard blijft kan
   door geen lezer voor de volgende worden aangepast.

   De mutaties (alle vier geprobeerd, en de genoemde toets zakte):
     - zoeken in de verkeerde rij (klein[0] in plaats van klein[i])   -> toets 9
     - de sleutel van het bewaarde rekenwerk weglaten                  -> toets 10
     - het bewaren uitzetten (altijd opnieuw rekenen)                  -> toets 11
     - de rijen niet bevriezen                                         -> toets 12

   NA DE TEGENLEZING (13 en 14, en toets 11 aangescherpt). De inventaris van de
   kaart hoort bij de kaart en gebeurt nu een keer per proces; meet() krijgt de
   inventaris zelf als kaart. Dat mag alleen zolang de kern van zijn eigen
   uitvoer dezelfde inventaris maakt, en dat staat in toets 13. Toets 14 legt
   de twee afkappingen vast die niemand vasthield: vijftig verdwenen routes en
   tien ongedekte per domein.
     - de inventaris weer per bewijsstuk maken                         -> toets 11
     - meet() weer de rauwe kaart geven (elke laag van elke route)     -> toets 11
     - de kern slikt zijn eigen inventaris niet meer                   -> toets 13 (en 9)
     - vijftig wordt vijf, tien wordt drie                             -> toets 14
   --------------------------------------------------------------------------- */
const maakDekking = require('../server/routes/office/dekking');

/* Een kleine kaart in de vorm van app._routes(): een regel per laag. */
const NEPKAART = [];
const nepRoute = (methode, pad, ...lagen) => { for (const laagNaam of lagen) NEPKAART.push({ pad, methode, laagNaam }); };
nepRoute('GET', '/api/office/een', 'officeAuth', 'afhandelaar');
nepRoute('POST', '/api/office/een', 'officeAuth', 'rem', 'afhandelaar');
nepRoute('GET', '/api/office/twee/:id', 'afhandelaar');
nepRoute('GET', '/api/leden', 'auth', '', 'afhandelaar');
nepRoute('DELETE', '/api/leden/:id', 'auth', 'afhandelaar');
nepRoute('GET', '/', 'voordeur');
nepRoute('ALL', '/api/alles', 'afhandelaar');
nepRoute('GET', '/api/test/storing', 'afhandelaar');   // valt buiten de meting
const NEPALLES = ['GET /api/office/een', 'POST /api/office/een', 'GET /api/office/twee/:id', 'GET /api/leden',
  'DELETE /api/leden/:id', 'GET /'];
const NEPDEELS = { gemeten: { op: 'deels' }, aangeraakt: ['GET /api/office/een', 'GET /api/leden', 'GET /', 'GET /api/opgeruimd'] };
const NEPHEEL = { gemeten: { op: 'heel' }, aangeraakt: NEPALLES };

/* Het scherm op de nepkaart, met een EIGEN bewijsstuk: het echte is een register
   en daar blijft een toets af. */
function nepScherm(kaart) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-dekkingscherm-'));
  const bewijspad = path.join(map, 'DEKKING.json');
  let klok = Date.now();
  return {
    stand: maakDekking({ kern: { app: { _routes: () => kaart || NEPKAART, post() {} }, officeAuth() {} } }, { bewijspad }).stand,
    /* Elke versie krijgt een eigen tijdstempel: twee keer schrijven binnen
       dezelfde milliseconde is voor het scherm anders hetzelfde bestand. */
    leg(bewijs) {
      fs.writeFileSync(bewijspad, JSON.stringify(bewijs));
      klok += 5000; fs.utimesSync(bewijspad, new Date(klok), new Date(klok));
    },
    weg: () => fs.rmSync(bewijspad, { force: true }),
    ruim: () => fs.rmSync(map, { recursive: true, force: true })
  };
}

/* Het antwoord zoals het werd uitgerekend toen dat nog bij elk verzoek
   gebeurde: rechtstreeks uit de kernfuncties, zonder iets te bewaren. */
function naslag(b, vraag) {
  const m = rd.meet(NEPKAART, b ? b.aangeraakt : []);
  const ongedekt = new Set(m.ongeraakt.map(r => r.methode + ' ' + r.pad));
  const zoek = String(vraag.zoek || '').trim().toLowerCase().slice(0, 120);
  const domein = String(vraag.domein || '').trim().slice(0, 40);
  const alleenGaten = !!vraag.alleenGaten;
  const rijen = rd.inventaris(NEPKAART).routes
    .map(r => ({ methode: r.methode, pad: r.pad, domein: r.domein,
      bewakers: Array.isArray(r.bewakers) ? r.bewakers : null, gedekt: !ongedekt.has(r.methode + ' ' + r.pad) }))
    .filter(r => (!domein || r.domein === domein) && (!alleenGaten || !r.gedekt) &&
      (!zoek || (r.methode + ' ' + r.pad).toLowerCase().includes(zoek)));
  const limiet = Math.max(1, Math.min(250, Number(vraag.limiet) || 50));
  const nr = Math.max(1, Number(vraag.pagina) || 1);
  return {
    stand: !b ? 'niet gemeten' : (m.gaten || m.vreemd.length ? 'achterhaald' : 'in orde'),
    eis: 100, gemeten: b ? b.gemeten : null,
    totaal: m.totaal + m.onmeetbaar.length, gedekt: m.geraakt, ongedekt: m.nooitAangeraakt + m.onmeetbaar.length, pct: m.pct,
    verdwenenSindsMeting: m.vreemd.slice(0, 50), onmeetbaar: m.onmeetbaar.map(r => r.methode + ' ' + r.pad),
    perDomein: m.perDomein.map(d => ({ domein: d.domein, totaal: d.totaal, gedekt: d.geraakt, ongedekt: d.ongeraakt.slice(0, 10) })),
    lijst: { zoek, domein, alleenGaten, pagina: nr, limiet, totaal: rijen.length,
      paginas: Math.max(1, Math.ceil(rijen.length / limiet)),
      resultaten: rijen.slice((nr - 1) * limiet, (nr - 1) * limiet + limiet) }
  };
}
const NEPVRAGEN = [undefined, {}, { limiet: 2 }, { limiet: 2, pagina: 2 }, { limiet: 2, pagina: 99 }, { zoek: '  OFFICE ' },
  { zoek: 'delete' }, { zoek: 'bestaat-niet' }, { domein: 'office' }, { domein: 'pagina' }, { alleenGaten: true },
  { alleenGaten: 1, domein: 'leden', zoek: ':id' }, { limiet: 0, pagina: -4 }, { limiet: 9999 }];

test('9. het bewaarde antwoord is teken voor teken het antwoord van opnieuw rekenen', () => {
  const s = nepScherm();
  try {
    for (const b of [NEPDEELS, NEPHEEL, null, NEPDEELS]) {
      if (b) s.leg(b); else s.weg();
      for (const vraag of NEPVRAGEN)
        assert.equal(JSON.stringify(s.stand(vraag)), JSON.stringify(naslag(b, vraag || {})),
          'bewijsstuk ' + (b ? b.gemeten.op : 'geen') + ', vraag ' + JSON.stringify(vraag));
    }
    // en de proef is geen lege: de drie standen komen alle drie voor, met een bewaker en een niet-meetbare route
    s.leg(NEPDEELS);
    const d = s.stand({});
    assert.equal(d.stand, 'achterhaald');
    assert.deepEqual(d.verdwenenSindsMeting, ['GET /api/opgeruimd']);
    assert.deepEqual(d.onmeetbaar, ['ALL /api/alles']);
    assert.deepEqual(d.lijst.resultaten.find(r => r.methode === 'POST').bewakers, ['officeAuth', 'rem']);
    assert.equal(d.lijst.totaal, 6, 'de teststoring staat er niet tussen');
  } finally { s.ruim(); }
});

test('10. een nieuw bewijsstuk komt door zonder herstart, en een verdwenen bewijsstuk ook', () => {
  const s = nepScherm();
  try {
    s.leg(NEPDEELS);
    let d = s.stand({});
    assert.deepEqual([d.stand, d.gedekt, d.ongedekt], ['achterhaald', 3, 4]);
    s.leg(NEPHEEL);
    d = s.stand({});
    assert.deepEqual([d.stand, d.gedekt, d.gemeten.op], ['achterhaald', 6, 'heel'],
      'het nieuwe bewijsstuk telt meteen; alleen de niet-meetbare route houdt de stand nog tegen');
    assert.equal(d.lijst.resultaten.every(r => r.gedekt), true, 'en de rijen zijn die van het NIEUWE bewijsstuk');
    s.weg();
    d = s.stand({});
    assert.deepEqual([d.stand, d.gedekt, d.gemeten], ['niet gemeten', 0, null], 'zonder bewijsstuk blijft er geen oud cijfer staan');
    s.leg(NEPDEELS);
    assert.equal(s.stand({}).gedekt, 3, 'en terug naar een ouder bewijsstuk is ook een ander bewijsstuk');
  } finally { s.ruim(); }
});

test('11. er wordt een keer gerekend per bewijsstuk, en de kaart wordt een keer per proces geinventariseerd', () => {
  const s = nepScherm();
  const echt = { meet: rd.meet, inventaris: rd.inventaris };
  const geteld = { meet: 0, inventaris: 0, regelsNaarMeet: [] };
  rd.meet = (...a) => { geteld.meet++; geteld.regelsNaarMeet.push(a[0].length); return echt.meet(...a); };
  rd.inventaris = (...a) => { geteld.inventaris++; return echt.inventaris(...a); };
  try {
    s.leg(NEPDEELS);
    for (let i = 0; i < 40; i++) s.stand(NEPVRAGEN[i % NEPVRAGEN.length]);
    assert.equal(geteld.meet, 1, 'veertig verzoeken, een meting');
    assert.equal(geteld.inventaris, 1, 'en een inventaris van de kaart');
    s.leg(NEPHEEL);
    for (let i = 0; i < 40; i++) s.stand(NEPVRAGEN[i % NEPVRAGEN.length]);
    assert.equal(geteld.meet, 2, 'een ander bewijsstuk, een tweede meting');
    s.weg();
    s.stand({});
    assert.equal(geteld.meet, 3, 'geen bewijsstuk is ook een andere stand');
    assert.equal(geteld.inventaris, 1, 'de kaart is dezelfde gebleven: drie bewijsstanden, nog steeds een inventaris');
    /* Zes routes en een niet-meetbare: dat is wat meet() te lezen krijgt, niet
       de zestien lagen van de kaart. Op het echte huis is dat een op drie. */
    assert.deepEqual(geteld.regelsNaarMeet, [7, 7, 7], 'meet() leest de inventaris en niet elke laag opnieuw');
    assert.ok(NEPKAART.length > 7);
  } finally { rd.meet = echt.meet; rd.inventaris = echt.inventaris; s.ruim(); }
});

test('12. wat bewaard blijft is bevroren: een lezer past het niet aan voor de volgende', () => {
  const s = nepScherm();
  try {
    s.leg(NEPDEELS);
    const a = s.stand({});
    const post = a.lijst.resultaten.find(r => r.methode === 'POST');
    for (const [naam, ding] of [['een rij', a.lijst.resultaten[0]], ['de bewakers van een rij', post.bewakers],
      ['de domeinen', a.perDomein], ['een domein', a.perDomein[0]], ['de gaten van een domein', a.perDomein[0].ongedekt],
      ['de niet-meetbare routes', a.onmeetbaar], ['de verdwenen routes', a.verdwenenSindsMeting]])
      assert.ok(Object.isFrozen(ding), naam + ' gaat in elk antwoord mee en is bevroren');
    assert.equal(Reflect.set(a.lijst.resultaten[0], 'gedekt', !a.lijst.resultaten[0].gedekt), false);
    assert.throws(() => a.perDomein[0].ongedekt.push('GET /verzonnen'), TypeError);
    /* Het antwoord zelf en de pagina zijn van de lezer: die mag hij aanpassen,
       en de volgende merkt er niets van. */
    a.stand = 'aangepast'; a.lijst.resultaten.length = 0; a.lijst.totaal = -1;
    assert.equal(JSON.stringify(s.stand({})), JSON.stringify(naslag(NEPDEELS, {})));
  } finally { s.ruim(); }
});

/* Een kaart per laag zoals de router hem geeft, groot en rommelig genoeg om de
   regels van de inventaris alle te raken: dezelfde route op twee plekken
   geregistreerd, een naamloze laag, app.all() met meer dan een laag, een
   pagina-route en een teststoring. */
function rommelKaart() {
  const uit = [], laag = (methode, pad, ...namen) => { for (const laagNaam of namen) uit.push({ pad, methode, laagNaam }); };
  for (let i = 0; i < 120; i++) {
    const pad = '/api/' + ['office', 'leden', 'pay', 'salon'][i % 4] + '/ding' + (i % 37) + (i % 3 ? '/:id' : '');
    laag(['GET', 'POST', 'DELETE', 'HEAD', 'get'][i % 5], pad, ...['auth', '', 'rem', 'afhandelaar'].slice(i % 4));
  }
  laag('ALL', '/api/alles', 'auth', 'afhandelaar');
  laag('ALL', '/api/alles/twee', 'afhandelaar');
  laag('GET', '/', 'voordeur');
  laag('GET', '/api/test/storing', 'afhandelaar');
  return uit;
}

/* Hier rust het scherm op: het geeft meet() de inventaris als kaart. Zakt als
   de kern die vorm niet meer slikt -- bijvoorbeeld als de inventaris alleen nog
   regels met een laagnaam of een methodenlijst meetelt. Toets 9 zakt dan ook,
   want het scherm zegt dan iets anders dan opnieuw rekenen over de rauwe kaart. */
test('13. de inventaris van een inventaris is dezelfde inventaris, en meet() meet er hetzelfde op', () => {
  for (const kaart of [NEPKAART, rommelKaart()]) {
    const inv = rd.inventaris(kaart);
    const terug = inv.routes.concat(inv.onmeetbaar);
    assert.ok(inv.routes.length > 5 && inv.onmeetbaar.length > 0 && terug.length < kaart.length, 'de proef heeft lagen, routes en een niet-meetbare');
    assert.deepEqual(rd.inventaris(terug), inv, 'dezelfde routes, dezelfde bewakers, dezelfde niet-meetbare, in dezelfde volgorde');
    const geraakt = inv.routes.filter((r, i) => i % 3).map(r => r.methode + ' ' + r.pad).concat(['GET /api/opgeruimd', 'HEAD /']);
    for (const regels of [[], geraakt, inv.routes.map(r => r.methode + ' ' + r.pad)])
      assert.deepEqual(rd.meet(terug, regels), rd.meet(kaart, regels), 'bij ' + regels.length + ' geraakte regels');
  }
});

/* Zakt als: vijftig vijf wordt of tien drie, of een van de twee afkappingen
   wegvalt. De TELLINGEN kappen niet af: die blijven het hele huis. */
test('14. het scherm toont hooguit vijftig verdwenen routes en tien ongedekte per domein, en telt ze alle', () => {
  const kaart = [];
  for (let i = 0; i < 14; i++) kaart.push({ pad: '/api/veel/' + String(i).padStart(2, '0'), methode: 'GET', laagNaam: 'afhandelaar' });
  kaart.push({ pad: '/api/een', methode: 'GET', laagNaam: 'afhandelaar' });
  const weg = Array.from({ length: 60 }, (x, i) => 'GET /api/weg/' + String(59 - i).padStart(2, '0'));
  const s = nepScherm(kaart);
  try {
    s.leg({ gemeten: { op: 'afkap' }, aangeraakt: ['GET /api/een'].concat(weg) });
    const d = s.stand({ limiet: 250 });
    assert.deepEqual(d.verdwenenSindsMeting, weg.slice().sort().slice(0, 50), 'de eerste vijftig, op naam');
    const veel = d.perDomein.find(x => x.domein === 'veel');
    assert.deepEqual([veel.totaal, veel.gedekt], [14, 0]);
    assert.deepEqual(veel.ongedekt, kaart.slice(0, 10).map(r => 'GET ' + r.pad), 'de eerste tien van de veertien');
    assert.deepEqual([d.totaal, d.gedekt, d.ongedekt, d.stand], [15, 1, 14, 'achterhaald'], 'de tellingen zijn van het hele huis');
    assert.equal(d.lijst.resultaten.filter(r => !r.gedekt).length, 14, 'en in de lijst staan ze alle veertien');
  } finally { s.ruim(); }
});

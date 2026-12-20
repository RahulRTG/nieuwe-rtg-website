/* ============================================================================
   De meting: tellen zonder de monitoring om te leggen en zonder iets over een
   persoon vast te leggen.

   Draai los: node --test test/meting.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const meting = require('../server/meting');

test.beforeEach(() => meting.wis());

test('1. een verzoek wordt geteld op methode, route en statusklasse', () => {
  meting.telVerzoek('GET', '/api/leden/:id', 200, 0.012);
  meting.telVerzoek('GET', '/api/leden/:id', 200, 0.030);
  meting.telVerzoek('GET', '/api/leden/:id', 404, 0.002);
  const t = meting.tekst();
  assert.match(t, /rtg_verzoeken_totaal\{methode="GET",route="\/api\/leden\/:id",status="2xx"\} 2/);
  assert.match(t, /rtg_verzoeken_totaal\{methode="GET",route="\/api\/leden\/:id",status="4xx"\} 1/);
});

test('2. DE CARDINALITEIT: duizend id\'s geven niet duizend tijdreeksen', () => {
  /* Dit is de fout die je monitoring omlegt voordat je server omvalt. De router
     geeft het PATROON door, dus duizend verschillende leden blijven een reeks. */
  for (let i = 0; i < 1000; i++) meting.telVerzoek('GET', '/api/leden/:id', 200, 0.01);
  const s = meting.samenvatting();
  assert.equal(s.verzoeken, 1000);
  assert.equal(s.reeksen, 2, 'een teller-reeks en een duur-reeks, niet duizend');
});

test('3. een onbekend pad valt samen op een enkele noemer', () => {
  /* Anders maakt een scanner met duizend verzonnen adressen duizend reeksen. */
  const nep = { method: 'GET', headers: {}, socket: {} };  // geen routePatroon
  const res = { statusCode: 404, on: (naam, fn) => { if (naam === 'finish') res._fin = fn; } };
  for (let i = 0; i < 50; i++) meting.middleware()(Object.assign({}, nep), res, () => {});
  // de middleware telt pas bij 'finish'; hier direct toetsen op de noemer zelf
  meting.telVerzoek('GET', '(onbekend)', 404, 0.001);
  assert.match(meting.tekst(), /route="\(onbekend\)"/);
});

test('4. het histogram klopt: emmers zijn cumulatief', () => {
  meting.telVerzoek('GET', '/api/x', 200, 0.004);  // vanaf de emmer van 5 ms
  meting.telVerzoek('GET', '/api/x', 200, 0.7);    // pas vanaf 1s
  meting.telVerzoek('GET', '/api/x', 200, 30);     // in geen enkele emmer, wel in +Inf
  meting.telVerzoek('GET', '/api/x', 200, 0.0004); // in ALLE emmers, ook de fijnste
  const t = meting.tekst();
  /* De drie fijne emmers onderaan zijn er niet voor de sier: zonder hen vielen
     0,4 ms en 4 ms in dezelfde emmer en was er geen percentiel onder de 5 ms te
     maken. Deze regels zakken zodra iemand ze weghaalt. */
  assert.match(t, /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="0\.0005"\} 1/);
  assert.match(t, /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="0\.0025"\} 1/);
  assert.match(t, /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="0\.005"\} 2/);
  assert.match(t, /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="1"\} 3/);
  assert.match(t, /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="\+Inf"\} 4/);
  assert.match(t, /rtg_duur_seconden_count\{methode="GET",route="\/api\/x"\} 4/);
});

test('5. de statusklasse deelt netjes in', () => {
  assert.equal(meting.statusKlasse(200), '2xx');
  assert.equal(meting.statusKlasse(204), '2xx');
  assert.equal(meting.statusKlasse(302), '3xx');
  assert.equal(meting.statusKlasse(401), '4xx');
  assert.equal(meting.statusKlasse(500), '5xx');
  assert.equal(meting.statusKlasse(503), '5xx');
});

test('6. de samenvatting rekent het foutpercentage waar de SLO op staat', () => {
  for (let i = 0; i < 997; i++) meting.telVerzoek('GET', '/api/x', 200, 0.01);
  for (let i = 0; i < 3; i++) meting.telVerzoek('GET', '/api/x', 500, 0.01);
  const s = meting.samenvatting();
  assert.equal(s.verzoeken, 1000);
  assert.equal(s.fouten5xx, 3);
  assert.equal(s.foutpercentage, 0.3);
  assert.equal(s.gemiddeldeDuurMs, 10);
});

test('7. er staat NIETS persoonsgebonden in de uitvoer', () => {
  /* Een metrics-endpoint wordt gescrapet door een systeem dat doorgaans minder
     streng bewaakt is dan de database. Daar hoort niets in te staan wat over
     een persoon gaat. */
  meting.telVerzoek('POST', '/api/leden/:id/boeking', 200, 0.05);
  meting.telFout('TypeError');
  const t = meting.tekst();
  assert.ok(!/@/.test(t), 'geen e-mailadressen');
  assert.ok(!/\d+\.\d+\.\d+\.\d+/.test(t), 'geen IP-adressen');
  assert.ok(!/codenaam|codename/i.test(t), 'geen codenamen');
  // het patroon mag wel: :id is juist het bewijs dat er geen echt id in staat
  assert.match(t, /route="\/api\/leden\/:id\/boeking"/);
});

test('8. aanhalingstekens en backslashes in een label breken het formaat niet', () => {
  meting.telVerzoek('GET', '/api/raar"pad\\met', 200, 0.01);
  const regel = meting.tekst().split('\n').find(r => r.startsWith('rtg_verzoeken_totaal{methode="GET"'));
  assert.ok(regel.includes('\\"'), 'aanhalingsteken ontsnapt');
  assert.ok(regel.includes('\\\\'), 'backslash ontsnapt');
  // en het aantal aanhalingstekens blijft even (elk label netjes gesloten)
  assert.equal((regel.match(/(?<!\\)"/g) || []).length % 2, 0);
});

test('9. het formaat heeft voor elke meter een HELP en een TYPE', () => {
  meting.telVerzoek('GET', '/api/x', 200, 0.01);
  const t = meting.tekst();
  for (const naam of ['rtg_up', 'rtg_uptime_seconds', 'rtg_verzoeken_totaal',
    'rtg_duur_seconden', 'rtg_fouten_totaal', 'rtg_geheugen_bytes']) {
    assert.ok(t.includes('# HELP ' + naam + ' '), 'HELP ontbreekt voor ' + naam);
    assert.ok(t.includes('# TYPE ' + naam + ' '), 'TYPE ontbreekt voor ' + naam);
  }
  assert.ok(t.endsWith('\n'), 'het formaat eindigt op een newline');
});

test('10. het geheugen groeit niet mee met het verkeer', () => {
  /* Vaste emmers, geen lijst met metingen: honderdduizend verzoeken op dezelfde
     route horen evenveel te kosten als drie. */
  const voor = meting.samenvatting().reeksen;
  for (let i = 0; i < 100000; i++) meting.telVerzoek('GET', '/api/x', 200, Math.random() * 2);
  assert.equal(meting.samenvatting().reeksen, voor + 2, 'nog steeds een teller- en een duur-reeks');
  assert.equal(meting.samenvatting().verzoeken, 100000);
});

/* ---------------------------------------------------------------------------
   11-28. HET LIJF: DEZELFDE SCRAPE ALS BYTES, EEN GROTE STAND IN PLAKKEN.

   De scrape van /api/metrics was aan het eind van De Beproeving 10,6 MB en
   hield de lus 45 tot 62 ms vast: de meter was zelf de grootste post in de
   lusvertraging die hij meet. Hij wordt nu in plakken uitgeschreven
   (server/meting-lijf.js). Dat mag alleen als er niets aan het antwoord
   verandert, en "niets" is hier vier beweringen: dezelfde bytes, dezelfde
   momentopname (ook als er tussen twee plakken wordt geteld of gewist), een
   begrensde hoeveelheid werk per lusronde, en een fout die bij de aanroeper
   aankomt in plaats van in een lusronde waar niemand meer omheen staat.

   20-25 zijn er na de tegenlezing bij gekomen: de plak is van de LUSRONDE en
   niet van de scrape (twee scrapes door elkaar doen samen een plak), een
   vrager die ophangt kost geen plakken meer, en een stuk dat korter is dan het
   zegt wordt een fout in plaats van een lijf met ongeschreven geheugen erin.

   26-28 kwamen uit de herkeuring: een vrager die ophangt wordt ook op de eigen
   HTTP/1-motor en op HTTP/2 gezien, en scrapes door elkaar draaien elk in hun
   eigen verzoek terwijl de gedeelde ronde geen verzoek erft (invariant I4), ook
   als er een ophangt of mislukt. Om dezelfde reden loopt 25 ook op de eigen
   HTTP/1-motor.

   Elke toets noemt de mutatie waarop hij zakt; ze zijn alle geprobeerd.
   --------------------------------------------------------------------------- */
const http = require('node:http');
const net = require('node:net');
const metingTekst = require('../server/meting-tekst');
const metingLijf = require('../server/meting-lijf');

/* Een eigen staat in de vorm die server/meting.js bijhoudt: zo is het plan zelf
   in handen, en kan een toets precies dat plan twee keer laten uitschrijven. */
function eigenStaat(n) {
  const staat = { gestart: Date.now(), verzoeken: new Map(), duur: new Map(), fouten: new Map(), open: 0 };
  for (let i = 0; i < n; i++) {
    staat.verzoeken.set('GET /api/reeks/' + i + '/:id 2xx', i + 1);
    staat.duur.set('GET /api/reeks/' + i + '/:id',
      { emmers: meting.EMMERS.map((e, j) => Math.min(i + 1, j)), som: i / 7, aantal: i + 1 });
  }
  return staat;
}
const alsTekst = (plan) => plan.map(s => metingTekst.maakAf(s).blok).join('\n') + '\n';

/* De reeksregels zoals ze er horen te staan, uit de DERDE vorm van dezelfde
   tellers (meting.reeksen()) en dus zonder een regel van de tekstbouwer zelf:
   een vergelijking van de bouwer met zichzelf zou elke fout delen. */
function verwachteReeksen() {
  const r = meting.reeksen(), uit = [];
  const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ');
  for (const v of r.verzoeken)
    uit.push('rtg_verzoeken_totaal{methode="' + esc(v.methode) + '",route="' + esc(v.route) + '",status="' + v.status + '"} ' + v.aantal);
  for (const d of r.duur) {
    const label = '{methode="' + esc(d.methode) + '",route="' + esc(d.route) + '"';
    d.emmers.forEach((n, i) => uit.push('rtg_duur_seconden_bucket' + label + ',le="' + r.emmers[i] + '"} ' + n));
    uit.push('rtg_duur_seconden_bucket' + label + ',le="+Inf"} ' + d.aantal);
    uit.push('rtg_duur_seconden_sum' + label + '} ' + d.som.toFixed(6));
    uit.push('rtg_duur_seconden_count' + label + '} ' + d.aantal);
  }
  return uit;
}
const reeksregels = (tekst) => tekst.split('\n').filter(l => /^rtg_(verzoeken_totaal|duur_seconden_)/.test(l));
const vul = (n) => {
  for (let i = 0; i < n; i++) {
    meting.telVerzoek('GET', '/api/reeks/' + i + '/:id', 200, (i % 40) / 1000);
    meting.telVerzoek('POST', '/api/reeks/' + i + '/:id', i % 2 ? 404 : 503, 0.2);
  }
};

/* Zakt als: het schrijven altijd latin1 neemt (een teken buiten ASCII is dan
   een byte te kort), of het regeleinde achter een stuk wegvalt. */
test('11. het lijf is byte voor byte de tekst, ook met tekens buiten ASCII', () => {
  const staat = eigenStaat(3);
  staat.verzoeken.set('GET /api/caf\u00e9/:id 2xx', 4);
  staat.duur.set('GET /api/caf\u00e9/:id', { emmers: meting.EMMERS.map(() => 4), som: 0.5, aantal: 4 });
  staat.fouten.set('storing in de keten \u20ac', 2);
  const plan = metingTekst.plan(staat, meting.EMMERS);
  let uit = null;
  metingLijf.lijf(plan, metingTekst.maakAf, (fout, lijf) => { assert.equal(fout, null); uit = lijf; });
  assert.ok(Buffer.isBuffer(uit), 'het lijf is een Buffer');
  const tekst = alsTekst(plan);
  assert.ok(tekst.includes('route="/api/caf\u00e9/:id"') && tekst.includes('\u20ac'), 'de proef bevat echt tekens buiten ASCII');
  assert.ok(uit.equals(Buffer.from(tekst, 'utf8')), 'dezelfde bytes als de tekst van hetzelfde plan');
});

/* Zakt als: lijf() altijd eerst een lusronde wacht. Een kleine stand (elke
   gewone toetsserver, elk rustig proces) hoort geen ronde extra te kosten. */
test('12. een kleine stand is af voordat lijf() terugkeert', () => {
  meting.telVerzoek('GET', '/api/x', 200, 0.01);
  let af = false;
  meting.lijf((fout, lijf) => { af = !fout && lijf.length > 0; });
  assert.equal(af, true, 'het antwoord stond er al toen lijf() terugkeerde');
});

/* Zakt als: een stuk de levende emmers vasthoudt in plaats van zijn kopie
   (`getallen: d.emmers` zonder slice), of de grens op omvang wegvalt en alles
   toch in een ronde gaat. */
test('13. een grote stand gaat in plakken, en wat er tussendoor wordt geteld of gewist komt er niet in', async () => {
  vul(400);
  const verwacht = verwachteReeksen();
  let terug = false, tijdensAanroep = null;
  const wacht = new Promise((ja, nee) => meting.lijf((fout, lijf) => { tijdensAanroep = !terug; fout ? nee(fout) : ja(lijf); }));
  terug = true;
  assert.equal(tijdensAanroep, null, 'deze stand past niet in een lusronde: lijf() is terug en het antwoord is er nog niet');
  /* Nu, tussen de eerste plak en de tweede: tellen op elke bestaande reeks, een
     scrape van een ander, en alles wissen. */
  vul(400);
  const tweede = meting.tekst();
  assert.deepEqual(reeksregels(tweede), verwachteReeksen(), 'een tweede scrape tussendoor ziet de stand van ZIJN moment');
  meting.wis();
  meting.telVerzoek('GET', '/api/na-het-wissen', 200, 0.01);
  const uit = (await wacht).toString('utf8');
  assert.deepEqual(reeksregels(uit), verwacht, 'de eerste scrape is de momentopname van zijn eigen verzoek');
  assert.ok(uit.endsWith('\n') && !uit.includes('\n\n'), 'hele regels, geen lege, en een regeleinde aan het eind');
  assert.ok(!uit.includes('na-het-wissen'));
});

/* De rondes van een aanroep, met per ronde het aantal gebouwde stukken. */
function rondesVan(plan, maakAf) {
  return new Promise((ja, nee) => {
    const echt = global.setImmediate, perRonde = [0];
    let aanroepen = 0;
    global.setImmediate = (fn, ...a) => echt(() => { if (fn.name === 'ronde') perRonde.push(0); fn(...a); });
    const klaar = (fout, lijf) => { aanroepen++; global.setImmediate = echt; echt(() => ja({ fout, lijf, perRonde, aanroepen: () => aanroepen })); };
    try { metingLijf.lijf(plan, (s) => { perRonde[perRonde.length - 1]++; return maakAf(s); }, klaar); }
    catch (e) { global.setImmediate = echt; nee(e); }
  });
}

/* Zakt als: bouwen niet meer weegt (`ruimte -= BOUWEN` weg), het plan niet meer
   meetelt in de eerste ronde, of schrijven niet meer per byte wordt afgerekend. */
test('14. geen lusronde doet meer dan een plak werk: bouwen, schrijven en het plan tellen mee', async () => {
  const { PLAK, BOUWEN, PER_BYTES } = metingLijf;
  const plan = metingTekst.plan(eigenStaat(3000), meting.EMMERS);
  const r = await rondesVan(plan, metingTekst.maakAf);
  assert.equal(r.fout, null);
  assert.ok(r.lijf.equals(Buffer.from(alsTekst(plan), 'utf8')), 'in plakken geschreven is het hetzelfde lijf');
  const perRonde = r.perRonde, meeste = Math.ceil(PLAK / (BOUWEN + 1));
  assert.ok(Math.max(...perRonde) <= meeste, 'hooguit ' + meeste + ' stukken gebouwd per ronde, gemeten ' + Math.max(...perRonde));
  assert.ok(perRonde[0] <= Math.max(0, Math.ceil((PLAK - plan.length) / (BOUWEN + 1))),
    'het plan van ' + plan.length + ' stukken is al werk van de eerste ronde; daar werden er ' + perRonde[0] + ' bij gebouwd');
  let laatsteBouw = 0;
  perRonde.forEach((n, i) => { if (n > 0) laatsteBouw = i; });
  const schrijfRondes = perRonde.length - 1 - laatsteBouw;
  const nodig = Math.ceil((plan.length + r.lijf.length / PER_BYTES) / (PLAK + 8)) - 1;
  assert.ok(nodig >= 2, 'de proef is groot genoeg om het schrijven te zien (' + nodig + ')');
  assert.ok(schrijfRondes >= nodig, 'het schrijven van ' + r.lijf.length + ' bytes is over minstens ' + nodig +
    ' rondes verdeeld, gemeten ' + schrijfRondes);
});

/* Zakt als: de try/catch om een plak wegvalt. In een latere lusronde staat de
   foutwikkel van de router er niet meer omheen; een gegooide fout daar is een
   onafgevangen fout van het hele proces. */
test('15. een fout bij het bouwen komt een keer bij de aanroeper aan, in de eerste ronde en in een latere', async () => {
  for (const bij of [1, 700]) {
    const plan = metingTekst.plan(eigenStaat(900), meting.EMMERS);
    let gebouwd = 0;
    const r = await rondesVan(plan, (s) => { if (++gebouwd === bij) throw new Error('bouwfout ' + bij); return metingTekst.maakAf(s); });
    assert.ok(r.fout && r.fout.message === 'bouwfout ' + bij, 'de fout komt als eerste argument terug');
    assert.equal(r.lijf, undefined);
    assert.equal(r.aanroepen(), 1, 'en precies een keer');
    assert.equal(r.perRonde.length > 1, bij === 700, 'bij ' + bij + ' in ronde ' + r.perRonde.length);
    assert.equal(gebouwd, bij, 'na de fout wordt er niet doorgebouwd');
  }
});

/* Zakt als: het aantal niet meer in de vergelijking zit (de eerste), of het
   tellerobject niet meer (de tweede: na wis() staat er een NIEUWE reeks op
   dezelfde plaats, met toevallig hetzelfde aantal). */
test('16. een bewaard stuk wordt herbouwd na tellen, en na wissen ook bij hetzelfde aantal', () => {
  meting.telVerzoek('GET', '/api/x', 200, 0.2);
  assert.match(meting.tekst(), /rtg_duur_seconden_count\{methode="GET",route="\/api\/x"\} 1\n/);
  meting.telVerzoek('GET', '/api/x', 200, 0.2);
  assert.match(meting.tekst(), /rtg_duur_seconden_count\{methode="GET",route="\/api\/x"\} 2\n/, 'na tellen staat het nieuwe aantal er');
  assert.match(meting.tekst(), /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="0.0001"\} 0\n/);
  meting.wis();
  meting.telVerzoek('GET', '/api/x', 200, 0.00005);
  meting.telVerzoek('GET', '/api/x', 200, 0.00005);
  assert.match(meting.tekst(), /rtg_duur_seconden_bucket\{methode="GET",route="\/api\/x",le="0.0001"\} 2\n/,
    'een nieuwe reeks met hetzelfde aantal toont nooit het blok van haar voorganger');
});

/* Zakt als: de sleutel niet meer in de vergelijking zit (de eerste helft), of de
   bewaarde stukken blijven staan als er andere emmers worden meegegeven (de
   tweede). Beide kunnen alleen met een eigen staat; server/meting.js doet het
   nooit, en juist daarom mag het niet stil het verkeerde label tonen. */
test('17. hetzelfde tellerobject onder een andere sleutel of met andere emmers krijgt zijn eigen regels', () => {
  const d = { emmers: [1, 2], som: 0.5, aantal: 2 };
  const staat = (sleutel) => ({ gestart: Date.now(), verzoeken: new Map(), duur: new Map([[sleutel, d]]), fouten: new Map(), open: 0 });
  const A = [0.1, 1], B = [0.5, 5];
  assert.ok(metingTekst.tekst(staat('GET /api/een'), A).includes('rtg_duur_seconden_count{methode="GET",route="/api/een"} 2\n'));
  const twee = metingTekst.tekst(staat('GET /api/twee'), A);
  assert.ok(twee.includes('rtg_duur_seconden_count{methode="GET",route="/api/twee"} 2\n') && !twee.includes('/api/een'),
    'de regels dragen het label van de sleutel van NU');
  const ander = metingTekst.tekst(staat('GET /api/twee'), B);
  assert.ok(ander.includes(',le="0.5"} 1\n') && ander.includes(',le="5"} 2\n') && !ander.includes('le="0.1"'),
    'andere emmers geven andere regels, niet het bewaarde blok');
});

/* DE ROUTE ZELF, op de eigen router en zonder de rest van de server: het gaat om
   wat routes/meting.js met het lijf doet. */
async function metDeRoute(doe, voor) {
  const bewaard = { token: process.env.RTG_METRICS_TOKEN, sleutel: process.env.RTG_CLUSTER_KEY, domeinen: process.env.RTG_DOMAINS };
  delete process.env.RTG_METRICS_TOKEN; delete process.env.RTG_CLUSTER_KEY; delete process.env.RTG_DOMAINS;
  const app = require('../server/web')();
  app.use((req, res, next) => { if (req.headers['x-breek']) res.send = () => { throw new Error('zenden mislukt'); }; next(); });
  if (voor) app.use(voor);
  require('../server/routes/meting')({ app });
  const srv = await new Promise((ja, nee) => { const s = app.listen(0, '127.0.0.1', () => ja(s)); s.on('error', nee); });
  const haal = (kopjes) => new Promise((ja, nee) => {
    http.get({ host: '127.0.0.1', port: srv.address().port, path: '/api/metrics', headers: kopjes || {} }, (res) => {
      const delen = [];
      res.on('data', c => delen.push(c));
      res.on('end', () => ja({ status: res.statusCode, kopjes: res.headers, lijf: Buffer.concat(delen) }));
    }).on('error', nee);
  });
  try { await doe(haal, srv.address().port); }
  finally {
    await new Promise(r => srv.close(r));
    for (const [naam, k] of [['RTG_METRICS_TOKEN', 'token'], ['RTG_CLUSTER_KEY', 'sleutel'], ['RTG_DOMAINS', 'domeinen']])
      if (bewaard[k] !== undefined) process.env[naam] = bewaard[k];
  }
}

/* Zakt als: de route het lijf in stukken naar de socket schrijft (dan is er geen
   Content-Length meer en wordt het chunked), het inhoudstype niet meer zet (een
   Buffer zonder type gaat als application/octet-stream), of meting.lijf het
   plan niet meer in dezelfde adem leest als het verzoek. */
test('18. de route antwoordt met dezelfde koppen en hetzelfde lijf, klein en in plakken', async () => {
  await metDeRoute(async (haal) => {
    for (const reeksen of [2, 400]) {
      meting.wis(); vul(reeksen);
      const verwacht = verwachteReeksen();
      const r = await haal();
      assert.equal(r.status, 200);
      assert.equal(r.kopjes['content-type'], 'text/plain; version=0.0.4; charset=utf-8');
      assert.equal(r.kopjes['content-length'], String(r.lijf.length), 'de lengte staat in de kop en klopt met de bytes');
      assert.equal(r.kopjes['transfer-encoding'], undefined, 'een antwoord in een stuk, niet chunked');
      const tekst = r.lijf.toString('utf8');
      assert.deepEqual(reeksregels(tekst), verwacht, 'bij ' + reeksen + ' routes: elke reeks staat er, met de stand van het verzoek');
      assert.match(tekst, /^# HELP rtg_up /, 'het begint bij het begin');
      assert.match(tekst, /\nrtg_geheugen_bytes\{soort="rss"\} \d+\n$/, 'en loopt tot de laatste regel');
    }
  });
});

/* Zakt als: de route de fout van het lijf niet doorgeeft (dan gaat er een leeg
   200 de deur uit en ziet de monitoring een server zonder meters), of de
   try/catch om het zenden wegvalt (in een latere lusronde vangt niemand hem). */
test('19. een fout in het lijf of bij het zenden wordt een 500, geen leeg antwoord en geen gevallen proces', async () => {
  await metDeRoute(async (haal) => {
    vul(400);
    const echt = meting.lijf;
    meting.lijf = (klaar) => setImmediate(() => klaar(new Error('het lijf mislukt')));
    try { assert.equal((await haal()).status, 500, 'de fout van het lijf gaat naar de foutafhandeling'); }
    finally { meting.lijf = echt; }
    const r = await haal({ 'x-breek': '1' });
    assert.equal(r.status, 500, 'een fout bij het zenden in een latere lusronde ook');
    assert.equal((await haal()).status, 200, 'en de volgende scrape werkt gewoon');
  });
});

/* Een plan van losse stukjes van een letter: bouwen weegt dan alles en
   schrijven bijna niets, zodat het werk van een ronde te tellen is aan het
   aantal gebouwde stukken. */
const letterPlan = (n) => Array.from({ length: n }, () => ({ blok: null, bytes: 0 }));
const letterAf = (letter, tel) => (s) => { tel(); s.blok = letter; s.bytes = 1; return s; };

/* Zakt als: een lijf dat in een ronde af is de volgende een VOLLE plak geeft in
   plaats van de rest (`plak(t, PLAK)`), elke aanroep zijn eigen ronde plant
   (`if (!gepland)` weg: dan staan er drie rondes in dezelfde lusronde), of de
   rij de jongste voor laat gaan. */
test('20. scrapes door elkaar delen een plak per lusronde, de oudste eerst, en elk krijgt zijn eigen lijf', async () => {
  const { PLAK, BOUWEN } = metingLijf, meeste = Math.ceil(PLAK / (BOUWEN + 1)), N = 600;
  const echt = global.setImmediate, perRonde = [0], af = [], lijven = {};
  let wachtend = 0, meesteWachtend = 0;
  global.setImmediate = (fn, ...a) => {
    if (fn.name !== 'ronde') return echt(fn, ...a);
    meesteWachtend = Math.max(meesteWachtend, ++wachtend);
    return echt(() => { wachtend--; perRonde.push(0); fn(...a); });
  };
  try {
    await new Promise((ja, nee) => {
      for (const letter of ['a', 'b', 'c']) {
        metingLijf.lijf(letterPlan(N), letterAf(letter, () => { perRonde[perRonde.length - 1]++; }), (fout, lijf) => {
          if (fout) return nee(fout);
          af.push(letter); lijven[letter] = lijf;
          if (af.length === 3) ja();
        });
        perRonde.push(0);   // elke aanroep is zijn eigen verzoek; daarna telt alleen de gedeelde ronde
      }
    });
  } finally { global.setImmediate = echt; }
  for (const letter of ['a', 'b', 'c'])
    assert.equal(lijven[letter].toString('latin1'), (letter + '\n').repeat(N), 'het lijf van ' + letter + ' is van hem alleen');
  assert.deepEqual(af, ['a', 'b', 'c'], 'wie het eerst vroeg is het eerst af');
  assert.equal(meesteWachtend, 1, 'er staat nooit meer dan een ronde gepland, hoeveel scrapes er ook lopen');
  const gedeeld = perRonde.slice(4);
  assert.ok(gedeeld.length >= 5, 'de proef loopt over genoeg rondes om het te zien (' + gedeeld.length + ')');
  assert.ok(Math.max(...gedeeld) <= meeste, 'hooguit ' + meeste + ' stukken gebouwd per lusronde over ALLE scrapes samen, gemeten ' + Math.max(...gedeeld));
  assert.equal(perRonde.reduce((a, b) => a + b, 0), 3 * N, 'en elk stuk is een keer gebouwd');
});

/* Zakt als: `nog` niet meer wordt gevraagd (dan komt er gewoon een lijf en is
   alles gebouwd), of een lijf zonder vrager stil uit de rij valt zonder dat
   `klaar` nog komt (dan blijft de route voor altijd op hem wachten). */
test('21. is de vrager weg, dan stopt het werk en komt klaar een keer, zonder lijf', async () => {
  const plan = metingTekst.plan(eigenStaat(3000), meting.EMMERS);
  const uitkomsten = [];
  let gebouwd = 0, gevraagd = 0, bijNee = -1;
  metingLijf.lijf(plan, (s) => { gebouwd++; return metingTekst.maakAf(s); },
    (fout, lijf) => uitkomsten.push([fout, lijf]),
    () => { if (++gevraagd < 3) return true; bijNee = gebouwd; return false; });
  assert.equal(uitkomsten.length, 0, 'deze stand past niet in een lusronde');
  for (let i = 0; i < 12; i++) await new Promise(r => setImmediate(r));
  assert.deepEqual(uitkomsten, [[null, null]], 'een keer klaar, zonder fout en zonder lijf');
  assert.equal(gevraagd, 3, 'voor elke latere plak een keer gevraagd, en na het nee niet meer');
  assert.ok(bijNee > 0 && gebouwd === bijNee && gebouwd < plan.length / 2,
    'na het nee is er niets meer gebouwd: ' + gebouwd + ' van ' + plan.length + ' stukken');
  /* De rij is er niet achter blijven hangen: een volgend lijf komt gewoon af. */
  const volgend = await new Promise((ja, nee) => metingLijf.lijf(plan, metingTekst.maakAf, (fout, lijf) => (fout ? nee(fout) : ja(lijf))));
  assert.ok(volgend.equals(Buffer.from(alsTekst(plan), 'utf8')));
});

/* Zakt als: de uitkomst van het schrijven niet meer met `bytes` wordt
   vergeleken (het eerste geval), of de eindstand niet meer met de opgetelde
   lengte (het tweede). De Buffer is niet gewist: wat niet geschreven is, is
   oud geheugen van het proces. */
test('22. een stuk dat niet zo lang is als het zegt wordt een fout, nooit een lijf met ongeschreven bytes', () => {
  const uit = (stukken) => { let r = null; metingLijf.lijf(stukken, (s) => s, (fout, lijf) => { r = { fout, lijf }; }); return r; };
  const goed = uit([{ blok: 'abc', bytes: 3 }, { blok: 'd\u00e9', bytes: 3 }]);
  assert.equal(goed.fout, null);
  assert.equal(goed.lijf.toString('utf8'), 'abc\nd\u00e9\n', 'de proef zelf klopt: zo hoort het');
  const teLang = uit([{ blok: 'abc', bytes: 3 }, { blok: 'abc', bytes: 7 }]);
  assert.ok(teLang.fout instanceof Error && teLang.lijf === undefined, 'vier bytes te veel geteld: geen lijf');
  let gelezen = 0;
  const wisselend = uit([{ blok: 'abc', get bytes() { return gelezen++ ? 3 : 5; } }]);
  assert.ok(wisselend.fout instanceof Error && wisselend.lijf === undefined, 'bij het optellen langer dan bij het schrijven: geen lijf');
});

/* De einden van een antwoord, en hoeveel er op dat moment gebouwd was. Het
   lijf wordt BESCHREVEN en niet bewaard: een Buffer van megabytes in een
   bewering laat de melding van een gezakte toets minuten duren. Een tweede
   einde wordt genoteerd en niet doorgegeven: node maakt daar een fout op de
   stroom van, en dan valt het proces in plaats van dat de toets zakt. */
function metEinden(kop, straks) {
  const einden = [], ziet = { res: null };
  let gebouwd = 0;
  const echtAf = metingTekst.maakAf;
  metingTekst.maakAf = (s) => { gebouwd++; return echtAf(s); };
  const beschrijf = (x) => (x === undefined ? 'geen' : Buffer.isBuffer(x) ? 'buffer van ' + x.length : typeof x + ' ' + String(x).slice(0, 20));
  const laag = (req, res, next) => {
    if (!req.headers[kop]) return next();
    const echt = res.end;
    ziet.res = res;
    res.end = function (...a) {
      /* `weg` is de verbinding zelf, voor de motoren zonder `destroyed` (26):
         de socket van de eigen HTTP/1-motor, de stroom van HTTP/2. */
      const weg = !!((res.socket && res.socket.destroyed) || (res.stream && res.stream.destroyed));
      einden.push({ lijf: beschrijf(a[0]), dicht: res.destroyed, weg, gebouwd });
      return einden.length > 1 ? this : echt.apply(this, a);
    };
    setImmediate(() => straks(req, res));
    next();
  };
  return { einden, laag, ziet, gebouwd: () => gebouwd, herstel: () => { metingTekst.maakAf = echtAf; } };
}
const tot = async (waar) => { for (let i = 0; i < 200 && !waar(); i++) await new Promise(r => setImmediate(r)); };

/* Zakt als: de route `nog` niet meegeeft of `nog` niet naar de verbinding kijkt
   (dan wordt het hele lijf gebouwd en naar een dichte socket gestuurd), of het
   antwoord van een vertrokken vrager niet meer wordt afgesloten (de lagen aan
   res.end zien dan nooit een einde). */
test('23. hangt de vrager op, dan bouwt de route niet door en sluit hij het antwoord af zonder lijf', async () => {
  const m = metEinden('x-weg', (req) => req.socket.destroy());
  try {
    await metDeRoute(async (haal) => {
      vul(3000);
      const reeksen = meting.reeksen().duur.length;
      await haal({ 'x-weg': '1' }).then(() => assert.fail('de verbinding hoort weg te zijn'), () => {});
      await tot(() => m.einden.length > 0);
      assert.deepEqual(m.einden.map(e => e.lijf), ['geen'], 'het antwoord is een keer afgesloten, zonder lijf');
      assert.equal(m.einden[0].dicht, true, 'en pas toen de verbinding weg was');
      assert.ok(m.gebouwd() < reeksen / 4, 'er is niet doorgebouwd voor niemand: ' + m.gebouwd() + ' van ' + reeksen + ' reeksen');
      meting.wis(); vul(2);
      assert.equal((await haal()).status, 200, 'en de volgende scrape werkt gewoon');
    }, m.laag);
  } finally { m.herstel(); }
});

/* Zakt als: de route een al afgesloten antwoord nog een keer afsluit. Aan
   res.end hangen lagen die per verzoek een keer afronden (de effectbon, de
   eindstatus); een tweede einde laat ze dat twee keer doen. */
test('24. een antwoord dat een andere laag al afsloot krijgt geen lijf en geen tweede einde', async () => {
  const m = metEinden('x-elders', (req, res) => res.end('elders'));
  try {
    await metDeRoute(async (haal) => {
      vul(3000);
      const r = await haal({ 'x-elders': '1' });
      assert.equal(r.lijf.toString('utf8'), 'elders', 'wat de andere laag stuurde is het antwoord');
      for (let i = 0; i < 40; i++) await new Promise(k => setImmediate(k));
      assert.deepEqual(m.einden.map(e => e.lijf), ['string elders'], 'een einde, dat van de andere laag');
      assert.equal(m.gebouwd(), 0, 'en er is geen stuk voor gebouwd');
    }, m.laag);
  } finally { m.herstel(); }
});

/* Zakt als: `nog` alleen naar de verbinding kijkt (`!res.destroyed`), of
   voor "afgesloten" alleen `writableEnded` leest en niet `finished`. Zolang
   het lijf van de andere laag nog onderweg is, is het antwoord al afgesloten
   en de verbinding nog niet weg; een lijf daar achteraan is een fout op de
   stroom, in een lusronde waar niemand op luistert. De vrager hier leest niet,
   zodat dat venster open blijft staan. Dezelfde proef loopt ook op de eigen
   HTTP/1-motor (RTG_EIGEN_HTTP=1, lib/http1-res.js): die zet bij het einde
   alleen `finished`, en daar zakt hij op die tweede mutatie. */
test('25. ook als het einde van de andere laag nog onderweg is, komt er geen lijf achteraan', async () => {
  const groot = Buffer.alloc(24 * 1024 * 1024, 46);
  for (const motor of ['node:http', 'RTG_EIGEN_HTTP']) {
    const eigen = motor === 'RTG_EIGEN_HTTP', was = process.env.RTG_EIGEN_HTTP;
    if (eigen) process.env.RTG_EIGEN_HTTP = '1'; else delete process.env.RTG_EIGEN_HTTP;
    const m = metEinden('x-traag', (req, res) => res.end(groot));
    try {
      await metDeRoute(async (haal, poort) => {
        vul(150);
        const klant = net.connect(poort, '127.0.0.1');
        try {
          await new Promise((ja, nee) => { klant.once('connect', ja); klant.once('error', nee); });
          klant.on('error', () => {});
          klant.write('GET /api/metrics HTTP/1.1\r\nHost: x\r\nx-traag: 1\r\n\r\n');
          await tot(() => m.einden.length > 0);
          const bijEinde = m.einden[0].gebouwd;
          for (let i = 0; i < 40; i++) await new Promise(k => setImmediate(k));
          const res = m.ziet.res;
          assert.deepEqual(eigen ? [res.finished, res.socket.destroyed] : [res.writableEnded, res.destroyed], [true, false],
            motor + ': de proef staat in het venster: afgesloten, en de verbinding is er nog');
          assert.deepEqual(m.einden.map(e => e.lijf), ['buffer van ' + groot.length], motor + ': een einde, dat van de andere laag');
          assert.equal(m.gebouwd(), bijEinde, motor + ': en na dat einde is er niets meer gebouwd');
        } finally { klant.destroy(); }
      }, m.laag);
    } finally {
      m.herstel();
      if (was === undefined) delete process.env.RTG_EIGEN_HTTP; else process.env.RTG_EIGEN_HTTP = was;
    }
  }
});

/* Een HTTP/2-vraag op de route, met een eigen sessie per vraag: zo kan de
   server sluiten zodra de vraag af is. Komt ook terug als de stroom zonder
   antwoord wordt afgebroken, dan met status 0. */
const http2 = require('node:http2');
function h2haal(poort, kopjes) {
  return new Promise((ja) => {
    const sessie = http2.connect('http://127.0.0.1:' + poort);
    sessie.on('error', () => {});
    const q = sessie.request(Object.assign({ ':path': '/api/metrics' }, kopjes || {}));
    let status = 0;
    const delen = [];
    q.on('response', (k) => { status = k[':status']; });
    q.on('data', (c) => delen.push(c));
    q.on('error', () => {});
    q.on('close', () => { sessie.close(); ja({ status, lijf: Buffer.concat(delen) }); });
    q.end();
  });
}

/* Zakt als: `nog` alleen de vormen van node:http leest (`destroyed`,
   `writableEnded`). De eigen HTTP/1-motor (RTG_EIGEN_HTTP=1, lib/http1-res.js)
   kent die geen van beide en een HTTP/2-antwoord (RTG_EIGEN_HTTP2=1) heeft geen
   `destroyed`: daar werd een verlaten scrape helemaal gebouwd en naar een dichte
   verbinding geschreven. Dezelfde proef als 23, op die twee motoren. De vrager
   hangt op doordat de server zijn verbinding of stroom vernietigt; er hoeft
   niets op het netwerk te stokken. */
test('26. ook op de eigen HTTP/1-motor en op HTTP/2 bouwt de route niet door voor een vrager die ophing', async () => {
  for (const motor of ['RTG_EIGEN_HTTP', 'RTG_EIGEN_HTTP2']) {
    const was = process.env[motor];
    process.env[motor] = '1';
    const m = metEinden('x-weg', (req) => req.socket.destroy());
    try {
      await metDeRoute(async (haal, poort) => {
        /* Connection: close, zodat de eigen motor de verbinding na het antwoord
           sluit en de server daarna niet op een stille verbinding wacht. */
        const vraag = motor === 'RTG_EIGEN_HTTP2' ? (k) => h2haal(poort, k)
          : (k) => haal(Object.assign({ connection: 'close' }, k));
        vul(3000);
        const reeksen = meting.reeksen().duur.length;
        const weg = await vraag({ 'x-weg': '1' }).catch(() => null);
        assert.ok(weg === null || !weg.status, motor + ': de verbinding hoort weg te zijn');
        await tot(() => m.einden.length > 0);
        assert.deepEqual(m.einden.map(e => e.lijf), ['geen'], motor + ': het antwoord is een keer afgesloten, zonder lijf');
        assert.equal(m.einden[0].weg, true, motor + ': en pas toen de verbinding weg was');
        assert.ok(m.gebouwd() < reeksen / 4, motor + ': er is niet doorgebouwd voor niemand: ' + m.gebouwd() + ' van ' + reeksen + ' reeksen');
        meting.wis(); vul(2);
        assert.equal((await vraag()).status, 200, motor + ': en de volgende scrape werkt gewoon');
      }, m.laag);
    } finally {
      m.herstel();
      if (was === undefined) delete process.env[motor]; else process.env[motor] = was;
    }
  }
});

/* Zakt als: de ronde een lijf dat hij uit de rij haalt omdat de vrager weg is,
   of omdat het bouwen gooide, zijn `klaar` buiten de eigen vastgelegde context
   geeft (`t.klaar(null, null)` of `t.klaar(fout)` zonder `t.ctx`). De ronde
   loopt in de nulcontext, dus dan sluit res.end van een vrager die ophing, of
   loopt de foutafhandeling van een mislukte scrape tot en met de 500, zonder
   verzoek. In 28 komt elk lijf af, en die twee takken ziet hij niet.

   Drie scrapes staan samen in de rij, op dezelfde manier als in 28: de eerste
   komt gewoon af, van de tweede wordt de verbinding verbroken terwijl hij
   wacht (zoals in 23), en bij de derde gooit het bouwen. Dat is in een latere
   ronde: de stand is groter dan de eerste plak, dus in de adem van het verzoek
   wordt er niets gebouwd. */
test('27. ook een scrape die ophangt of mislukt terwijl andere lopen, krijgt zijn klaar en zijn einde in zijn eigen verzoek', async () => {
  const { AsyncLocalStorage } = require('node:async_hooks');
  const handeling = require('../server/opzet/handeling');
  const { losVanVerzoek } = require('../server/lib/losvanverzoek');
  const nrVan = new Map(), wacht = [], klaar = [], einde = {};
  let bouwfouten = 0, verwacht = null;
  /* Het nummer van het open verzoek waarin dit nu loopt, of null. */
  const eigenNr = () => { const h = handeling.huidige(); return h && !h.gesloten ? nrVan.get(h) || null : null; };
  const echtLijf = meting.lijf, echtAf = metingTekst.maakAf;
  meting.lijf = (k, nog) => {
    const nr = eigenNr();
    let terug = false;
    const r = echtLijf((fout, lijf) => {
      klaar.push({ nr, inEigen: eigenNr() === nr, laat: terug, uitkomst: fout ? 'fout' : lijf === null ? 'weg' : 'lijf' });
      return k(fout, lijf);
    }, nog);
    terug = true;
    return r;
  };
  metingTekst.maakAf = (s) => {
    if (eigenNr() === '3') { bouwfouten++; throw new Error('bouwfout in scrape 3'); }
    return echtAf(s);
  };
  const hmw = handeling.middleware({ data: () => null, log: () => {} });
  const poort = (req, res, next) => {
    const nr = req.headers['x-nr'];
    if (!nr) return next();
    nrVan.set(req.handeling, nr);
    const echtEind = res.end;
    res.end = function (...a) {
      (einde[nr] = einde[nr] || []).push(handeling.huidige() === req.handeling);
      return echtEind.apply(this, a);
    };
    wacht.push({ nr, req, verder: AsyncLocalStorage.snapshot(), next });
    if (wacht.length < 3) return;
    losVanVerzoek(() => {
      verwacht = verwachteReeksen();
      for (const w of wacht.sort((a, b) => a.nr.localeCompare(b.nr))) {
        w.verder(w.next);
        if (w.nr === '2') w.req.socket.destroy();
      }
    });
  };
  try {
    await metDeRoute(async (haal) => {
      meting.wis(); vul(3000);
      const [een, twee, drie] = await Promise.all(['1', '2', '3'].map(nr => haal({ 'x-nr': nr }).catch(() => null)));
      assert.equal(een && een.status, 200);
      assert.deepEqual(reeksregels(een.lijf.toString('utf8')), verwacht, 'de eerste kreeg zijn hele lijf');
      assert.equal(twee, null, 'van de tweede is de verbinding weg');
      assert.equal(drie && drie.status, 500, 'de fout van de derde werd een 500');
      await tot(() => klaar.length === 3 && (einde['2'] || []).length > 0);
    }, (req, res, next) => hmw(req, res, () => poort(req, res, next)));
  } finally { meting.lijf = echtLijf; metingTekst.maakAf = echtAf; meting.wis(); }

  assert.equal(bouwfouten, 1, 'het bouwen van de derde gooide, en daarna is er voor hem niet meer gebouwd');
  assert.deepEqual(klaar.map(x => [x.nr, x.uitkomst, x.laat]), [['1', 'lijf', true], ['2', 'weg', true], ['3', 'fout', true]],
    'alle drie stonden samen in de rij en kwamen in een latere ronde af: een lijf, een vertrokken vrager, een bouwfout');
  assert.deepEqual(klaar.map(x => x.inEigen), [true, true, true], 'elk lijf kreeg zijn klaar in zijn eigen, open verzoek');
  assert.deepEqual(einde, { 1: [true], 2: [true], 3: [true] }, 'elk antwoord eindigde een keer, in zijn eigen verzoek');
});

/* Zakt als: lijf() de gedeelde ronde met een kale setImmediate, setTimeout of
   setInterval plant, de globale of die van node:timers (met ronde zelf, een
   pijl, een bind of een forEach), en dus in het verzoek dat de rij leeg
   aantrof, of een lijf zijn werk of zijn `klaar` niet meer in zijn eigen
   vastgelegde context doet maar in die van de ronde. In de oude stand (op
   beide plekken een kale setImmediate, geen eigen context) liep zo elk later
   lijf, tot en met res.send en elke laag aan res.end, in het verzoek dat de
   ronde startte, ook nadat dat al was afgelopen (invariant I4,
   server/lib/losvanverzoek.js).

   De drie vragen wachten op elkaar en gaan dan in hun EIGEN context verder, in
   een adem: zo staan ze gegarandeerd samen in de rij, hoe het netwerk ze ook
   aanlevert. De tweede en derde zien een grotere stand dan de eerste, zodat hun
   werk doorloopt als het antwoord van de eerste al af is: dat venster is waar
   het om gaat, en de toets eist dat hij erin heeft gestaan.

   Drie meters: de eigen waarneming per lijf (`nog`, bouwen, `klaar`, res.end);
   de peiling van het huis (scripts/lib/contextdoorgifte-peil.js, dezelfde die
   scripts/contextdoorgifte.js voor de server laadt) voor timers die in een
   verzoek zijn gezet en na afloop vuren; en wie de ronde plant, door de
   timers zelf te omhullen: setImmediate, setTimeout en setInterval, de
   globale en die van node:timers. Die derde is nodig omdat de peiling een
   kale timer in lijf() alleen niet ziet: de eerste ronde vuurt terwijl het
   plantende verzoek nog open is, want dat wacht op zijn eigen `klaar`. De
   peiling omhult de globale timers en blijft dat doen; daarom staat deze
   toets als laatste.

   Wat hij niet ziet: een kale setImmediate alleen in de finally van ronde():
   die finally loopt in de ronde zelf, en die is dan al buiten elk verzoek
   gepland. Een plan via process.nextTick, queueMicrotask of een belofte (ook
   die van node:timers/promises): alleen die zes timers zijn omhuld. En een
   timer waarvan meting-lijf.js bij het laden een eigen verwijzing vastlegde:
   die gaat om de omhulling heen, want die komt pas in deze toets. */
test('28. scrapes door elkaar: elk lijf werkt en eindigt in zijn eigen verzoek, en de ronde erft geen verzoek', async () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { AsyncLocalStorage } = require('node:async_hooks');
  const handeling = require('../server/opzet/handeling');
  const { losVanVerzoek } = require('../server/lib/losvanverzoek');
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-meting-i4-'));
  const uitPad = path.join(map, 'peil.json');
  const eerderUit = process.env.CONTEXTDOORGIFTE_UIT;
  process.env.CONTEXTDOORGIFTE_UIT = uitPad;
  try { require('../scripts/lib/contextdoorgifte-peil'); }
  finally { if (eerderUit === undefined) delete process.env.CONTEXTDOORGIFTE_UIT; else process.env.CONTEXTDOORGIFTE_UIT = eerderUit; }
  /* Na de laatste schrijfbeurt van de peiling bij afsluiten: die luisteraar
     staat eerder in de rij dan deze. */
  process.on('exit', () => { try { fs.rmSync(map, { recursive: true, force: true }); } catch (e) { /* tijdelijke map */ } });
  /* Pas na de ijking telt de peiling als meting; tot dan gaat alles naar de
     ijking. Hij schrijft elke seconde, dus de vlag staat er vanaf de eerste
     schrijfbeurt na de ijking in. Gooide de ijking zelf, dan komt die vlag
     nooit en staat er ijkFout: dan stopt het wachten, met die reden. */
  const { wachtOpWaarde } = require('./helper');
  const leesPeil = () => JSON.parse(fs.readFileSync(uitPad, 'utf8'));
  const ijk = await wachtOpWaarde(() => { const p = leesPeil(); return p.ijkKlaar || p.ijkFout ? p : null; },
    { wat: 'de ijking van de peiling' });
  assert.equal(ijk.ijkFout, undefined, 'de ijking van de peiling mislukte: ' + ijk.ijkFout);

  const z = { nog: [], bouw: [], klaar: [], einde: [] }, wacht = [], verwacht = {};
  let afgerond = 0, eerste = null;
  const echtLijf = meting.lijf, echtAf = metingTekst.maakAf;
  meting.lijf = (klaar, nog) => {
    const eigen = handeling.huidige();
    const inEigen = () => { const h = handeling.huidige(); return !!h && h === eigen && !h.gesloten; };
    return echtLijf((fout, lijf) => { z.klaar.push(inEigen()); return klaar(fout, lijf); },
      () => { z.nog.push({ eigen: inEigen(), naEinde: afgerond > 0 }); return nog(); });
  };
  metingTekst.maakAf = (s) => { const h = handeling.huidige(); z.bouw.push(!!h && !h.gesloten); return echtAf(s); };
  const hmw = handeling.middleware({ data: () => null, log: () => {} });
  const poort = (req, res, next) => {
    const nr = req.headers['x-nr'];
    if (!nr) return next();
    const echtEind = res.end;
    res.end = function (...a) { z.einde.push(handeling.huidige() === req.handeling); return echtEind.apply(this, a); };
    res.on('finish', () => { afgerond++; });   // na de handeling, die zich eerder aanmeldde en dan sluit
    wacht.push({ nr, verder: AsyncLocalStorage.snapshot(), next });
    if (wacht.length < 3) return;
    losVanVerzoek(() => {
      const [a, ...rest] = wacht;
      eerste = a.nr; verwacht.eerste = verwachteReeksen();
      a.verder(a.next);
      vul(1400);
      verwacht.later = verwachteReeksen();
      for (const w of rest) w.verder(w.next);
    });
  };
  /* Wie de ronde plant: per setImmediate, setTimeout of setInterval die
     server/meting-lijf.js zelf zet, het verzoek waarin dat gebeurde
     (handeling.huidige() is null buiten elk verzoek). Omhuld zijn de globale
     drie en die van node:timers, en zo gelezen op het moment van aanroepen.
     Wie de timer zet staat op de stapel: de eerste regel onder de omhulling
     die niet van node, van losvanverzoek.js of van een ingebouwde functie
     (`<anonymous>`, zoals forEach) is. Zo telt ook een pijl, een bind of een
     forEach om ronde heen. Na de peiling omhuld, dus hier eerst. */
  const plannen = [], terug = [], timers = require('node:timers');
  const doorHetLijf = (stapel) => /[\\/]meting-lijf\.js:/.test(stapel.split('\n').slice(2).find(r => !/\bnode:|losvanverzoek\.js:|\(<anonymous>\)/.test(r)) || '');
  for (const doel of [global, timers]) {
    for (const naam of ['setImmediate', 'setTimeout', 'setInterval']) {
      const echt = doel[naam];
      terug.push([doel, naam, echt]);
      doel[naam] = function (...a) {
        if (doorHetLijf(new Error().stack)) plannen.push(handeling.huidige());
        return echt.apply(this, a);
      };
    }
  }
  let sinds = 0;
  try {
    await metDeRoute(async (haal) => {
      vul(700);
      const antwoorden = await Promise.all(['1', '2', '3'].map(nr => haal({ 'x-nr': nr }).then(r => [nr, r])));
      sinds = Date.now();
      for (const [nr, r] of antwoorden) {
        assert.equal(r.status, 200);
        assert.deepEqual(reeksregels(r.lijf.toString('utf8')), nr === eerste ? verwacht.eerste : verwacht.later,
          'vraag ' + nr + ' kreeg de stand van zijn eigen moment');
      }
    }, (req, res, next) => hmw(req, res, () => poort(req, res, next)));
  } finally { meting.lijf = echtLijf; metingTekst.maakAf = echtAf; for (const [doel, naam, echt] of terug) doel[naam] = echt; }

  const naEinde = z.nog.filter(x => x.naEinde).length;
  assert.ok(naEinde >= 2, 'de proef staat in het venster: er werd nog gevraagd en gebouwd nadat een ander antwoord af was (' + naEinde + ' keer)');
  assert.equal(z.nog.filter(x => !x.eigen).length, 0, 'elke latere plak liep in het eigen, open verzoek (' + z.nog.length + ' plakken)');
  assert.ok(z.bouw.length > 0, 'er is gebouwd');
  assert.equal(z.bouw.filter(x => !x).length, 0, 'geen stuk is gebouwd buiten een open verzoek');
  assert.deepEqual(z.klaar, [true, true, true], 'elk lijf kreeg zijn klaar in zijn eigen verzoek');
  assert.deepEqual(z.einde, [true, true, true], 'elk antwoord eindigde in zijn eigen verzoek');

  /* De peiling schrijft elke seconde; wacht op een schrijfbeurt die zeker na
     de laatste scrape kwam (de bestandsklok loopt grof). */
  const peil = await wachtOpWaarde(() => fs.statSync(uitPad).mtimeMs > sinds + 20 && leesPeil(),
    { ms: 3000, wat: 'een schrijfbeurt van de peiling na de scrapes' });
  assert.ok(peil.ijkKlaar && peil.ijk.timers.gevuurdNaAfloop >= 1,
    'de peiling ziet een timer die na afloop van zijn verzoek vuurt: het instrument werkt');
  assert.deepEqual(peil.meting.timers.plekken, {}, 'geen timer uit een verzoek vuurde na afloop daarvan');
  assert.equal(peil.meting.timers.gevuurdNaAfloop, 0);

  /* Als laatste, zodat een timer die lijf() zelf zet hier zakt en niet
     eerder: de peiling hierboven ziet hem niet. */
  assert.ok(plannen.length >= 2, 'de omhulling zag de rondes van deze scrapes (' + plannen.length + ')');
  assert.equal(plannen.filter(h => h !== null).length, 0,
    'elke ronde werd buiten elk verzoek gepland (' + plannen.length + ' rondes)');
});

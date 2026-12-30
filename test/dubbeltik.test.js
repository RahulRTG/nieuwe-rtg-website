/* ============================================================================
   DE DUBBELTIK (server/lib/dubbeltik.js): een herhaald schrijfverzoek doet het
   werk één keer.

   WAT HIER BEWEZEN MOET WORDEN is niet dat er iets uit de kast komt, maar dat
   de kast de juiste dingen NIET doet: geen antwoord van iemand anders
   teruggeven, geen mislukte poging vasthouden, en geen twee verzoeken zonder
   sleutel samenvouwen. Elke toets telt daarom hoe vaak het WERK is gedaan --
   niet hoe het antwoord eruitziet.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - de in-vlucht-wacht overgeslagen (tweede verzoek gewoon doorgelaten)
     -> "twee gelijktijdige verzoeken doen het werk één keer" ZAKT (RAAK)
   - de wie-hash uit de sleutel gehaald
     -> "een andere gebruiker krijgt nooit andermans antwoord" ZAKT (RAAK)
   - ook niet-2xx bewaren
     -> "een mislukte poging mag opnieuw" ZAKT (RAAK)
   - de afdruk niet vergelijken (elk lijf onder dezelfde sleutel als herhaling)
     -> "een ander lijf onder dezelfde sleutel wordt doorgelaten" ZAKT (RAAK)
   - de bytegrens niet handhaven (alleen op aantal vegen)
     -> "de kast heeft ook een grens in bytes" ZAKT (RAAK)

   Los: node --test test/dubbeltik.test.js
   ========================================================================== */
const { test } = require('node:test');
const assert = require('node:assert');
const { wachtOpWaarde } = require('./helper');
const http = require('node:http');
const { AsyncLocalStorage } = require('node:async_hooks');
const { maakDubbeltik, canoniek, sleutelUit } = require('../server/lib/dubbeltik');

/* Een piepklein Express-achtig serviertje: genoeg voor deze middleware, en
   zonder de hele app op te tuigen. res.json en res.status doen wat Express
   doet, want daar hangt de laag aan. */
function maakServer(handler, dubbeltik, idemPoort = null) {
  const mw = dubbeltik.middleware();
  const srv = http.createServer((req, res) => {
    const brokken = [];
    req.on('data', c => brokken.push(c));
    req.on('end', () => {
      let lijf = {};
      try { lijf = JSON.parse(Buffer.concat(brokken).toString() || '{}'); } catch (e) {}
      req.body = lijf;
      req.path = req.url;
      req.ip = '127.0.0.1';
      req.get = (naam) => req.headers[String(naam).toLowerCase()];
      res.set = (naam, waarde) => { res.setHeader(naam, waarde); return res; };
      res.status = (code) => { res.statusCode = code; return res; };
      /* Express zet zelf een content-length op een JSON-antwoord, en de
         dubbeltik gebruikt precies dat getal om zijn kast in bytes te begrenzen
         (in plaats van het antwoord nog een keer te serialiseren). Dit
         serviertje doet dat dus ook, anders zou de bytegrens hier alleen in de
         toets niet werken. */
      res.json = (data) => {
        const lijf = Buffer.from(JSON.stringify(data));
        res.setHeader('content-type', 'application/json');
        res.setHeader('content-length', String(lijf.length));
        res.end(lijf);
        return res;
      };
      const volgende = () => mw(req, res, () => handler(req, res));
      if (idemPoort) idemPoort(req, res, volgende); else volgende();
    });
  });
  return new Promise(klaar => srv.listen(0, '127.0.0.1', () => klaar({ srv, poort: srv.address().port })));
}

async function post(poort, pad, lijf, koppen) {
  const r = await fetch('http://127.0.0.1:' + poort + pad, {
    method: 'POST',
    headers: Object.assign({ 'content-type': 'application/json' }, koppen || {}),
    body: JSON.stringify(lijf)
  });
  const tekst = await r.text();
  let data = null;
  try { data = JSON.parse(tekst); } catch (e) { data = tekst; }
  return { status: r.status, data, herhaaldKop: r.headers.get('x-rtg-herhaald') };
}

/* Het "werk": een teller die zegt hoe vaak de route echt is uitgevoerd. Dat is
   de enige meting die ertoe doet -- twee gelijke antwoorden bewijzen niets als
   het werk twee keer is gedaan. */
function teller() {
  const staat = { gedaan: 0 };
  return {
    staat,
    handler: (req, res) => { staat.gedaan++; res.status(200).json({ id: 'nr-' + staat.gedaan }); }
  };
}

test('Diner-accountloos: uitgesteld hervatten behoudt headerpoort vóór body-dubbeltik en oorspronkelijke sleutelprioriteit', async () => {
  const dubbeltik = maakDubbeltik(), idem = require('../server/lib/idem-poort')();
  let open = true, keer = 0;
  const { srv, poort } = await maakServer((req, res) => req.idemNaToegang(() => open, () => {
    keer++; res.json({ ok: true, nummer: keer });
  }), dubbeltik, idem);
  const pad = '/api/gast/verzoek', lijf = { idem: 'body-123', tekst: 'Een servet' };
  try {
    const eerste = await post(poort, pad, lijf, { 'Idempotency-Key': 'header-123' });
    assert.strictEqual(eerste.status, 200);
    const conflict = await post(poort, pad, { ...lijf, tekst: 'Anders' }, { 'Idempotency-Key': 'header-123' });
    assert.strictEqual(conflict.status, 409, 'headerconflict wordt vóór body-doorlaten afgehandeld');
    const her = await post(poort, pad, lijf, { 'Idempotency-Key': 'header-456' });
    assert.strictEqual(her.data.nummer, eerste.data.nummer, 'andere header wijzigt de bestaande body-sleutel niet');
    assert.strictEqual(her.data.herhaald, true); assert.strictEqual(keer, 1);
    const ander = await post(poort, pad, { ...lijf, tekst: 'Anders' }, { 'Idempotency-Key': 'header-789' });
    assert.strictEqual(ander.status, 200); assert.strictEqual(keer, 2,
      'bestaand bodycontract laat andere inhoud door; geen nieuwe algemene 409-regel');
    open = false;
    for (const kop of [{}, { 'Idempotency-Key': 'header-456' }]) {
      const dicht = await post(poort, pad, lijf, kop);
      assert.strictEqual(dicht.status, 403); assert.strictEqual(dicht.data.nummer, undefined);
    }
    assert.strictEqual(keer, 2);
  } finally { srv.close(); }
});

test('Diner-accountloos: ingetrokken toegang na body-vluchtwacht geeft geen bewaard antwoord of nieuwe uitvoering', async () => {
  for (const status of [200, 409]) {
    let open = true, keer = 0, controles = 0, eersteGestart, tweedeBereikt, vrijgeven;
    const start = new Promise(r => { eersteGestart = r; });
    const tweedeErin = new Promise(r => { tweedeBereikt = r; });
    const wacht = new Promise(r => { vrijgeven = r; });
    const { srv, poort } = await maakServer((req, res) => req.idemNaToegang(() => {
      if (++controles === 2) tweedeBereikt();
      return open;
    }, async () => {
      keer++; eersteGestart(); await wacht;
      res.status(status).json(status === 200 ? { ok: true, geheim: 'eigen-antwoord' } : { error: 'geweigerd' });
    }), maakDubbeltik());
    try {
      const eerste = post(poort, '/api/gast/band', { idem: 'body-wacht' });
      await start;
      const tweede = post(poort, '/api/gast/band', { idem: 'body-wacht' });
      await tweedeErin; open = false; vrijgeven();
      const [, b] = await Promise.all([eerste, tweede]);
      assert.strictEqual(b.status, 403); assert.strictEqual(b.data.geheim, undefined);
      assert.strictEqual(keer, 1, 'ook na een geweigerde eerste uitvoering blijft de wachter dicht');
    } finally { vrijgeven(); srv.close(); }
  }
});

test('zonder sleutel verandert er niets: twee verzoeken doen twee keer het werk', async () => {
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    await post(poort, '/api/notitie', { tekst: 'hallo' });
    await post(poort, '/api/notitie', { tekst: 'hallo' });
    assert.strictEqual(t.staat.gedaan, 2, 'twee keer hetzelfde toevoegen MAG twee notities zijn');
  } finally { srv.close(); }
});

test('met dezelfde sleutel gebeurt het werk één keer, en het antwoord is gelijk', async () => {
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    const a = await post(poort, '/api/notitie', { tekst: 'hallo', idem: 'sleutel-123' });
    const b = await post(poort, '/api/notitie', { tekst: 'hallo', idem: 'sleutel-123' });
    assert.strictEqual(t.staat.gedaan, 1, 'de herhaling heeft de route niet bereikt');
    assert.strictEqual(b.data.id, a.data.id, 'en krijgt hetzelfde antwoord');
    assert.strictEqual(b.data.herhaald, true, 'met het merk dat de server het zelf zag');
    assert.strictEqual(b.herhaaldKop, '1');
    assert.strictEqual(a.data.herhaald, undefined, 'het eerste antwoord draagt dat merk niet');
  } finally { srv.close(); }
});

test('de kop Idempotency-Key doet hetzelfde als het veld in het lijf', async () => {
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    await post(poort, '/api/notitie', { tekst: 'x' }, { 'idempotency-key': 'kop-sleutel-1' });
    const b = await post(poort, '/api/notitie', { tekst: 'x' }, { 'idempotency-key': 'kop-sleutel-1' });
    assert.strictEqual(t.staat.gedaan, 1);
    assert.strictEqual(b.data.herhaald, true);
  } finally { srv.close(); }
});

test('een andere gebruiker krijgt nooit andermans antwoord, ook niet bij dezelfde sleutel', async () => {
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    const a = await post(poort, '/api/notitie', { tekst: 'x', idem: 'gedeeld-1' }, { authorization: 'Bearer aaa' });
    const b = await post(poort, '/api/notitie', { tekst: 'x', idem: 'gedeeld-1' }, { authorization: 'Bearer bbb' });
    assert.strictEqual(t.staat.gedaan, 2, 'de tweede gebruiker hoort gewoon bediend te worden');
    assert.notStrictEqual(b.data.id, a.data.id, 'en krijgt zijn eigen antwoord, niet dat van de eerste');
  } finally { srv.close(); }
});

test('dezelfde sleutel op een ANDER pad is een ander verzoek', async () => {
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    await post(poort, '/api/een', { idem: 'zelfde-sleutel' });
    await post(poort, '/api/twee', { idem: 'zelfde-sleutel' });
    assert.strictEqual(t.staat.gedaan, 2);
  } finally { srv.close(); }
});

test('een ander lijf onder dezelfde sleutel wordt doorgelaten, niet geweigerd', async () => {
  /* Deze laag weet niet WELKE velden een verzoek bepalen -- een geldroute mag
     een andere omschrijving bij dezelfde betaling krijgen. Doorlaten betekent
     hier: precies wat er zonder deze laag ook gebeurt. De strengere afdruk
     blijft bij server/lib/idem.js. */
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, maakDubbeltik());
  try {
    const a = await post(poort, '/api/notitie', { tekst: 'eerst', idem: 'sleutel-abc' });
    const b = await post(poort, '/api/notitie', { tekst: 'anders', idem: 'sleutel-abc' });
    assert.strictEqual(t.staat.gedaan, 2, 'een ander verzoek is geen herhaling');
    assert.notStrictEqual(b.data.id, a.data.id);
    assert.strictEqual(b.status, 200, 'en het is geen 409 -- dat oordeel is niet aan deze laag');
  } finally { srv.close(); }
});

test('een mislukte poging mag opnieuw', async () => {
  const staat = { gedaan: 0 };
  const handler = (req, res) => {
    staat.gedaan++;
    if (staat.gedaan === 1) return res.status(500).json({ error: 'even niet' });
    res.status(200).json({ id: 'gelukt-' + staat.gedaan });
  };
  const { srv, poort } = await maakServer(handler, maakDubbeltik());
  try {
    const a = await post(poort, '/api/notitie', { idem: 'sleutel-mis' });
    assert.strictEqual(a.status, 500);
    const b = await post(poort, '/api/notitie', { idem: 'sleutel-mis' });
    assert.strictEqual(b.status, 200, 'een tweede poging na een fout hoort gewoon te lopen');
    assert.strictEqual(staat.gedaan, 2);
  } finally { srv.close(); }
});

test('twee GELIJKTIJDIGE verzoeken met dezelfde sleutel doen het werk één keer', async () => {
  /* Dit is het geval waar een dubbeltik uit bestaat, en het geval dat een
     kast-na-afloop niet vangt: tussen "kijken of de sleutel bestaat" en "het
     antwoord opslaan" staat het hele werk. Zonder de in-vlucht-wacht passen
     allebei erdoorheen. */
  const staat = { gedaan: 0 };
  const handler = async (req, res) => {
    staat.gedaan++;
    const mijn = staat.gedaan;
    await new Promise(r => setTimeout(r, 120));      // echt werk duurt even
    res.status(200).json({ id: 'nr-' + mijn });
  };
  const { srv, poort } = await maakServer(handler, maakDubbeltik());
  try {
    const [a, b] = await Promise.all([
      post(poort, '/api/traag', { idem: 'sleutel-gelijktijdig' }),
      post(poort, '/api/traag', { idem: 'sleutel-gelijktijdig' })
    ]);
    assert.strictEqual(staat.gedaan, 1, 'de tweede heeft gewacht in plaats van het werk over te doen');
    assert.strictEqual(a.data.id, b.data.id);
    assert.ok(a.data.herhaald === true || b.data.herhaald === true, 'een van de twee is als herhaling gemerkt');
  } finally { srv.close(); }
});

test('als het eerste verzoek faalt, mag de wachter het alsnog proberen', async () => {
  const staat = { gedaan: 0 };
  const handler = async (req, res) => {
    staat.gedaan++;
    const mijn = staat.gedaan;
    await new Promise(r => setTimeout(r, 100));
    if (mijn === 1) return res.status(503).json({ error: 'druk' });
    res.status(200).json({ id: 'nr-' + mijn });
  };
  const { srv, poort } = await maakServer(handler, maakDubbeltik());
  try {
    const [a, b] = await Promise.all([
      post(poort, '/api/traag', { idem: 'sleutel-faalt-eerst' }),
      post(poort, '/api/traag', { idem: 'sleutel-faalt-eerst' })
    ]);
    assert.strictEqual(a.status, 503);
    assert.strictEqual(b.status, 200, 'de wachter hoort niet mee te vallen met een fout die niet van hem was');
    assert.strictEqual(staat.gedaan, 2);
  } finally { srv.close(); }
});

test('wachten er meer op een eerste die mislukt, dan doet er een het werk over, en in zijn eigen verzoek', async () => {
  /* De wachters worden gewekt door het verzoek dat mislukte. Zij horen niet in ZIJN verzoek verder te werken (op
     PostgreSQL hangt daar de werkkopie aan), en ook niet allemaal: dan gebeurt het werk per wachter nog een keer. */
  const lopend = new AsyncLocalStorage(), gedaan = [];
  let nr = 0;
  const handler = async (req, res) => {
    const mijn = gedaan.push([req.nr, lopend.getStore()]);
    while (nr < 4) await new Promise(r => setImmediate(r));   // tot alle vier de tikken binnen zijn
    for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
    if (mijn === 1) return res.status(503).json({ error: 'druk' });
    res.status(200).json({ id: 'nr-' + mijn });
  };
  const { srv, poort } = await maakServer(handler, maakDubbeltik(), (req, res, verder) => { req.nr = ++nr; lopend.run(req.nr, verder); });
  try {
    const uit = await Promise.all([1, 2, 3, 4].map(() => post(poort, '/api/traag', { idem: 'sleutel-vier-tikken' })));
    assert.deepStrictEqual(uit.map(r => r.status).sort(), [200, 200, 200, 503]);
    assert.strictEqual(gedaan.length, 2, 'na de mislukte poging gebeurt het werk nog een keer, niet drie keer');
    for (const [verzoek, context] of gedaan) assert.strictEqual(context, verzoek, 'wie het werk doet, doet dat in zijn eigen verzoek');
    assert.deepStrictEqual([...new Set(uit.filter(r => r.status === 200).map(r => r.data.id))], ['nr-2']);
  } finally { srv.close(); }
});

test('GET blijft ongemoeid', async () => {
  const t = teller();
  const dubbeltik = maakDubbeltik();
  const { srv, poort } = await maakServer(t.handler, dubbeltik);
  try {
    await fetch('http://127.0.0.1:' + poort + '/api/lees?idem=sleutel-get');
    assert.strictEqual(dubbeltik.staat().gezien, 0, 'een leesverzoek komt deze laag niet eens binnen');
  } finally { srv.close(); }
});

test('de kast loopt niet vol en houdt niets langer vast dan de termijn', async () => {
  let tijd = 1000;
  const dubbeltik = maakDubbeltik({ ttlMs: 500, max: 3, nu: () => tijd });
  const t = teller();
  const { srv, poort } = await maakServer(t.handler, dubbeltik);
  try {
    for (let i = 0; i < 5; i++) await post(poort, '/api/notitie', { idem: 'sleutel-vol-' + i });
    assert.ok(dubbeltik.staat().inKast <= 3, 'boven de grens valt de oudste eraf: ' + dubbeltik.staat().inKast);
    tijd += 5000;
    dubbeltik.veeg();
    assert.strictEqual(dubbeltik.staat().inKast, 0, 'na de termijn is de kast leeg');
    /* En dan is het geen herhaling meer, maar een nieuw verzoek -- dat hoort
       ook zo: een sleutel van gisteren mag geen antwoord van gisteren geven. */
    const na = await post(poort, '/api/notitie', { idem: 'sleutel-vol-4' });
    assert.strictEqual(na.data.herhaald, undefined);
  } finally { srv.close(); }
});

test('de kast heeft ook een grens in bytes, niet alleen in aantal', async () => {
  /* Vijfduizend bewaarde antwoorden van honderd kilobyte is een half gigabyte.
     Een grens op AANTAL is dus geen grens; deze toets zet de bytegrens laag en
     kijkt of de kast hem aanhoudt en of de oudste eruit valt. */
  const dubbeltik = maakDubbeltik({ maxBytes: 3000 });
  const groot = { tekst: 'x'.repeat(1500) };
  let n = 0;
  const { srv, poort } = await maakServer((req, res) => { n++; res.status(200).json(Object.assign({ n }, groot)); }, dubbeltik);
  try {
    for (let i = 0; i < 6; i++) await post(poort, '/api/groot', { idem: 'bytes-sleutel-' + i });
    const st = dubbeltik.staat();
    assert.ok(st.bytes <= 3000, 'de kast blijft binnen zijn bytegrens: ' + st.bytes);
    assert.ok(st.uitgevallen > 0, 'en er is werkelijk iets uitgevallen');
    assert.ok(st.inKast < 6, 'dus niet alle zes staan er nog: ' + st.inKast);
    /* De oudste is eruit, dus die doet het werk gewoon opnieuw -- dat is de
       eerlijke degradatie: geen bescherming meer, wel een werkend verzoek. */
    const werkVoor = n;
    await post(poort, '/api/groot', { idem: 'bytes-sleutel-0' });
    assert.strictEqual(n, werkVoor + 1, 'de oudste sleutel is vergeten en wordt gewoon uitgevoerd');
  } finally { srv.close(); }
});

test('een te korte sleutel telt niet als sleutel', () => {
  const req = { body: { idem: 'ab' }, get: () => null };
  assert.strictEqual(sleutelUit(req), null, 'twee tekens is een botsing die staat te wachten');
  assert.strictEqual(sleutelUit({ body: { idem: 'lang-genoeg' }, get: () => null }), 'lang-genoeg');
});

test('de afdruk kijkt naar het verzoek en niet naar de sleutel zelf', () => {
  assert.strictEqual(canoniek({ a: 1, idem: 'x' }), canoniek({ a: 1, idem: 'y' }),
    'anders zou elke afdruk per definitie kloppen');
  assert.notStrictEqual(canoniek({ a: 1 }), canoniek({ a: 2 }));
  assert.strictEqual(canoniek({ a: 1, b: 2 }), canoniek({ b: 2, a: 1 }), 'sleutelvolgorde is geen betekenis');
});

test('mislukt het eerste verzoek, dan blijft het tweede de enige: ook een derde wacht op hem', async () => {
  let keer = 0, eersteBezig, eersteDicht, tweedeBezig, laatEersteVallen, laatTweedeKlaar;
  const p = zet => new Promise(r => zet(r));
  const bezig1 = p(r => { eersteBezig = r; }), dicht1 = p(r => { eersteDicht = r; }), bezig2 = p(r => { tweedeBezig = r; });
  const val1 = p(r => { laatEersteVallen = r; }), klaar2 = p(r => { laatTweedeKlaar = r; });
  let erin = 0, tweedeErin;
  const wacht2 = p(r => { tweedeErin = r; }), d = maakDubbeltik(), poortwachter = d.middleware();
  const geteld = { ...d, middleware: () => (req, res, next) => { poortwachter(req, res, next); if (++erin === 2) tweedeErin(); } };
  const { srv, poort } = await maakServer(async (req, res) => {
    const ik = ++keer;
    if (ik === 1) { res.on('close', eersteDicht); eersteBezig(); await val1; return res.status(409).json({ error: 'botsing' }); }
    tweedeBezig(); await klaar2; res.status(200).json({ id: 'nr-' + ik });
  }, geteld);
  try {
    const doe = () => post(poort, '/api/x', { idem: 'zelfde' });
    const een = doe(); await bezig1;
    const twee = doe(); await wacht2; laatEersteVallen();
    assert.strictEqual((await een).status, 409);
    await Promise.all([bezig2, dicht1]);
    const drie = doe(); await wachtOpWaarde(() => erin === 3); laatTweedeKlaar();
    assert.deepStrictEqual([(await twee).data.id, (await drie).data.id, keer], ['nr-2', 'nr-2', 2]);
  } finally { laatEersteVallen(); laatTweedeKlaar(); srv.close(); }
});

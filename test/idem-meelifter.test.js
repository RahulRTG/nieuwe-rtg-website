/* WIE MEELIFT OP EEN LOPENDE HERHAALSLEUTEL, KRIJGT PAS ANTWOORD ALS HET EERSTE VERZOEK VASTLIGT
   (server/lib/idem-meelifter.js, server/db/verzoekuitkomst.js).

   Twee verzoeken met dezelfde sleutel: het tweede wacht op het eerste en geeft diens antwoord. Op PostgreSQL ligt het
   werk van het eerste pas vast als zijn antwoord klaar is, en tot dan kan het nog vervallen. Het tweede zei dan al
   "gelukt" over een boeking die niet bestaat. Hier: het wacht op de uitkomst, en doet het werk zelf als het eerste
   het niet haalde.

   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js).
   De volgorde ligt vast met haltes: het werk meldt dat het er is en wacht tot de toets het doorlaat. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const uitkomst = require('../server/db/verzoekuitkomst');
const meelifter = require('../server/lib/idem-meelifter');
const maakIdem = require('../server/lib/idem');

function halte() {
  let meld, laatDoor;
  const er = new Promise(k => { meld = k; }), door = new Promise(k => { laatDoor = k; });
  return { er, door, meld, laatDoor };
}
const stuur = (w, lijf) => fetch(w.adres + '/api/boek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lijf) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => null) }));
/* De database wijst de eerste vastlegging af waarin `tekst` staat, zoals zij een botsing afwijst. */
function botstOp(motor, tekst) {
  let keer = 1;
  motor.code = 'PG_REQUEST_CONFLICT';
  motor.faal = w => w.some(x => String(x.waardeJson).includes('"' + tekst + '"')) && keer-- > 0;
}

/* Een boeking met een herhaalsleutel. `wie` onderscheidt de verzoeken; `haltes['een werk']` houdt het werk van "een"
   tegen, `haltes['twee voor']` meldt dat "twee" bij de poort staat. `zag[wie]` is het aantal vastleggingen dat de
   database had toen de poort dat verzoek antwoord gaf. */
function huis(haltes, { tweedeKans = false } = {}) {
  const liep = {}, zag = {};
  let motor = null;
  const routes = app => {
    if (tweedeKans) app.use(herkans.terugpunt);
    const poort = maakIdem({ d: () => state.db.data, save, naam: 'boekIdem' });
    const boek = (req, tel) => poort(req.body.sleutel, req.body.afdruk || 'afdruk', async () => {
      const { wie, bedrag, werkNee } = req.body;
      liep[wie] = (liep[wie] || 0) + 1;
      const h = haltes[wie + ' werk'];
      if (h && liep[wie] === 1) { h.meld(); await h.door; }
      if (werkNee) return { ok: false, status: 402, error: 'te weinig saldo', van: wie };
      state.db.data.boek[req.body.sleutel] = { wie, bedrag, tel };
      save();
      return { ok: true, van: wie, ronde: liep[wie] };
    });
    app.post('/api/boek', async (req, res) => {
      const { wie, weiger, dubbel, samen, kijktEerst } = req.body, voor = haltes[wie + ' voor'];
      if (kijktEerst) void state.db.data.boekIdem._keys.length;   // dit verzoek heeft de sleutels al gelezen: zijn beeld is van NU
      if (voor) voor.meld();
      let r;
      if (samen) { const [a, b] = await Promise.all([boek(req, 1), boek(req, 2)]); r = { ...a, tweede: b }; }
      else r = await boek(req, 1);
      zag[wie] = motor.commits.length;
      if (dubbel) r = { ...r, tweede: await boek(req, 2) };
      if (weiger) return res.status(400).json({ error: 'nee' });
      return res.status(r.status || 200).json(r);
    });
  };
  return { liep, zag, routes, zet: m => { motor = m; }, basis: { boek: {}, boekIdem: { _keys: [] }, boekIdemAfdruk: {} } };
}
/* Geen proef hier wacht op de klok. Bleef er een meelifter hangen tot de grens van acht seconden, dan kwam hij daarna
   vaak alsnog goed uit; daarom telt ook hoe lang het duurde. */
async function proef(t, haltes, opties, doe) {
  const h = huis(haltes, opties), w = await opzet(t, h.basis, h.routes), begin = performance.now();
  h.zet(w.motor);
  try { await doe(h, w); } finally { for (const x of Object.values(haltes)) x.laatDoor(); }
  assert.ok(performance.now() - begin < meelifter.WACHT_MS / 2, 'niemand wachtte tot de grens');
}
/* "een" begint en staat in zijn werk; "twee" komt met dezelfde sleutel en staat bij de poort te wachten. */
async function beideOnderweg(w, haltes, een = {}, twee = {}) {
  const a = stuur(w, { sleutel: 'k1', wie: 'een', bedrag: 5, ...een });
  await haltes['een werk'].er;
  const b = stuur(w, { sleutel: 'k1', wie: 'twee', bedrag: 5, ...twee });
  await haltes['twee voor'].er;
  return [a, b];
}
const haltes2 = () => ({ 'een werk': halte(), 'twee voor': halte() });

test('het eerste legt vast: de meelifter krijgt hetzelfde antwoord, en pas NA de vastlegging', t => {
  const haltes = haltes2();
  return proef(t, haltes, {}, async (h, w) => {
    const [a, b] = await beideOnderweg(w, haltes, {}, { kijktEerst: true });
    haltes['een werk'].laatDoor();
    const [een, twee] = await Promise.all([a, b]);
    assert.deepEqual([een.status, een.body.herhaald, twee.status, twee.body.herhaald, twee.body.van], [200, undefined, 200, true, 'een']);
    assert.deepEqual([h.liep, h.zag.twee, w.bewaard('boek').k1.wie], [{ een: 1 }, 1, 'een'], 'het werk liep een keer, en de database had het al');
  });
});

test('het eerste botst en vervalt: de meelifter zegt geen ja over wat er niet staat, hij boekt zelf', t => {
  const haltes = haltes2();
  return proef(t, haltes, {}, async (h, w) => {
    botstOp(w.motor, 'een');
    const [a, b] = await beideOnderweg(w, haltes);
    haltes['een werk'].laatDoor();
    const [een, twee] = await Promise.all([a, b]);
    assert.deepEqual([een.status, twee.status, twee.body.herhaald, twee.body.van], [409, 200, undefined, 'twee']);
    assert.deepEqual([h.liep, w.bewaard('boek').k1.wie, w.bewaard('boekIdem')._keys], [{ een: 1, twee: 1 }, 'twee', ['k1']]);
  });
});

test('het eerste antwoordt zelf met een weigering: zijn werk vervalt en de meelifter boekt zelf', t => {
  const haltes = haltes2();
  return proef(t, haltes, {}, async (h, w) => {
    const [a, b] = await beideOnderweg(w, haltes, { weiger: true });
    haltes['een werk'].laatDoor();
    const [een, twee] = await Promise.all([a, b]);
    assert.deepEqual([een.status, twee.status, twee.body.herhaald, w.bewaard('boek').k1.wie], [400, 200, undefined, 'twee']);
  });
});

test('het eerste botst en krijgt een nieuwe ronde: die wacht niet op zichzelf, en de meelifter krijgt haar antwoord', t => {
  const haltes = haltes2();
  return proef(t, haltes, { tweedeKans: true }, async (h, w) => {
    botstOp(w.motor, 'een');
    const [a, b] = await beideOnderweg(w, haltes);
    haltes['een werk'].laatDoor();
    const [een, twee] = await Promise.all([a, b]);
    assert.deepEqual([een.status, een.body.ronde, twee.status, twee.body.herhaald, twee.body.ronde], [200, 2, 200, true, 2]);
    assert.deepEqual([h.liep, h.zag.twee, w.bewaard('boek').k1.wie], [{ een: 2 }, 1, 'een'], 'de meelifter boekte niet zelf');
  });
});

test('werk dat zelf nee zegt, is meteen het antwoord voor wie meelift: daar valt niets vast te leggen', t => {
  const haltes = haltes2();
  return proef(t, haltes, {}, async (h, w) => {
    const [a, b] = await beideOnderweg(w, haltes, { werkNee: true });
    haltes['een werk'].laatDoor();
    const [een, twee] = await Promise.all([a, b]);
    assert.deepEqual([een.status, twee.status, twee.body.herhaald, twee.body.van, h.liep], [402, 402, true, 'een', { een: 1 }]);
    const later = await stuur(w, { sleutel: 'k1', wie: 'drie', bedrag: 3 });
    assert.deepEqual([later.status, later.body.herhaald, w.bewaard('boek').k1.wie], [200, undefined, 'drie'], 'een nee wordt niet bewaard: een volgende poging mag');
  });
});

test('dezelfde sleutel voor een ander verzoek: geweigerd, ook terwijl het eerste nog loopt', t => {
  const haltes = haltes2();
  return proef(t, haltes, {}, async (h, w) => {
    const [a, b] = await beideOnderweg(w, haltes, {}, { afdruk: 'iets anders' });
    const twee = await b;
    haltes['een werk'].laatDoor();
    assert.deepEqual([twee.status, (await a).status, h.liep], [409, 200, { een: 1 }]);
  });
});

test('een verzoek dat dezelfde sleutel twee keer gebruikt, wacht niet op zichzelf', t => proef(t, {}, {}, async (h, w) => {
  const na = await stuur(w, { sleutel: 'k3', wie: 'een', bedrag: 1, dubbel: true });
  assert.deepEqual([na.status, na.body.herhaald, na.body.tweede.herhaald, h.liep.een], [200, undefined, true, 1], 'na elkaar: de tweede keer is een herhaling');
  const haltes = { 'drie werk': halte() };
  await proef(t, haltes, {}, async (h2, w2) => {
    const samen = stuur(w2, { sleutel: 'k4', wie: 'drie', bedrag: 1, samen: true });
    await haltes['drie werk'].er;
    haltes['drie werk'].laatDoor();
    const r = await samen;
    assert.deepEqual([r.status, r.body.herhaald, r.body.tweede.herhaald, h2.liep.drie, w2.bewaard('boek').k4.tel], [200, undefined, true, 1, 1], 'tegelijk: de tweede wacht op het werk van de eerste');
  });
}));

/* DE ONDERDELEN LOS. */

const inVerzoek = (req, fn) => context.voer(context.nieuw(req), fn);

test('buiten een verzoek dat later vastlegt, sluit een vlucht zodra het werk klaar is', async () => {
  const v = meelifter.maak();
  assert.equal(v.loopt('a'), undefined);
  const vlucht = v.open('a', 'afdruk');
  assert.deepEqual([v.loopt('a') === vlucht, vlucht.afdruk, v.kaart.size], [true, 'afdruk', 1]);
  v.sluit('a', vlucht, { ok: true }, true);
  assert.deepEqual([await vlucht.belofte, v.kaart.size, v.loopt('a')], [{ ok: true }, 0, undefined]);
  assert.equal(uitkomst.nu(), null);
  assert.equal(uitkomst.wacht(null), null);
  assert.equal(context.voer({ open: false, req: {} }, () => uitkomst.nu()), null, 'een gesloten verzoek, of eigen opslag, legt niets meer vast');
  assert.equal(context.voer({ open: true, req: null }, () => uitkomst.nu()), null);
});

test('de uitkomst valt een keer, en alleen "vastgelegd" telt als ja', async () => {
  const a = {}, b = {}, c = {}, d = {};
  const wa = uitkomst.wacht(a), wb = uitkomst.wacht(b), wc = uitkomst.wacht(c);
  assert.equal(uitkomst.wacht(a), wa, 'een belofte per verzoek');
  uitkomst.meld(a, true); uitkomst.meld(a, false);
  uitkomst.meld(b, 'ja'); uitkomst.meld(c, undefined);
  assert.deepEqual([await wa, await wb, await wc], [true, false, false]);
  uitkomst.meld(d, true);
  assert.equal(await uitkomst.wacht(d), true, 'wie pas vraagt als zij al gevallen is, krijgt haar meteen');
  uitkomst.meld(null, true);
});

test('een vlucht in een verzoek blijft open tot de uitkomst, en geeft dan het antwoord van de laatste ronde', async () => {
  const v = meelifter.maak(), req = {}, ander = {};
  const vlucht = inVerzoek(req, () => v.open('a', ''));
  inVerzoek(req, () => v.sluit('a', vlucht, { ok: true, ronde: 1 }, true));
  assert.equal(v.kaart.size, 1, 'het werk is klaar, de vlucht nog niet');
  assert.equal(inVerzoek(ander, () => v.loopt('a')), vlucht, 'een ander wacht op de uitkomst');
  assert.equal(v.loopt('a'), vlucht, 'en wie buiten een verzoek komt ook');
  assert.equal(inVerzoek(req, () => v.loopt('a')), undefined, 'het verzoek zelf niet');
  assert.equal(inVerzoek(req, () => v.open('a', '')), vlucht, 'een nieuwe ronde neemt haar eigen vlucht over');
  inVerzoek(req, () => v.sluit('a', vlucht, { ok: true, ronde: 2 }, true));
  uitkomst.meld(req, true);
  assert.deepEqual([await vlucht.belofte, v.kaart.size], [{ ok: true, ronde: 2 }, 0]);
});

test('vervalt het verzoek, dan krijgt de wachter VERVALLEN; zegt een latere ronde zelf nee, dan dat nee', async () => {
  const v = meelifter.maak(), een = {}, twee = {};
  const a = inVerzoek(een, () => v.open('a', ''));
  inVerzoek(een, () => v.sluit('a', a, { ok: true }, true));
  uitkomst.meld(een, false);
  assert.equal(await a.belofte, meelifter.VERVALLEN);
  const b = inVerzoek(twee, () => v.open('b', ''));
  inVerzoek(twee, () => v.sluit('b', b, { ok: true }, true));
  inVerzoek(twee, () => v.open('b', ''));
  inVerzoek(twee, () => v.sluit('b', b, { ok: false, status: 402 }, false));
  assert.equal(v.kaart.size, 1, 'de eerste ronde wacht al op de uitkomst en geeft dit door');
  uitkomst.meld(twee, false);
  assert.deepEqual(await b.belofte, { ok: false, status: 402 });
  /* ja, nee, en dan toch weer ja: dat laatste ja telt alleen als het vastligt */
  const drie = {}, c = inVerzoek(drie, () => v.open('c', ''));
  for (const [eind, staat] of [[{ ok: true }, true], [{ ok: false }, false], [{ ok: true, ronde: 3 }, true]]) {
    inVerzoek(drie, () => v.open('c', ''));
    inVerzoek(drie, () => v.sluit('c', c, eind, staat));
  }
  uitkomst.meld(drie, false);
  assert.equal(await c.belofte, meelifter.VERVALLEN);
});

test('de vlucht van een ander verzoek wordt niet overgenomen, en een oude vlucht ruimt de nieuwe niet op', async () => {
  const v = meelifter.maak(), een = {}, twee = {};
  const a = inVerzoek(een, () => v.open('a', 'x'));
  const b = inVerzoek(twee, () => v.open('a', 'y'));
  assert.notEqual(a, b);
  assert.equal(v.kaart.get('a'), b);
  inVerzoek(een, () => v.sluit('a', a, { ok: false }, false));
  assert.deepEqual([await a.belofte, v.kaart.get('a') === b], [{ ok: false }, true]);
});

test('komt de uitkomst niet, dan wacht een meelifter hoogstens acht seconden', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const v = meelifter.maak(), req = {};
  const vlucht = inVerzoek(req, () => v.open('a', ''));
  inVerzoek(req, () => v.sluit('a', vlucht, { ok: true }, true));
  let uit = 'niets';
  vlucht.belofte.then(x => { uit = x; });
  const adem = () => new Promise(k => setImmediate(k));
  t.mock.timers.tick(meelifter.WACHT_MS - 1); await adem();
  assert.equal(uit, 'niets');
  t.mock.timers.tick(1); await adem();
  assert.deepEqual([uit, v.kaart.size, meelifter.WACHT_MS], [meelifter.VERVALLEN, 0, 8000]);
});

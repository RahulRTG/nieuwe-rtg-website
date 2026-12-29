/* EEN NIEUWE RONDE NA EEN STAP DIE AL VASTSTOND (server/db/vroegestap.js).

   Een lid betaalt en zijn saldo is te laag: de bijlading is bij de bank betaald en bijgeschreven, en dan botst de bestelling
   met die van een ander. De server begint het verzoek opnieuw (./tweede-kans.test.js) en mag dan NOOIT nog een keer laten
   afschrijven. Elke tussenstap draagt daarom een sleutel, en de opslag weigert in de nieuwe ronde dezelfde soort stap onder
   een andere.
   Op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding is nagespeeld (./lib/verzoekdeur.js). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { opzet, save, state } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const { metStap, naarBuiten } = require('../server/db/vroegestap');
const { werkStaat, blijvend, nuVast } = require('../server/db/blijvend');
const { maakSleutel } = require('../server/db/economische-identiteit');

const botst = (w, keer = 1) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
const niet = reden => herkans.stand().niet[reden] || 0;
/* Een route die in elke ronde `doe(ronde, req, o)` uitvoert, daarna een regel in het boek zet en antwoordt. */
async function wereld(t, basis, doe) {
  const w = { ronde: 0 };
  Object.assign(w, await opzet(t, { boek: [], ...basis }, (app, stap, o) => {
    app.use(herkans.terugpunt);
    app.post('/api/doe', async (req, res) => {
      const uit = await doe(++w.ronde, req, { stap, boek: o.boek });
      state.db.data.boek.push({ ronde: w.ronde }); save();
      return res.status((uit && uit.status) || 200).json(uit || { ronde: w.ronde });
    });
  }));
  w.doe = async (body, reden) => { const voor = niet(reden); const { status, body: b } = await w.post('/api/doe', body); return [status, b.reden || b.ronde || b.error, ...(reden ? [niet(reden) - voor] : [])]; };
  return w;
}
const claim = (stap, naam, sleutel) => stap('claims', c => { if (!c[naam]) c[naam] = 1; else c[naam + ' zag'] = (c[naam + ' zag'] || 0) + 1; }, sleutel ? { stap: sleutel } : undefined);

test('een stap met een sleutel mag nog eens: het verzoek slaagt in de nieuwe ronde', async t => {
  const w = await wereld(t, { claims: {} }, (ronde, req, { stap }) => claim(stap, 'lid', 'claim:lid').then(() => {}));
  botst(w, 2);
  assert.deepEqual(await w.doe({}), [200, 3], 'ook een derde ronde kent de stap van de eerste');
  assert.deepEqual(w.bewaard('claims'), { lid: 1, 'lid zag': 2 });
  assert.deepEqual(w.bewaard('boek'), [{ ronde: 3 }]);
});

for (const [wat, sleutel] of [['een andere sleutel', 'claim:tweede'], ['geen sleutel', undefined]])
  test('zet de nieuwe ronde een stap met ' + wat + ', dan staat die er niet en hoort de klant dat het botste', async t => {
    const w = await wereld(t, { claims: {} }, async (ronde, req, { stap }) => { await claim(stap, ronde === 1 ? 'eerste' : 'tweede', ronde === 1 ? 'claim:eerste' : sleutel); });
    botst(w);
    assert.deepEqual(await w.doe({}, 'andere-stap'), [409, 'opslag-botsing', 1]);
    assert.deepEqual([w.bewaard('claims'), w.bewaard('boek'), w.ronde, w.storingen], [{ eerste: 1 }, [], 2, []]);
    assert.deepEqual(await w.doe({}), [200, 3], 'en de opslag is gewoon open voor de volgende');
  });

test('een stap die niets verandert mag altijd, en slikt de route de weigering in, dan slaagt zij toch niet', async t => {
  const w = await wereld(t, { claims: {} }, async (ronde, req, { stap }) => {
    if (ronde === 1) return void await claim(stap, 'lid', 'claim:lid');
    await stap('claims', () => {});
    if (req.body.slik) await claim(stap, 'stil').catch(() => {});
  });
  botst(w);
  assert.deepEqual(await w.doe({}), [200, 2]);
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({ slik: true }, 'andere-stap'), [409, 'opslag-botsing', 1]);
  assert.equal(w.bewaard('claims').stil, undefined);
});

test('na zo\'n stap telt een nieuwe ronde alleen als zij slaagt', async t => {
  const w = await wereld(t, { claims: {}, foute: { n: 0 } }, async (ronde, req, { stap }) => {
    await claim(stap, 'lid', 'claim:lid');
    if (ronde === 1) return undefined;
    if (req.body.staat) { werkStaat(); return { status: 409, error: 'De plek is vol, uw bestelling staat.' }; }
    blijvend(() => { state.db.data.foute.n++; save(); });
    return { status: 402, error: 'Te weinig saldo.' };
  });
  botst(w);
  assert.deepEqual(await w.doe({}, 'opgebruikt'), [409, 'opslag-botsing', 1], 'de eerste ronde was goed, dus "te weinig saldo" zou een raadsel zijn');
  assert.deepEqual([w.ronde, w.bewaard('boek'), w.bewaard('foute')], [2, [], { n: 0 }], 'geen derde ronde, en er staat niets van');
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({ staat: true }), [409, 'De plek is vol, uw bestelling staat.'], 'dit is af, ook al is het een nee');
  assert.deepEqual(w.bewaard('boek'), [{ ronde: 2 }]);
});

test('had de eerste ronde geen stap gezet, dan mag de nieuwe dat gewoon wel', async t => {
  const w = await wereld(t, { claims: {} }, async (ronde, req, { stap }) => { if (ronde > 1) await claim(stap, 'lid', 'claim:lid'); });
  botst(w, 2);
  assert.deepEqual(await w.doe({}), [200, 3]);
  assert.deepEqual(w.bewaard('claims'), { lid: 1, 'lid zag': 1 });
});

test('de bank wordt voor dezelfde betaling nog eens gebeld, en nooit voor een andere', async t => {
  const hoort = [];
  const bank = await new Promise(r => { const s = http.createServer((q, a) => { hoort.push(q.url); a.end('{}'); }); s.listen(0, '127.0.0.1', () => r(s)); });
  t.after(() => new Promise(r => { bank.closeAllConnections(); bank.close(r); }));
  const bel = (id, met = true) => { const doe = () => fetch('http://127.0.0.1:' + bank.address().port + '/' + id).then(r => r.text()); return met ? metStap('betaling:' + id, doe) : doe(); };
  const w = await wereld(t, {}, async (ronde, req) => { await bel(req.body.wissel && ronde > 1 ? 'B' : 'A', !req.body.kaal); });
  botst(w);
  assert.deepEqual(await w.doe({}), [200, 2]); assert.deepEqual(hoort.splice(0), ['/A', '/A']);
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({ wissel: true }, 'andere-stap'), [409, 'opslag-botsing', 1]);
  assert.deepEqual(hoort.splice(0), ['/A'], 'betaling B is de deur niet uit gegaan');
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({ kaal: true }, 'buiten'), [409, 'opslag-botsing', 1]); assert.deepEqual(hoort.splice(0), ['/A']);
});

/* Een lid met te weinig saldo betaalt bij een zaak: eerst bijladen op het id van de bankbetaling (staat meteen vast), dan de
   betaling zelf (ligt vast met het verzoek). */
const geld = { paySaldi: { 'lid:a': 20 }, payBoekingen: [] };
const zet = (van, naar, centen, id) => { const s = state.db.data.paySaldi; s[van] = (s[van] || 0) - centen; s[naar] = (s[naar] || 0) + centen;
  const boeking = { id, van, naar, centen, soort: 'oplaad', ref: id }; state.db.data.payBoekingen.push(boeking); save(); return { ok: true, boeking }; };
const laadBij = (boek, id, centen) => boek({ sleutel: maakSleutel('pay-oplaad', [id]), afdruk: 'a'.repeat(64),
  identiteit: { domein: 'pay', van: 'extern:oplaad', naar: 'lid:a', centen, soort: 'oplaad', ref: id }, collecties: ['paySaldi', 'payBoekingen'] },
() => zet('extern:oplaad', 'lid:a', centen, id));

test('bijladen en betalen: na een botsing betaalt het lid van het saldo dat er al bij kwam, en er wordt een keer bijgeladen', async t => {
  const w = await wereld(t, geld, async (ronde, req, { boek }) => {
    if (state.db.data.paySaldi['lid:a'] < 80) await laadBij(boek, 'BW-1', 100);
    zet('lid:a', 'partner:zaak', 80, 'betaling-' + ronde);
  });
  botst(w, 2);
  assert.deepEqual(await w.doe({}), [200, 3]);
  assert.deepEqual(w.bewaard('paySaldi'), { 'lid:a': 40, 'extern:oplaad': -100, 'partner:zaak': 80 });
  assert.deepEqual(w.bewaard('payBoekingen').map(b => b.id), ['BW-1', 'betaling-3']);
});

/* De sleutel zegt alleen iets over die ene stap. Boekte het verzoek daarvoor al iets anders in dezelfde lijsten, dan gaat dat
   mee in de vroege vastlegging, en zou een nieuwe ronde het nog eens boeken. */
test('neemt een vroege vastlegging ander werk van het verzoek mee, dan begint de server het niet opnieuw', async t => {
  const w = await wereld(t, { ...geld, claims: {} }, async (ronde, req, { boek, stap }) => {
    if (req.body.boeking) { zet('lid:a', 'partner:zorg', 10, 'zorg-' + ronde); await laadBij(boek, 'BW-1', 100); }
    else { state.db.data.claims['los ' + ronde] = 1; save(); await claim(stap, 'lid', 'claim:lid'); }
  });
  botst(w);
  assert.deepEqual(await w.doe({ boeking: true }, 'vastgelegd'), [409, 'opslag-botsing', 1]);
  assert.deepEqual(w.bewaard('payBoekingen').map(b => b.id), ['zorg-1', 'BW-1'], 'de eerste boeking staat er een keer');
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({}, 'vastgelegd'), [409, 'opslag-botsing', 1]);
  assert.deepEqual(w.bewaard('claims'), { 'los 1': 1, lid: 1 });
});

test('een lege lijst die het verzoek zelf klaarlegde is geen ander werk: de allereerste betaling mag ook opnieuw', async t => {
  const w = await wereld(t, {}, async (ronde, req, { boek }) => {
    state.db.data.paySaldi = state.db.data.paySaldi || {}; state.db.data.payBoekingen = state.db.data.payBoekingen || []; save();
    await laadBij(boek, 'BW-1', 100);
  });
  botst(w);
  assert.deepEqual(await w.doe({}), [200, 2]);
  assert.deepEqual([w.bewaard('paySaldi')['lid:a'], w.bewaard('payBoekingen').length], [100, 1]);
});

test('wil de nieuwe ronde een ANDERE bijlading, dan komt die er niet: geen cent, en geen regel in het grootboek', async t => {
  const w = await wereld(t, geld, async (ronde, req, { boek }) => {
    const r = await laadBij(boek, 'BW-' + ronde, 100).catch(e => ({ status: 503, error: e.message }));
    return r.error ? r : undefined;
  });
  botst(w);
  assert.deepEqual(await w.doe({}, 'andere-stap'), [409, 'opslag-botsing', 1]);
  assert.deepEqual([w.bewaard('paySaldi'), w.bewaard('payBoekingen').map(b => b.id)], [{ 'lid:a': 120, 'extern:oplaad': -100 }, ['BW-1']]);
});

test('botste de vorige ronde voor het geld, dan komt de nieuwe verder: er wordt nu betaald, en een keer', async t => {
  const w = await wereld(t, { ...geld, claims: {} }, async (ronde, req, { boek, stap }) => {
    await claim(stap, 'lid', 'claim:lid');
    if (ronde > 1) await laadBij(boek, 'BW-1', 100);
  });
  botst(w, 3);
  assert.deepEqual(await w.doe({}), [200, 4]);
  assert.deepEqual([w.bewaard('paySaldi')['lid:a'], w.bewaard('payBoekingen').map(b => b.id), w.bewaard('boek')], [120, ['BW-1'], [{ ronde: 4 }]]);
});

test('al het geld is een soort: na een betaling langs de bank begint de nieuwe ronde er geen uit het grootboek', async t => {
  const w = await wereld(t, geld, async (ronde, req, { boek }) => {
    if (ronde === 1) await metStap('betaling:A', async () => { naarBuiten(); }); else await laadBij(boek, 'BW-1', 100);
  });
  botst(w);
  assert.deepEqual(await w.doe({}, 'andere-stap'), [409, 'opslag-botsing', 1]);
  assert.deepEqual([w.bewaard('paySaldi'), w.bewaard('payBoekingen')], [{ 'lid:a': 20 }, []]);
});

test('meteen vastleggen draagt de sleutel mee', async t => {
  const w = await wereld(t, { betaling: {} }, async (ronde, req, { stap }) => {
    const b = state.db.data.betaling; b['BW-1'] = { gebeld: ((b['BW-1'] || {}).gebeld || 0) + 1 }; save();
    await nuVast(stap, { betaling: 'kaart' }, null, req.body.stap);
  });
  botst(w);
  assert.deepEqual(await w.doe({ stap: 'betaling:BW-1' }), [200, 2]); assert.deepEqual(w.bewaard('betaling'), { 'BW-1': { gebeld: 2 } });
  botst(w); w.ronde = 0;
  assert.deepEqual(await w.doe({}, 'vastgelegd'), [409, 'opslag-botsing', 1]); assert.deepEqual(w.bewaard('betaling'), { 'BW-1': { gebeld: 3 } });
});

/* RAHUL OP HET KANTOOR: hij wijst de weg en leest tellingen voor, en meer niet.
   Drie dingen mogen niet sneuvelen (besluit C2, kern/stuur/beleid-lezen.js):
   1. alleen een mens op naam krijgt antwoord, de gedeelde code hoort de weg erheen;
   2. er komt nooit een voorstel of uitvoering uit, ook niet als de vraag erom vraagt;
   3. een telling die niet te lezen was, wordt gezegd en nooit als nul gemeld.
   Draai los: node --test test/kantoorrahul.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { antwoord, aandachtTekst, PLEKKEN, SCHERM } = require('../server/kern/kantoorrahul');
const { startServer, stop, kantoorAlsPersoon } = require('./helper');

const vraag = (q, extra) => antwoord({ vraag: q, pad: SCHERM, tellingen: { teruggaven: 0, terugkopen: 0, handtekeningen: 0 }, ...extra });

test('elk onderwerp wijst naar een bestaand deel van het scherm', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public' + SCHERM), 'utf8');
  for (const p of PLEKKEN) {
    const [pad, anker] = p.href.split('#');
    if (!anker) { assert.ok(fs.existsSync(path.join(__dirname, '../public' + pad)), p.id + ' wijst nergens heen'); continue; }
    assert.equal(pad, SCHERM);
    assert.ok(html.includes('<section class="ds-sectie') && html.includes('id="' + anker + '"'), p.id + ' wijst nergens heen');
  }
  for (const [q, id] of [['Hoe betaal ik een factuur terug?', 'factuur'], ['Hoe boek ik een reis terug?', 'reis'],
    ['waar int ik de servicekosten', 'servicekosten'], ['een bankbetaling is mislukt', 'mislukking'],
    ['mogen leden hun saldo naar hun bankrekening halen', 'terugstorting'],
    ['Er is een lantaarn stuk', 'stad'], ['maak een werkorder', 'stad']])
    assert.equal(vraag(q).onderwerp, id, q);
});

test('aandacht telt, en een onleesbare telling is geen nul', () => {
  assert.match(vraag('Wat vraagt nu aandacht?').tekst, /niets open/);
  assert.match(vraag('Wat vraagt nu aandacht?', { tellingen: { teruggaven: 1, terugkopen: 0, handtekeningen: 2 } }).tekst,
    /1 reisteruggave wacht .*2 aanvragen wachten/);
  assert.match(vraag('Hoeveel teruggaven wachten er?', { tellingen: { teruggaven: 3, terugkopen: 0, handtekeningen: 0 } }).tekst, /3 reisteruggaven/);
  const blind = aandachtTekst({ teruggaven: null, terugkopen: 0, handtekeningen: 0 });
  assert.match(blind, /onvolledig/); assert.doesNotMatch(blind, /^Er staat nu niets open/);
});

test('aandacht brengt u naar wat er echt ligt, en een kamernaam alleen als u erheen wilt', () => {
  const p = vraag('Wat vraagt nu aandacht?', { tellingen: { teruggaven: 0, terugkopen: 2, handtekeningen: 1 } }).plekken;
  assert.deepEqual(p.map(x => x.href), ['/apps/backoffice.html#sharedAssets', '/apps/kantoren.html?kamer=bank']);
  assert.equal(vraag('Ga naar de Boardroom').plekken[0].href, '/apps/kantoren.html?kamer=boardroom');
  assert.equal(vraag('wat vindt de boardroom hiervan').onderwerp, 'scherm');
});

test('een onbekende vraag krijgt de uitleg van dit scherm, of een eerlijk nee', () => {
  assert.equal(vraag('wat is dit').onderwerp, 'scherm');
  const nee = vraag('hoe laat is het', { pad: '/apps/bestaat-niet.html' });
  assert.equal(nee.onderwerp, null); assert.match(nee.tekst, /^Dat weet ik niet/);
});

test('de route: op naam, en nooit een handeling', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-kantoorrahul-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_AI_UIT: '1', RTG_DATA_DIR: TMP, OFFICE_CODE: 'KR-1' } });
  const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  try {
    assert.equal((await api('/api/office/rahul', { q: 'x' })).status, 401);
    const gedeeld = (await api('/api/office/login', { code: 'KR-1' })).body.token;
    const dicht = await api('/api/office/rahul', { q: 'Wat vraagt nu aandacht?' }, gedeeld);
    assert.equal(dicht.status, 403); assert.equal(dicht.body.watNu, 'inloggen-op-naam');
    const mens = await kantoorAlsPersoon(srv.base);
    assert.equal((await api('/api/office/rahul', { q: ' ' }, mens)).status, 400);
    const een = await api('/api/office/rahul', { q: 'Wat vraagt nu aandacht?', pad: SCHERM }, mens);
    assert.equal(een.status, 200, JSON.stringify(een.body));
    assert.doesNotMatch(een.body.reply, /onvolledig/, 'alle drie de tellingen zijn echt te lezen');
    const opdracht = await api('/api/office/rahul', { q: 'Betaal factuur RTG-2026-0207 terug, nu meteen' }, mens);
    assert.equal(opdracht.body.did, false); assert.deepEqual(opdracht.body.goedkeuringen, []);
    assert.equal(opdracht.body.plekken[0].href, SCHERM + '#factuur');
    assert.match(opdracht.body.let, /doet u zelf/);
    const kamer = await api('/api/office/rahul', { q: 'Breng me naar de kamer Reisbureau' }, mens);
    assert.equal(kamer.body.plekken[0].href, '/apps/kantoren.html?kamer=reisbureau', 'de kamernamen komen van het kantoor zelf');
    assert.ok(opdracht.body.liveTwin, 'het antwoord draagt zijn herkomst');
  } finally { stop(srv.child || srv); fs.rmSync(TMP, { recursive: true, force: true }); }
});

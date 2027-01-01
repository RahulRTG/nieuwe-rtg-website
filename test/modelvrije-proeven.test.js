'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { maakOffice } = require('../server/kern/office');
const { bouwBrief } = require('../server/kern/office/documentbouw');
const { voorlezen } = require('../server/lib/voorlezen-regels');
const { voorleesTekst } = require('../server/kern/office/voorlezen');
const maakAdvies = require('../server/kern/reisbureau-advies');
test('voorlezen decodeert zichtbare documenttekst precies eenmaal', () => {
  assert.equal(voorleesTekst('<p>A&nbsp;&amp;&nbsp;B &lt; C &gt; D</p>'), ' A & B < C > D ');
  assert.equal(voorleesTekst('&amp;lt;script&amp;gt; &amp;amp;'), '&lt;script&gt; &amp;');
});
const feiten = { ontvanger: 'Team Reizen', onderwerp: 'Mijn reiswens', feiten: 'Wij reizen met twee personen.',
  vervolg: 'Wilt u de beschikbaarheid controleren?', afzender: 'Lid Test' };
function wereld() {
  const db = { data: {}, async verversVerzoekCollectie(sleutel) { assert.equal(sleutel, 'officeDocs'); } };
  const office = maakOffice({ db, crypto, save() {}, codenaamVan: k => k,
    schoon: (v, max) => String(v ?? '').trim().slice(0, max), sseToCustomer() {},
    anthropic: { messages: { create() { throw new Error('Model mag niet worden gebruikt'); } } } }).office;
  return { db, office };
}
test('harde budgetgrens wint van de beste trefwoordmatch; centen en gezelschap tellen mee', async () => {
  const reizen = [{ id: 'duur', titel: 'Zon strand zee', prijs: 100 },
    { id: 'past', titel: 'Stad', prijs: 10.01 }, { id: 'onbekend', prijs: 0 }];
  const kern = maakAdvies({ reizen: () => reizen });
  const r = await kern.advies('zon strand zee', { personen: 3, budget: 30.03 });
  assert.equal(r.reis.id, 'past'); assert.equal(r.totaal, 30.03);
  assert.equal(r.ai, false); assert.equal(r.geboekt, false);
  assert.deepEqual(r.uitgesloten.map(x => x.id), ['duur', 'onbekend']);
  assert.equal((await kern.advies('zon', { personen: 3, budget: 30.02 })).reis, null);
  assert.equal(reizen.length, 3);
});
test('ongeldige en niet ondersteunde voorwaarden worden nooit stil genegeerd', async () => {
  const kern = maakAdvies({ reizen: () => [{ id: 'a', prijs: 1 }] });
  for (const v of [null, [], { personen: 0 }, { personen: 1.5 }, { budget: '100' },
    { budget: NaN }, { budget: Infinity }, { budget: -1 }, { budget: 1.001 }, { dagen: 3 }])
    assert.equal((await kern.advies('', v)).status, 400, JSON.stringify(v));
});
test('brief vraagt complete expliciete feiten en verzint geen akkoord', () => {
  const r = bouwBrief(feiten);
  assert.equal(r.ai, false); assert.equal(r.concept, true);
  assert.ok(r.voorstel.includes(feiten.feiten));
  assert.ok(r.voorstel.includes(feiten.vervolg));
  assert.equal(r.onderbouwing.feitenGecontroleerd, false);
  for (const v of [null, {}, { ...feiten, feiten: '' }, { ...feiten, afzender: 'a\nb' },
    { ...feiten, feiten: 'x'.repeat(2501) }, { ...feiten, constructor: 'extra' }])
    assert.equal(bouwBrief(v).status, 400);
});
for (const key of ['lid-rtg', 'lid-lifestyle', 'lid-business', 'sup:ZAAK', 'rtg:kantoor', 'rtf:GEZIN:ouder']) {
  test('brief via dezelfde Office-kern: ' + key + ', bewaren en heropenen met AI aan én uit', async () => {
    const oud = process.env.RTG_AI_UIT;
    try {
      for (const stand of ['0', '1']) {
        process.env.RTG_AI_UIT = stand;
        const { office, db } = wereld();
        const { id } = office.maak(key, { soort: 'tekst' });
        db.data.officeDocs[id].beheer.classificatie = 'strikt';
        const r = await office.ai(key, id, 'brief', feiten);
        assert.equal(r.voorstel, bouwBrief(feiten).voorstel);
        assert.equal(office.open(key, id).inhoud.tekst, '', 'voorstel schrijft niet stil');
        assert.equal(office.bewaar(key, id, { inhoud: { tekst: r.voorstel } }).status, 200);
        assert.equal(office.open(key, id).inhoud.tekst, r.voorstel);
        assert.equal((await office.ai('vreemde', id, 'brief', feiten)).status, 403);
        assert.equal((await office.ai('vreemde', id, 'voorlezen', {})).status, 403);
      }
    } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
  });
}
test('voorlezen faalt gesloten bij ontbrekende motor en ongeldige invoer', async () => {
  assert.equal((await voorlezen('')).status, 400);
  assert.equal((await voorlezen('x'.repeat(1801))).status, 400);
  const oud = process.env.RTG_ESPEAK_NG_BIN;
  process.env.RTG_ESPEAK_NG_BIN = '/geen/rtg/espeak-ng';
  try { assert.equal((await voorlezen('Dit blijft lokaal.')).status, 503); }
  finally { if (oud === undefined) delete process.env.RTG_ESPEAK_NG_BIN; else process.env.RTG_ESPEAK_NG_BIN = oud; }
});

function voorleesProef(t, key = 'lezer') {
  const oud = { id: 'doc', key: 'eigenaar', soort: 'tekst', inhoud: { tekst: 'PRIVE-BRON' },
    gedeeldMet: [key], beheer: { classificatie: 'intern' } };
  const bron = { document: structuredClone(oud), sessie: true, bereikbaar: true };
  const begonnen = Promise.withResolvers(), vrij = Promise.withResolvers(); let aanroepen = 0;
  t.after(() => vrij.resolve());
  t.mock.method(require('../server/kern/office/voorlezen'), 'leesDocument', async () => {
    aanroepen++; begonnen.resolve(); await vrij.promise;
    if (bron.fout) throw Error('PRIVE-VOORLEESFOUT');
    return { status: 200, transcript: 'PRIVE-TRANSCRIPT', audio: 'PRIVE-AUDIO' };
  });
  const authority = () => bron.sessie; authority.ververs = async () => bron.sessie;
  const req = { aiAuthority: authority };
  const deps = { docMet: () => oud, ...require('../server/kern/office/rechten'),
    verversDocument: async (_id, controle) => {
      if (!bron.bereikbaar) throw Error('bron onbereikbaar');
      return controle(bron.document);
    } };
  const doe = (context = true) => {
    const fn = () => require('../server/kern/office/schrijfhulp')(deps).aiHulp(key, 'doc', 'voorlezen', {});
    return context ? require('../server/ai-context').inContext({ req }, fn) : fn();
  };
  return { bron, req, deps, doe, begonnen, vrij, aanroepen: () => aanroepen };
}
for (const key of ['lid', 'sup:ZAAK', 'rtg:kantoor', 'rtf:GEZIN:ouder', 'rtf:kantoor'])
  test('Voorlezen behoudt leesrecht zonder schrijfrecht: ' + key, async t => {
    const x = voorleesProef(t, key); x.vrij.resolve(); const r = await x.doe();
    assert.equal(r.status, 200); assert.equal(r.transcript, 'PRIVE-TRANSCRIPT'); assert.equal(x.aanroepen(), 1);
  });
for (const [naam, wijzig] of [
  ['leesrecht', x => { x.bron.document.gedeeldMet = []; }],
  ['classificatie', x => { x.bron.document.beheer.classificatie = 'strikt'; }],
  ['inhoud', x => { x.bron.document.inhoud.tekst = 'NIEUWE-BRON'; }],
  ['verwijdering', x => { x.bron.document = null; }],
  ['sessie', x => { x.bron.sessie = false; }],
  ['onbereikbare bron', x => { x.bron.bereikbaar = false; }]
]) test('Voorlezen weigert wachtende audio na gewijzigde ' + naam, async t => {
  const x = voorleesProef(t), bezig = x.doe(); await x.begonnen.promise; wijzig(x); x.vrij.resolve();
  const r = await bezig; assert.equal(r.status, 403); assert.doesNotMatch(JSON.stringify(r), /PRIVE|audio|transcript/);
});
for (const ontbreekt of ['bron', 'sessie', 'context']) test('Voorlezen start niet zonder actuele ' + ontbreekt, async t => {
  const x = voorleesProef(t); x.vrij.resolve();
  if (ontbreekt === 'bron') delete x.deps.verversDocument;
  if (ontbreekt === 'sessie') delete x.req.aiAuthority;
  const r = await x.doe(ontbreekt !== 'context'); assert.equal(r.status, 403); assert.equal(x.aanroepen(), 0);
});

test('Voorlezen verbergt een uitvoeringsfout na sessie-intrekking', async t => {
  const x = voorleesProef(t), bezig = x.doe(); await x.begonnen.promise;
  x.bron.sessie = false; x.bron.fout = true; x.vrij.resolve();
  const r = await bezig; assert.equal(r.status, 403); assert.doesNotMatch(JSON.stringify(r), /PRIVE|audio|transcript/);
});
test('Voorlezen behoudt een echte uitvoeringsfout bij ongewijzigd gezag', async t => {
  const x = voorleesProef(t); x.bron.fout = true; x.vrij.resolve();
  await assert.rejects(x.doe(), /PRIVE-VOORLEESFOUT/);
});

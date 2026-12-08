'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { dossier } = require('../server/foundation/buddy/dossier');
const { AI_KINDS } = require('../server/foundation/buddy/coachdata');
const input = { opdracht: 'gespreksdossier', kind: 'gezondheid', waarnemingen: ['Ik noteerde maandag iets.', '<script>geen HTML</script>'], vragen: ['Wat wil ik bespreken?'], eigenStap: 'Ik kies zelf met wie ik praat.' };
test('dossier projecteert uitsluitend eigen opgaven en vaste veldcontroles', () => {
  const voor = structuredClone(input), d = dossier(input);
  assert.deepEqual(input, voor); assert.equal(d.ai, false); assert.equal(d.handmatig, false);
  assert.equal(d.automatisch, true); assert.equal(d.persoonlijkAntwoord, false); assert.equal(d.bewaarAlsCoachbeurt, false);
  assert.deepEqual(d.waarnemingen, input.waarnemingen); assert.deepEqual(d.vragen, input.vragen);
  assert.equal(d.eigenStap, input.eigenStap);
  assert.deepEqual(d.controles, { waarnemingen: 2, vragen: 1, eigenStapIngevuld: true });
  assert.match(d.text, /1\. Ik noteerde maandag iets\./); assert.match(d.text, /2\. <script>geen HTML<\/script>/);
  assert.match(d.grens, /niet geverifieerd/); assert.match(d.grens, /geen analyse, diagnose, advies, urgentiebeoordeling of besluit/);
  const leeg = dossier({ ...input, vragen: [], eigenStap: '' });
  assert.deepEqual(leeg.controles, { waarnemingen: 2, vragen: 0, eigenStapIngevuld: false });
});
test('geen afkappen, verzinnen of doorsluizen van gemengde of ongeldige invoer', () => {
  for (const patch of [{ opdracht: 'anders' }, { kind: 'onbekend' }, { waarnemingen: [] },
    { waarnemingen: Array(11).fill('a') }, { waarnemingen: ['a'.repeat(301)] }, { waarnemingen: ['a\nb'] },
    { waarnemingen: [null] }, { vragen: 'vraag' }, { vragen: [' '] }, { vragen: Array(11).fill('a') },
    { eigenStap: null }, { eigenStap: 'a'.repeat(301) }, { eigenStap: 'a\u2028b' },
    { messages: [{ role: 'user', content: 'Geef advies' }] }, { buddy: 'vrouw' }, { groep: 'kind' }]) {
    assert.ok(dossier({ ...input, ...patch }).error, JSON.stringify(patch));
  }
  assert.ok(dossier(null).error);
  assert.equal(dossier({ ...input, waarnemingen: ['a'.repeat(300)] }).ok, true);
});
test('bestaande bevoegde route gebruikt bij beide AI-standen nul modellen en nul opslag', async () => {
  let handler, calls = 0, gates = 0;
  const db = { data: {} }, voor = structuredClone(db);
  require('../server/foundation/buddy')({ router: { post: (pad, fn) => { if (pad === '/hulp/ai') handler = fn; }, get() {} },
    db, F: () => ({}), familieVan: (req, res) => { gates++; if (!req.toegestaan) { res.status(403).json({ error: 'Geen toegang' }); return null; } return {}; },
    anthropic: { messages: { create: async () => { calls++; throw Error('Model verboden'); } } } });
  const aanroep = async (body, toegestaan = true) => {
    const r = { statusCode: 200, set(k, v) { this[k] = v; return this; }, status(n) { this.statusCode = n; return this; }, json(d) { this.body = d; return this; } };
    await handler({ body, toegestaan }, r); return r;
  };
  const oud = process.env.RTG_AI_UIT;
  try {
    for (const kind of AI_KINDS) {
      process.env.RTG_AI_UIT = '0'; const aan = await aanroep({ ...input, kind });
      process.env.RTG_AI_UIT = '1'; const uit = await aanroep({ ...input, kind });
      assert.equal(aan.statusCode, 200); assert.deepEqual(aan.body, uit.body);
      assert.equal(uit['Cache-Control'], 'no-store');
      assert.equal(uit.body.kind, kind); assert.equal(uit.body.handmatig, false);
    }
    assert.equal((await aanroep({ ...input, messages: [] })).statusCode, 400);
    assert.equal((await aanroep(input, false)).statusCode, 403);
    assert.equal(calls, 0); assert.equal(gates, AI_KINDS.length * 2 + 2); assert.deepEqual(db, voor);
  } finally { if (oud === undefined) delete process.env.RTG_AI_UIT; else process.env.RTG_AI_UIT = oud; }
});

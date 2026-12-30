/* TWEE VERZOEKEN DIE TEGELIJK BEWIJS BIJSCHRIJVEN (server/pg/verzoekbewijs.js).

   Het bewijsvlak is een keten: elke regel draagt de vingerafdruk van de regel ervoor. Twee betalingen tegelijk
   beginnen na dezelfde regel. Hier schrijft het echte bewijsvlak beide kanten, en telt de uitkomst: alles van
   beide staat er, een keer, en de keten sluit. Wat al vastlag, verandert nooit.
   Door een echt verzoek heen, met een betaling: test/betaalwaarheid-vast.test.js. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { maakPlane } = require('../server/kern/bewijsvlak/plane');
const { verifieerLedger } = require('../server/kern/bewijsvlak/ledger-verifier');
const { voegBijzonderSamen } = require('../server/pg/verzoekbijzonder');

const kloon = x => JSON.parse(JSON.stringify(x));
const vlak = (state, at) => maakPlane({ state, nu: () => at, save() {} });
const LAATST = '2026-12-29T10:00:00.000Z', NU = '2026-12-29T11:00:00.000Z', LATER = '2026-12-29T11:00:01.000Z';
/* Een stand waar `doe` het bewijsvlak op laat schrijven, vanaf `bron`. */
const schrijf = (bron, at, doe) => { const state = kloon(bron); doe(vlak(state, at)); return state; };
const regel = (naam, boundary = 'geld') => v => v.ledger.append({ boundary, claimId: naam });
const meet = (naam, extra) => v => v.metrics.record({ capability: 'payment.authorize', outcome: 'SUCCEEDED', durationMs: 4, domainOutcome: naam, ...extra });
const voeg = (b, o, h) => voegBijzonderSamen('trustEvidence', b, o, h, () => b);
const botst = fn => assert.throws(fn, { code: 'PG_REQUEST_CONFLICT' });
const claims = state => state.ledger.map(r => r.claimId);
const begin = () => schrijf({}, LAATST, v => { regel('eerste')(v); regel('elders', 'connection:vonk')(v); });

test('beide regels staan er, elk een keer, en elke keten sluit', () => {
  const b = begin(), o = schrijf(b, NU, v => { regel('van ons')(v); regel('ook van ons', 'connection:vonk')(v); });
  const h = schrijf(b, LATER, v => { regel('van hen')(v); regel('nog een van hen')(v); });
  const voor = kloon([b, o, h]), uit = voeg(b, o, h);
  assert.deepEqual(claims(uit), ['eerste', 'elders', 'van hen', 'nog een van hen', 'van ons', 'ook van ons']);
  assert.deepEqual(verifieerLedger(uit.ledger), { ok: true, records: 6, lastHash: uit.ledger.at(-1).hash });
  assert.deepEqual(uit.ledger.slice(0, 4), h.ledger, 'wat al vastlag staat er letter voor letter nog');
  assert.equal(uit.ledger[4].previousHash, h.ledger[3].hash, 'onze regel volgt nu op de laatste van hen');
  assert.equal(uit.ledger[5].previousHash, b.ledger[1].hash, 'en de andere grens houdt haar eigen keten');
  assert.deepEqual([b, o, h], voor, 'de samenvoeging verandert geen van de drie standen');
});

test('schreef maar een kant iets, dan geldt die', () => {
  const b = begin(), o = schrijf(b, NU, regel('van ons'));
  assert.deepEqual(voeg(b, o, b).ledger, o.ledger); assert.deepEqual(voeg(b, b, o).ledger, o.ledger);
  assert.deepEqual(claims(voeg(undefined, o, {})), ['eerste', 'elders', 'van ons'], 'ook als er nog niets vastlag');
});

test('een regel die al met een eerdere stap van hetzelfde verzoek vastligt, komt er geen tweede keer bij', () => {
  const b = begin(), eerst = schrijf(b, NU, regel('betaling'));
  const h = voeg(b, eerst, schrijf(b, NU, regel('van hen')));     // de stap halverwege, na een regel van een ander
  const o = schrijf(eerst, LATER, regel('na de stap'));           // het verzoek ging verder op zijn eigen stand
  const uit = voeg(b, o, h);
  assert.deepEqual(claims(uit), ['eerste', 'elders', 'van hen', 'betaling', 'na de stap']);
  assert.equal(verifieerLedger(uit.ledger).ok, true);
});

test('twee regels met hetzelfde nummer, op dezelfde milliseconde geschreven, blijven twee regels', () => {
  const b = begin(), o = schrijf(b, NU, v => v.ledger.append({ boundary: 'geld', stepId: 'ons' }));
  const h = schrijf(b, NU, v => v.ledger.append({ boundary: 'geld', stepId: 'hen' }));
  assert.equal(o.ledger[2].evidenceRecordId, h.ledger[2].evidenceRecordId, 'de proef: het nummer is echt gelijk');
  const uit = voeg(b, o, h), nummers = uit.ledger.map(r => r.evidenceRecordId);
  assert.deepEqual(uit.ledger.slice(2).map(r => r.stepId), ['hen', 'ons']);
  assert.equal(new Set(nummers).size, 4); assert.equal(verifieerLedger(uit.ledger).ok, true);
});

test('wie een bestaande regel verandert of weghaalt, krijgt een botsing, ook als hij er een bij zet', () => {
  const b = begin(), h = schrijf(b, LATER, regel('van hen'));
  const anders = schrijf(b, NU, regel('van ons')); anders.ledger[0].decision = 'ALLOW';
  const korter = kloon(b); korter.ledger.pop();
  const geruild = kloon(b); geruild.ledger.reverse();
  for (const o of [anders, korter, geruild]) { botst(() => voeg(b, o, h)); botst(() => voeg(b, o, b)); }
  botst(() => voeg(b, { ...kloon(b), ledger: { 0: 'geen lijst' } }, h));
});

test('de metingen van beide tellen, ook als ze precies hetzelfde telden', () => {
  const b = schrijf(begin(), LAATST, meet('A'));
  const o = schrijf(b, NU, v => { meet('A')(v); meet('B', { durationMs: 90 })(v); }), h = schrijf(b, LATER, meet('A'));
  const uit = voeg(b, o, h).metrics, c = uit.buckets['2026-12-29'].capabilities['payment.authorize'];
  assert.deepEqual([c.attempts, c.succeeded, c.durationCount, c.durationSumMs], [4, 4, 4, 102]);
  assert.deepEqual(c.domainOutcomes, { A: 3, B: 1 });
  assert.equal(c.durationBuckets.at(-1), 4); assert.equal(c.durationBuckets[2], 3, 'de drie van 4 ms');
  assert.deepEqual([c.firstAt, c.lastAt, uit.sequence], [LAATST, LATER, 4]);
  const leeg = schrijf({}, LAATST, () => {}), een = schrijf(leeg, NU, meet('A')), twee = schrijf(leeg, LATER, meet('A'));
  const vers = voeg(leeg, een, twee).metrics;
  assert.equal(vers.version, 1, 'een versienummer is geen teller');
  assert.deepEqual([vers.sequence, vers.buckets['2026-12-29'].capabilities['payment.authorize'].attempts], [2, 2]);
  assert.deepEqual([vers.buckets['2026-12-29'].firstAt, vers.buckets['2026-12-29'].lastAt], [NU, LATER]);
});

test('de records onder hun eigen nummer komen naast elkaar, en eenzelfde nummer met een andere inhoud botst', () => {
  const b = begin(), o = kloon(b), h = kloon(b);
  o.v3.evidence.een = { evidenceId: 'een', value: 1 }; h.v3.evidence.twee = { evidenceId: 'twee', value: 2 };
  assert.deepEqual(Object.keys(voeg(b, o, h).v3.evidence).sort(), ['een', 'twee']);
  h.v3.evidence.een = { evidenceId: 'een', value: 3 };
  botst(() => voeg(b, o, h));
  h.v3.evidence.een = { evidenceId: 'een', value: 1 };
  assert.deepEqual(voeg(b, o, h).v3.evidence.een, { evidenceId: 'een', value: 1 }, 'dezelfde inhoud is hetzelfde record');
});

test('wie alleen inleest wat een ander vastlegde, krijgt daar geen botsing op', () => {
  const b = begin(), o = schrijf(b, NU, regel('van ons')), h = schrijf(b, LATER, regel('van hen'));
  assert.equal(voegBijzonderSamen('trustEvidence', b, o, h), null);
});

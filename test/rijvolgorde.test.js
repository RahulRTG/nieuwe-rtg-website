/* EEN NIEUWE RIJ HOUDT HAAR PLEK als twee kanten tegelijk dezelfde lijst veranderen (volgorde, server/db/merge.js).

   Veel lijsten staan nieuwste vooraan en bewaren er een paar honderd: `unshift`, dan `slice(0, 300)`. De samenvoeging
   zette achteraan wat er bij kwam. Op een volle lijst viel dat bij de volgende handeling van de rand: twee kassa's
   verkochten tegelijk, beide kregen "gelukt", en na de derde verkoop stonden hun bonnen nergens meer.

   Er zijn vier plekken die lijsten samenvoegen, en ze horen alle vier hetzelfde te doen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { merge3 } = require('../server/db/merge');
const publiceer = require('../server/db/collectie-publicatie');
const { voegVeilig } = require('../server/pg/verzoekmerge');
const { volg } = require('../server/pg/verzoekbasis');
const { opzet, save, state } = require('./lib/verzoekdeur');

const lijst = namen => namen.split('').map(id => ({ id }));
const namen = l => l.map(r => r.id).join('');
const WEGEN = {
  'opslag op bestand': merge3,
  'de vastlegging van een verzoek': (b, ons, hun) => voegVeilig(b, ons, hun, 'proef'),
  'inlezen wat een ander schreef': volg,
  'een vroege vastlegging naast open werk': (b, ons, hun) => {
    const dataNu = { proef: ons };
    publiceer({ dataNu, sleutel: 'proef', basisJson: JSON.stringify(b), commitWaarde: hun, commitJson: JSON.stringify(hun),
      versie: 2, toegepast: new Map(), laatsteJson: new Map() });
    return dataNu.proef;
  }
};
// [wat er gebeurt, basis, ons, wat er vastligt, uitkomst]
const GEVALLEN = [
  ['allebei een vooraan', 'abc', 'xabc', 'yabc', 'xyabc'],
  ['allebei een achteraan', 'abc', 'abcx', 'abcy', 'abcyx'],
  ['ergens tussenin', 'abc', 'axbc', 'abyc', 'axbyc'],
  ['een volle lijst: vooraan erbij, achteraan eraf', 'abc', 'xab', 'yab', 'xyab'],
  ['de buur is intussen weg', 'abc', 'xabcz', 'bc', 'xbcz'],
  ['een lijst die net begint', '', 'x', 'y', 'xy'],
  ['alleen de onze is anders geordend', 'abc', 'cba', 'yabc', 'ycba'],
  ['alleen de vastgelegde is anders geordend', 'abc', 'xabc', 'cba', 'xcba'],
  ['allebei anders geordend: wat vastligt geldt', 'abc', 'bac', 'cab', 'cab']
];
for (const [weg, voeg] of Object.entries(WEGEN)) test('de plek van een rij bij ' + weg, () => {
  for (const [wat, b, ons, hun, uit] of GEVALLEN) assert.equal(namen(voeg(lijst(b), lijst(ons), lijst(hun))), uit, wat);
});

test('welke rijen er ook bij komen of weggaan, wat vastligt houdt zijn volgorde en niets staat er dubbel', () => {
  let zaad = 7; const kans = () => ((zaad = (zaad * 1103515245 + 12345) % 2147483648) / 2147483648);
  for (let keer = 0; keer < 3000; keer++) {
    const b = [...'abcdefgh'].filter(() => kans() < 0.6);
    const kant = nieuw => { const l = b.filter(() => kans() < 0.8); for (const n of nieuw) if (kans() < 0.6) l.splice(Math.floor(kans() * (l.length + 1)), 0, n); return l.join(''); };
    const ons = kant('xyz'), hun = kant('pqr'), uit = namen(voegVeilig(lijst(b.join('')), lijst(ons), lijst(hun), 'proef'));
    const wat = `${b.join('')} | ${ons} | ${hun} -> ${uit}`;
    assert.equal(new Set(uit).size, uit.length, wat);
    assert.deepEqual([...uit].sort(), [...new Set([...ons, ...hun])].filter(n => !b.includes(n) || (ons.includes(n) && hun.includes(n))).sort(), wat);
    assert.equal([...uit].filter(n => hun.includes(n)).join(''), [...hun].filter(n => uit.includes(n)).join(''), wat);
    assert.equal([...uit].filter(n => ons.includes(n)).join(''), [...ons].filter(n => uit.includes(n)).join(''), wat);
  }
});

test('ook tweehonderdduizend nieuwe rijen op een plek passen', () => {
  const veel = Array.from({ length: 200000 }, (_, i) => ({ id: 'n' + i }));
  const uit = voegVeilig(lijst('ab'), [...lijst('a'), ...veel, ...lijst('b')], lijst('abc'), 'proef');
  assert.deepEqual([uit.length, uit[0].id, uit[1].id, uit.at(-2).id, uit.at(-1).id], [200003, 'a', 'n0', 'b', 'c']);
});

test('twee verkopen tegelijk op een volle bonnenlijst, daarna nog een: alle drie de bonnen staan er', async t => {
  const vol = Array.from({ length: 300 }, (_, i) => ({ id: 'oud' + i }));
  const k = await opzet(t, { posSales: { ZAAK: vol } }, app => app.post('/verkoop', (q, r) => {
    const bonnen = state.db.data.posSales;
    bonnen.ZAAK.unshift({ id: q.body.id }); bonnen.ZAAK = bonnen.ZAAK.slice(0, 300);   // zoals de gewone kassa
    save(); r.json({ ok: true });
  }));
  k.motor.traag = 30;
  const uit = await Promise.all(['een', 'twee'].map(id => k.post('/verkoop', { id })));
  assert.deepEqual(uit.map(r => r.status), [200, 200]);
  await k.post('/verkoop', { id: 'drie' });
  assert.deepEqual(k.bewaard('posSales').ZAAK.slice(0, 3).map(b => b.id).sort(), ['drie', 'een', 'twee']);
  assert.equal(k.bewaard('posSales').ZAAK.length, 300);
});

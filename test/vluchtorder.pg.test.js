/* De vluchtorder op een echte PostgreSQL met twee onafhankelijke instances:
   samen verkopen ze nooit een stoel dubbel, en een order is heel of niets. */
'use strict';
const test = require('node:test');
const { verplichtAlle } = require('./infra');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const PG_URL = process.env.DATABASE_URL || process.env.PG_URL;
verplichtAlle([['pg', !!PG_URL]], 'vereist een echte DATABASE_URL voor twee onafhankelijke instances');

test('twee instances verkopen dezelfde vlucht: geen stoel dubbel', { timeout: 120000 }, async () => {
  const { maakPg } = require('../server/pg');
  const { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis');
  const { maakLuchthaven } = require('../server/kern/luchthaven');
  const nieuw = () => maakPg({ merge3, kluis, log: { warn() {} }, url: PG_URL });
  const a = nieuw(), b = nieuw();
  try {
    await a.pool.query('DROP TABLE IF EXISTS kv');
    await a.pool.query('DROP SEQUENCE IF EXISTS kv_ver_seq');
    await a.schema();
    const d = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const vl = (id, stoelen) => ({ id, nummer: id.toUpperCase(), soort: 'vertrek', bestemming: 'Lissabon', datum: d, tijd: '10:00',
      gate: 'A1', status: 'gepland', verkoop: { stoelen, prijs: 100 } });
    const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), plek = (label, minuten) => ({ label, plaats: label, lat: 45, lng: 5, minuten });
    const deel = (id, soort, bestemming, n, tijd, stoelen, m) => ({ id, nummer: id.toUpperCase(), soort, bestemming, datum: dag(n), tijd, status: soort === 'aankomst' ? 'onderweg' : 'gepland', verkoop: Object.assign({ stoelen, prijs: 100 }, m) });
    const retour = [deel('r1', 'vertrek', 'Parijs', 9, '08:00', 30, { aankomst: plek('Parijs', 90) }),
      deel('r2', 'elders', 'Oslo', 9, '13:00', 17, { vertrek: plek('Parijs'), aankomst: plek('Oslo', 120) }),
      deel('r3', 'aankomst', 'RTG Airport', 13, '18:00', 25, { vertrek: plek('Oslo', 180) })];
    await a.flush({ luchthaven: { vluchten: [vl('v1', 40), vl('v2', 5), ...retour], boekingen: [], koffers: [], security: [], charters: [], vips: [], lounge: [] } }, true);
    const kern = async pg => {
      const data = await pg.laadAlles();
      return maakLuchthaven({ db: { data, writable: true }, save() {}, crypto, bewerkCollectie: (s, werk) => pg.bewerkCollectie(s, data, werk),
        kern: () => ({ mijnReizen: () => ({ reizen: [] }) }) }).lucht;
    };
    const k = [await kern(a), await kern(b)];
    const uit = await Promise.all(Array.from({ length: 60 }, (_, i) =>
      k[i % 2].orderMaak({ key: 'l' + i }, 'L' + i, { id: 'v1', aantal: 1 + (i % 3), prijs: 100, idem: 'i' + i }).then(r => ({ r, i }))));
    const goed = uit.filter(x => x.r.ok);
    await Promise.all(goed.slice(0, 12).map(({ r, i }) => k[(i + 1) % 2].orderWijzig({ key: 'l' + i }, r.order.id,
      { soort: 'verplaats', vluchtId: 'v2', versie: 1, verschil: 0, idem: 'w' + i })));
    const { rows } = await a.pool.query('SELECT val FROM kv WHERE key=$1', ['luchthaven']);
    const l = JSON.parse(kluis.ontsleutel(rows[0].val));
    const levend = l.boekingen.filter(x => x.status !== 'geannuleerd');
    const op = id => levend.filter(x => x.vluchtId === id).length;
    assert.ok(op('v1') <= 40 && op('v2') <= 5 && op('v2') >= 3, op('v1') + ' en ' + op('v2'));
    assert.equal(levend.length, goed.reduce((s, x) => s + x.r.order.reizigers.length, 0), 'geen plaats verdwenen of verdubbeld');
    assert.equal(l.orders.length, goed.length);
    for (const o of l.orders) assert.ok(o.reizigers.every(r => r.heen.boekingen.length === 1 && levend.some(x => x.id === r.heen.boekingen[0] && x.vluchtId === o.heen)), 'een order staat in zijn geheel op een vlucht');
    /* een retour met overstap, via beide instances tegelijk: het krapste stuk
       bepaalt hoeveel er meegaan, en elk stuk is even vol */
    const reis = await Promise.all(Array.from({ length: 40 }, (_, i) =>
      k[i % 2].orderMaak({ key: 'r' + i }, 'R' + i, { id: 'r1+r2', terug: 'r3', aantal: 1 + (i % 3), prijs: 300, idem: 'r' + i })));
    const mee = reis.filter(x => x.ok).reduce((s, x) => s + x.order.reizigers.length, 0);
    const na = JSON.parse(kluis.ontsleutel((await a.pool.query('SELECT val FROM kv WHERE key=$1', ['luchthaven'])).rows[0].val));
    assert.equal(mee, 17, JSON.stringify(reis.find(x => !x.ok)));
    for (const id of ['r1', 'r2', 'r3']) assert.equal(na.boekingen.filter(x => x.vluchtId === id && x.status !== 'geannuleerd').length, 17, id);
    /* dezelfde herhaalsleutel tegelijk aan beide instances */
    const twee = await Promise.all(k.map(x => x.orderMaak({ key: 'dub' }, 'D', { id: 'v2', aantal: 1, prijs: 100, idem: 'zelfde' })));
    assert.ok(twee.every(x => x.ok) ? twee[0].order.id === twee[1].order.id : twee.every(x => x.status === 409), JSON.stringify(twee));
  } finally { await Promise.allSettled([a.sluit(), b.sluit()]); }
});

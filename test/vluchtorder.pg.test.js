/* De vluchtorder op een echte PostgreSQL met twee onafhankelijke instances:
   samen verkopen ze nooit een stoel dubbel, en een order is heel of niets. En de
   verzekeraar bij die order: twee collega's op twee servers geven samen een
   antwoord, na loskoppelen komt er geen meer bij, en vraagt het lid het opnieuw,
   dan loopt er daarna een vraag en geen twee. */
'use strict';
const test = require('node:test');
const { verplichtAlle } = require('./infra');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const melding = require('./lib/meldingstub');
const PG_URL = process.env.DATABASE_URL || process.env.PG_URL;
verplichtAlle([['pg', !!PG_URL]], 'vereist een echte DATABASE_URL voor twee onafhankelijke instances');

test('twee instances verkopen dezelfde vlucht: geen stoel dubbel', { timeout: 120000 }, async () => {
  const { maakPg } = require('../server/pg');
  const { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis');
  const { maakLuchthaven } = require('../server/kern/luchthaven');
  const V = require('../server/kern/luchthaven/verbinding');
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
      deel('r3', 'aankomst', 'RTG Airport', 13, '18:00', 25, { vertrek: plek('Oslo', 180) }),
      deel('r4', 'vertrek', 'Oslo', 16, '08:00', 40, { aankomst: plek('Oslo', 180) }), deel('r5', 'aankomst', 'RTG Airport', 19, '18:00', 11, { vertrek: plek('Oslo', 180) })];
    const vluchten = [vl('v1', 40), vl('v2', 5), ...retour], kenmerk = id => V.kenmerk(V.verbinding({ vluchten }, id));
    await a.flush({ luchthaven: { vluchten, boekingen: [], koffers: [], security: [], charters: [], vips: [], lounge: [] } }, true);
    const kern = async pg => {
      const data = await pg.laadAlles();
      return maakLuchthaven({ db: { data, writable: true }, save() {}, crypto, bewerkCollectie: (s, werk) => pg.bewerkCollectie(s, data, werk),
        kern: () => ({ mijnReizen: () => ({ reizen: [] }) }) }).lucht;
    };
    const k = [await kern(a), await kern(b)];
    const uit = await Promise.all(Array.from({ length: 60 }, (_, i) =>
      k[i % 2].orderMaak({ key: 'l' + i }, 'L' + i, { id: 'v1', aantal: 1 + (i % 3), prijs: 100, kenmerk: kenmerk('v1'), idem: 'i' + i }).then(r => ({ r, i }))));
    const goed = uit.filter(x => x.r.ok);
    /* eerst ziet ieder zijn voorstel, daarna gaan ze tegelijk akkoord */
    const zag = (wie, id, wens) => k[wie].orderVoorstel(...id, wens).then(x => x.voorstel.kenmerk);
    const eerst = await Promise.all(goed.slice(0, 12).map(({ r, i }) => zag((i + 1) % 2, [{ key: 'l' + i }, r.order.id], { soort: 'verplaats', vluchtId: 'v2' })));
    await Promise.all(goed.slice(0, 12).map(({ r, i }, n) => k[(i + 1) % 2].orderWijzig({ key: 'l' + i }, r.order.id,
      { soort: 'verplaats', vluchtId: 'v2', versie: 1, verschil: 0, kenmerk: eerst[n], idem: 'w' + i })));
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
      k[i % 2].orderMaak({ key: 'r' + i }, 'R' + i, { id: 'r1+r2', terug: 'r3', aantal: 1 + (i % 3), prijs: 300, kenmerk: kenmerk('r1+r2'), terugKenmerk: kenmerk('r3'), idem: 'r' + i })));
    const mee = reis.filter(x => x.ok).reduce((s, x) => s + x.order.reizigers.length, 0);
    const na = JSON.parse(kluis.ontsleutel((await a.pool.query('SELECT val FROM kv WHERE key=$1', ['luchthaven'])).rows[0].val));
    assert.equal(mee, 17, JSON.stringify(reis.find(x => !x.ok)));
    for (const id of ['r1', 'r2', 'r3']) assert.equal(na.boekingen.filter(x => x.vluchtId === id && x.status !== 'geannuleerd').length, 17, id);
    /* nu is de terugvlucht het krapst, en wil iedereen hem er tegelijk bij: het
       lid boekte op de ene server en vraagt de terugreis op de andere */
    const los = await Promise.all(Array.from({ length: 30 }, (_, i) => k[i % 2].orderMaak({ key: 't' + i }, 'T' + i, { id: 'r4', aantal: 1, prijs: 100, kenmerk: kenmerk('r4'), idem: 't' + i })));
    const terug = await Promise.all(los.map((x, i) => zag((i + 1) % 2, [{ key: 't' + i }, x.order.id], { soort: 'terug-erbij', vluchtId: 'r5' })));
    const erbij = await Promise.all(los.map((x, i) => k[(i + 1) % 2].orderWijzig({ key: 't' + i }, x.order.id, { soort: 'terug-erbij', vluchtId: 'r5', versie: 1, verschil: 100, kenmerk: terug[i], idem: 'tw' + i })));
    const eind = JSON.parse(kluis.ontsleutel((await a.pool.query('SELECT val FROM kv WHERE key=$1', ['luchthaven'])).rows[0].val)), vol = id => eind.boekingen.filter(x => x.vluchtId === id && x.status !== 'geannuleerd').length;
    assert.deepEqual([erbij.filter(x => x.ok).length, vol('r5'), vol('r4')], [11, 11, 30]);
    erbij.forEach((x, i) => { const o = eind.orders.find(y => y.id === los[i].order.id); assert.deepEqual([o.terug, o.versie, !!o.reizigers[0].terug], x.ok ? ['r5', 2, true] : [null, 1, false]); });
    /* dezelfde herhaalsleutel tegelijk aan beide instances */
    const twee = await Promise.all(k.map(x => x.orderMaak({ key: 'dub' }, 'D', { id: 'v2', aantal: 1, prijs: 100, kenmerk: kenmerk('v2'), idem: 'zelfde' })));
    assert.ok(twee.every(x => x.ok) ? twee[0].order.id === twee[1].order.id : twee.every(x => x.status === 409), JSON.stringify(twee));
  } finally { await Promise.allSettled([a.sluit(), b.sluit()]); }
});

test('twee instances antwoorden tegelijk namens de verzekeraar: een antwoord, nooit na loskoppelen, en nooit twee lopende vragen', { timeout: 120000 }, async () => {
  const { maakPg } = require('../server/pg');
  const { merge3 } = require('../server/db/merge');
  const kluis = require('../server/kluis');
  const { maakReispolis } = require('../server/kern/reispolis');
  const nieuw = () => maakPg({ merge3, kluis, log: { warn() {} }, url: PG_URL });
  const a = nieuw(), b = nieuw();
  try {
    await a.pool.query('DROP TABLE IF EXISTS kv');
    await a.pool.query('DROP SEQUENCE IF EXISTS kv_ver_seq');
    await a.schema();
    const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10), N = 24;
    const rij = i => ({ polissen: [{ id: 'rp' + i, code: 'A', codenaam: 'L' + i, van: dag(0), tot: dag(30), status: 'gekoppeld' }],
      vragen: [{ id: 'pv' + i, code: 'A', polisId: 'rp' + i, codenaam: 'L' + i, orderId: 'or' + i, versie: 1, van: dag(5), stand: 'open', antwoord: null, gekozen: null, at: 'x', waarde: 1, waardeMist: [], opties: [] }] });
    await a.flush({ reispolis: Object.fromEntries(Array.from({ length: N }, (_, i) => ['l' + i, rij(i)])) }, true);
    const kern = async pg => {
      const data = await pg.laadAlles(); let berichten = 0;
      const { reispolis } = maakReispolis({ kern: { reisoverzicht: async () => ({ stil: [], reizen: [] }), lucht: { orderVoorstel: async () => ({ ok: true, voorstel: { verschil: 100, gevolgen: { bijkomend: 0, stil: [], regels: [] } } }),
          mijnOrders: async () => ({ orders: Array.from({ length: 200 + N }, (_, i) => ({ id: 'or' + i, versie: 1, status: 'actief', vlucht: { id: 'v1', datum: dag(5) }, alternatieven: [{ id: 'v2', datum: dag(6), tijd: '10:00' }] })) }) } },
        db: { data, writable: true }, bewerkCollectie: (s, werk) => pg.bewerkCollectie(s, data, werk), crypto, schoon: (v, n) => String(v == null ? '' : v).trim().slice(0, n),
        keyVanCodenaam: async c => ({ key: 'n' + c }), notify: melding(() => { berichten++; }), notifySupplier: melding() });
      return { p: reispolis, berichten: () => berichten };
    };
    const k = [await kern(a), await kern(b)], zeg = (i, wie) => k[i].p.antwoord('A', { id: 'pv' + wie, dekt: { vlucht: true }, max: 100 + i, toelichting: 'Balie ' + i });
    const stand = async () => JSON.parse(kluis.ontsleutel((await a.pool.query('SELECT val FROM kv WHERE key=$1', ['reispolis'])).rows[0].val));
    /* elke vraag krijgt op hetzelfde moment van elke server een ander antwoord */
    const uit = await Promise.all(Array.from({ length: N }, (_, i) => Promise.all([zeg(0, i), zeg(1, i)])));
    const na = await stand();
    uit.forEach((paar, i) => {
      assert.deepEqual(paar.map(x => (x.ok ? 'ja' : x.status)).sort(), [409, 'ja'], 'vraag ' + i);
      assert.equal(na['l' + i].vragen[0].antwoord.max, 100 + paar.findIndex(x => x.ok), 'het antwoord dat ja kreeg staat er, en is niet overschreven');
    });
    assert.equal(k[0].berichten() + k[1].berichten(), N, 'het lid hoort het een keer');
    /* twee uitnodigingen tegelijk voor hetzelfde lid */
    const nodig = await Promise.all(k.map(x => x.p.nodigUit('A', { codenaam: 'X', van: dag(0), tot: dag(9) })));
    assert.deepEqual(nodig.map(x => (x.ok ? 'ja' : x.status)).sort(), [409, 'ja']); assert.equal((await stand()).nX.polissen.length, 1);
    /* loskoppelen op de ene server, antwoorden op de andere: tegelijk, en bij elke
       derde pas nadat het antwoord er al stond */
    const los = Array.from({ length: N }, (_, i) => 'm' + i), dicht = Object.fromEntries(los.map((key, i) => [key, rij(100 + i)]));
    await a.bewerkCollectie('reispolis', {}, x => { Object.assign(x, dicht); return {}; }); k[0] = await kern(a); k[1] = await kern(b);
    await Promise.all(los.map(async (key, i) => {
      const weg = () => k[i % 2].p.koppel(key, { id: 'rp' + (100 + i), ja: false }), z = zeg(1 - (i % 2), 100 + i);
      if (i % 3 === 0) { assert.equal((await z).ok, true); await weg(); } else await Promise.all([weg(), z]);
    }));
    const eind = await stand();
    for (const key of los) assert.deepEqual([eind[key].polissen[0].status, eind[key].vragen[0].stand, eind[key].vragen[0].antwoord], ['losgekoppeld', 'ingetrokken', null], key);
    /* het lid vraagt het opnieuw op de ene server terwijl de verzekeraar de oude
       vraag op de andere beantwoordt: daarna loopt er altijd precies een */
    const weer = Array.from({ length: N }, (_, i) => 'w' + i), nog = Object.fromEntries(weer.map((key, i) => [key, rij(200 + i)]));
    await a.bewerkCollectie('reispolis', {}, x => { Object.assign(x, nog); return {}; }); k[0] = await kern(a); k[1] = await kern(b);
    await Promise.all(weer.map(async (key, i) => {
      const lid = k[i % 2].p, om = { orderId: 'or' + (200 + i) }, kijk = await lid.vraag({ key }, om);
      const [v] = await Promise.all([lid.vraag({ key }, Object.assign({ akkoord: true, versie: 1, controle: kijk.controle }, om)), zeg(1 - (i % 2), 200 + i)]); assert.equal(v.ok, true, v.error);
    }));
    const slot = await stand(); for (const key of weer) assert.deepEqual(slot[key].vragen.map(v => v.stand).sort(), ['open', 'vervallen'], key);
  } finally { await Promise.allSettled([a.sluit(), b.sluit()]); }
});

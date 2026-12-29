/* DE REIS OP EEN ECHTE POSTGRESQL, over HTTP en in een eigen lege database.

   Lokaal leeft elke wijziging meteen. Op PostgreSQL leeft een gewone wijziging
   in haar verzoek tot het antwoord, en een eigen vastlegging niet. Drie soorten
   fouten zijn daarom alleen hier te zien, en alle drie waren ze er:
   1. LEZEN MAAKT NIETS AAN. Een scherm dat bij het kijken een lege bak neerzet,
      geeft een 500 zolang er nog niets is.
   2. WAT DE AIRLINE WIJZIGT, BLIJFT. Nalezen wie dat moet horen mag de
      vertraging zelf niet wegdrukken.
   3. VALT DE SERVER OM TIJDENS EEN HELE REIS, dan staat daarna alles er of is
      al het geld terug. Hij valt hier echt om (test/lib/reis-pg.js zegt hoe).
   test/heelreis.test.js doet dat laatste na elke stap, met namaakopslag. Ligt de
   wijziging al vast en mislukt daarna pas het antwoord: test/reis-antwoord.pg.test.js.
   Draai los: DATABASE_URL=postgres://... node --test test/reis-opslag.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const reisPg = require('./lib/reis-pg'), { dag } = reisPg;
const bron = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!bron, 'de reis op PostgreSQL vereist een echte database');

const VAN = { lat: 38.915, lng: 1.456, label: 'Talamanca' }, NAAR = { lat: 41.15, lng: -8.61, label: 'Hotel in Porto' };
/* Wie een route onder de reis toevoegt, zegt hier of hij leest of schrijft. */
const LEEST = {
  lid: { '/api/member/reisoverzicht': {}, '/api/member/reispolis': {}, '/api/member/vluchten/bord': {}, '/api/member/vluchten/mijn': {}, '/api/member/vluchten/orders': {},
    '/api/member/vluchten/zoek': { van: 'RTG Airport', naar: 'Porto', datum: dag(5), aantal: 1 }, '/api/mob/heelreis/mijn': {}, '/api/mob/heelreis/plan': f => ({ vluchtId: f.vlucht, aantal: 2, van: VAN, naar: NAAR }),
    '/api/mob/heelreis/aanbod': { stad: 'Ibiza', van: dag(5), tot: dag(7), personen: 2 }, '/api/verblijf/mijn': {}, '/api/mob/mijn': {} },
  zaak: { '/api/supplier/reispolis': {} }
};
const LEEST_LATER = ['/api/member/vluchten/reisinfo', '/api/member/vluchten/order/voorstel'];   // vragen een order; hieronder, na het boeken
const SCHRIJFT = ['/api/member/reispolis/koppel', '/api/member/reispolis/vraag', '/api/member/vluchten/boek', '/api/member/vluchten/charter', '/api/member/vluchten/incheck',
  '/api/member/vluchten/order/maak', '/api/member/vluchten/order/wijzig', '/api/member/vluchten/pass/intrek', '/api/member/vluchten/pass/roteer', '/api/mob/heelreis/bijwerken',
  '/api/mob/heelreis/boek', '/api/mob/heelreis/loslaten', '/api/supplier/reispolis/antwoord', '/api/supplier/reispolis/uitnodigen'];
const BAKKEN = ['mobHeleReizen', 'mobKaartjes', 'mobOpdrachten', 'mobFavorieten', 'reispolis', 'verblijven', 'reisInvoer'];

test('elke route onder de reis staat als lezer of als schrijver in deze proef', () => {
  const inBron = new Set(), loop = map => { for (const x of fs.readdirSync(map, { withFileTypes: true })) { const p = path.join(map, x.name); if (x.isDirectory()) loop(p);
    else if (x.name.endsWith('.js')) for (const m of fs.readFileSync(p, 'utf8').matchAll(/app\.(?:post|get)\('(\/api\/(?:member\/(?:vluchten|reisoverzicht|reispolis)|mob\/heelreis|supplier\/reispolis)[^']*)'/g)) inBron.add(m[1]); } };
  loop(path.join(__dirname, '../server/routes'));
  assert.deepEqual([...inBron].filter(x => !SCHRIJFT.includes(x)).sort(), [...Object.keys(LEEST.lid).filter(x => inBron.has(x)), ...Object.keys(LEEST.zaak), ...LEEST_LATER].sort());
  assert.deepEqual(SCHRIJFT.filter(x => !inBron.has(x)), [], 'en wat hier staat bestaat nog');
});

test('de reis op PostgreSQL: lezen maakt niets aan, een vertraging blijft staan, en na een uitval klopt het geld', { skip, timeout: 300000 }, async t => {
  const w = await reisPg(bron), { pool, post, goed, zaak, bak, start, inlog, valOm } = w;
  const geld = async () => { const b = (await bak('payBoekingen') || []), som = soort => b.filter(x => x.soort === soort).map(x => x.centen); return { betaald: som('ovkaart'), terug: som('ovteruggave') }; };
  const tel = lijst => lijst.reduce((a, b) => a + b, 0);
  const f = {};

  const reis = "(NEW.val::jsonb)->0", kaartjes = stand => `(SELECT count(*) FROM jsonb_array_elements(${reis}->'onderdelen') d WHERE d->>'soort'='kaartje' AND d->>'stand'='${stand}')`;
  const bijReis = als => `CASE WHEN NEW.key='mobHeleReizen' AND NOT NEW.weg THEN ${als} ELSE false END`;

  try {
    await start();
    let lid = (await w.lid()).token; const ops = await zaak('LUCHT'), kantoor = await w.kantoor();
    for (const id of ['partner_contracts', 'public_transport_ticketing']) await goed('/api/office/mob/module/zet', { id, aan: true }, kantoor);
    await goed('/api/office/mob/overeenkomst', { vervoerder: 'TRANSIT', van: '2020-01-01', tot: '2099-12-31', producten: ['enkel'], lijnen: ['L1'], getekendDoor: 'J. Directeur' }, kantoor);
    f.vlucht = (await goed('/api/lucht/vlucht/maak', { nummer: 'RP1', soort: 'vertrek', bestemming: 'Porto', datum: dag(5), tijd: '15:00' }, ops)).vlucht.id;
    await goed('/api/lucht/verkoop/zet', { id: f.vlucht, stoelen: 10, prijs: 12900, aankomst: { label: 'Luchthaven Porto', lat: 41.24, lng: -8.68, minuten: 125 } }, ops);

    await t.test('lezen maakt niets aan, ook niet als er nog helemaal niets is', async () => {
      const er = async () => (await pool.query('SELECT key FROM kv WHERE NOT weg')).rows.map(x => x.key).filter(k => BAKKEN.includes(k)).sort();
      const eerst = await er(); assert.ok(!eerst.includes('mobHeleReizen') && !eerst.includes('verblijven') && !eerst.includes('reispolis'), 'er is nog niets: ' + eerst);
      for (const [pad, body] of Object.entries(LEEST.lid)) await goed(pad, typeof body === 'function' ? body(f) : body, lid);
      for (const pad of Object.keys(LEEST.zaak)) await goed(pad, {}, await zaak('SEGUR'));
      assert.deepEqual(await er(), eerst);
    });

    const plan = await goed('/api/mob/heelreis/plan', LEEST.lid['/api/mob/heelreis/plan'](f), lid), bus = plan.voor.opties.find(o => o.id === 'ov-TRANSIT-L1'), na = plan.na.opties[0];
    assert.ok(bus && bus.onderweg === 0, 'de bus is vooraf te koop');
    const boek = idem => post('/api/mob/heelreis/boek', { vluchtId: f.vlucht, aantal: 2, van: VAN, naar: NAAR, voor: bus.id, na: na.id, totaal: 2 * plan.vlucht.prijs + bus.prijs + na.prijs, kenmerk: plan.vlucht.kenmerk, idem }, lid);
    const mijn = async () => (await goed('/api/mob/heelreis/mijn', {}, lid)).reizen;

    /* Drie plekken waar het geld er al af is en de reis nog niet rond. */
    for (const [naam, als] of [['betaald, en de reis weet het nog niet', bijReis(kaartjes('klaar') + ' = 1')],
      ['de reis weet van de betaling, en het kaartje is er nog niet', bijReis(kaartjes('klaar') + ' = 1 AND ' + kaartjes('bezig') + ' = 1')],
      ['alles betaald, vlak voor "geboekt"', bijReis(reis + "->>'status' = 'geboekt'")]])
      await t.test('de server valt om: ' + naam, async () => {
        const eerst = await geld(); await valOm(als, () => boek('tik: ' + naam)); await start(); lid = await inlog();
        const tussen = await geld(); assert.ok(tel(tussen.betaald) > tel(eerst.betaald), 'er was echt betaald');
        const [r] = await mijn(); assert.ok(r && r.status !== 'geboekt', 'het lid ziet dat er iets openstaat'); assert.equal((await boek('tik: ' + naam)).status, 409, 'dezelfde tik boekt niets bij');
        assert.deepEqual(await goed('/api/mob/heelreis/loslaten', { id: r.id }, lid), { ok: true, id: r.id });
        const slot = await geld(); assert.equal(tel(slot.terug), tel(slot.betaald), 'elke cent is terug'); assert.deepEqual(slot.betaald, tussen.betaald, 'en opruimen kocht niets opnieuw');
        assert.deepEqual([await mijn(), (await bak('mobKaartjes') || []).filter(k => !(k.terugbetaald && k.terugbetaald.volledig)).length, (await bak('mobOpdrachten') || []).filter(o => o.heelReis && o.status !== 'geannuleerd').length], [[], 0, 0], 'geen reis, geen kaartje dat nog geldt, geen rit');
        assert.ok((await bak('luchthaven')).orders.every(o => o.status === 'geannuleerd'), 'de plaatsen op de vlucht zijn weer vrij');
        assert.deepEqual(await goed('/api/mob/heelreis/loslaten', { id: r.id }, lid), { ok: true, id: r.id, herhaald: true }, 'viel het antwoord weg, dan mag het nog eens'); assert.deepEqual(await geld(), slot);
      });

    const heel = async () => { const [r] = (await bak('mobHeleReizen')).filter(x => x.status === 'geboekt'), k = await bak('mobKaartjes') || [], o = await bak('mobOpdrachten') || [];
      assert.ok(r, 'de reis staat geboekt'); for (const d of r.onderdelen) { if (d.soort === 'kaartje') assert.ok(k.some(x => x.id === d.ref), 'het kaartje bestaat');
        if (d.soort === 'taxi') { const rit = o.find(x => x.ref === d.ref); assert.ok(rit && rit.status !== 'geannuleerd', 'de rit bestaat'); assert.equal(rit.vertrekWens, d.vertrekAt, 'en rijdt op de tijd van de reis'); } } return r; };
    await t.test('de server valt om: geboekt, vlak voor het antwoord', async () => {
      const eerst = await geld(); await valOm("NEW.key='notifications' AND EXISTS (SELECT 1 FROM kv WHERE key='mobHeleReizen' AND (val::jsonb)->0->>'status'='geboekt')", () => boek('goed'));
      await start(); lid = await inlog(); const r = await heel(), slot = await geld(); assert.deepEqual([slot.betaald.length - eerst.betaald.length, slot.terug.length], [2, eerst.terug.length]);
      const nog = await boek('goed'); assert.deepEqual([nog.status, nog.body.herhaald, nog.body.id], [200, true, r.id], 'dezelfde tik is dezelfde reis'); assert.deepEqual(await geld(), slot);
    });

    await t.test('de airline vertraagt: na het nalezen van de orders staat de vertraging er nog', async () => {
      const order = (await goed('/api/member/vluchten/orders', {}, lid)).orders.find(o => o.status === 'actief'); await goed('/api/member/vluchten/reisinfo', { id: order.reizigers[0].boekingId }, lid);
      await goed('/api/member/vluchten/order/voorstel', { id: order.id, soort: 'annuleer' }, lid);
      assert.equal((await goed('/api/lucht/vlucht/vertraag', { id: f.vlucht, minuten: 180, reden: 'mist' }, await zaak('LUCHT'))).gemeld, true);
      const v = (await bak('luchthaven')).vluchten.find(x => x.id === f.vlucht); assert.deepEqual([v.vertraging && v.vertraging.minuten, v.tijd], [180, '18:00']);
      /* en het vervoer gaat mee: de nieuwe rit, de oude en de reis liggen samen vast */
      const r = await heel(), g = (await goed('/api/mob/heelreis/bijwerken', { id: r.id }, lid)).gevolgen; assert.ok(g.regels.some(x => x.soort === 'rit'));
      assert.equal((await goed('/api/mob/heelreis/bijwerken', { id: r.id, akkoord: g.bijkomend }, lid)).verzet, 1); const later = await heel();
      const taxi = x => x.onderdelen.find(d => d.soort === 'taxi'); assert.notEqual(taxi(later).ref, taxi(r).ref); assert.equal(Date.parse(taxi(later).vertrekAt) - Date.parse(taxi(r).vertrekAt), 180 * 60000);
      assert.equal((await bak('mobOpdrachten')).find(o => o.ref === taxi(r).ref).status, 'geannuleerd');
      /* Een lege bak die meelift op de opslag van een ander verzoek geeft geen 500, maar hoort er ook niet te zijn. */
      await goed('/api/member/reisoverzicht', {}, lid); for (const naam of ['reisInvoer', 'verblijven', 'reispolis', 'mobFavorieten']) assert.equal(await bak(naam), null, naam + ' heeft niemand ooit geschreven');
    });
  } finally { await w.sluit(); }
});

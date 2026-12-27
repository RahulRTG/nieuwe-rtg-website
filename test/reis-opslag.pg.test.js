/* DE REIS OP EEN ECHTE POSTGRESQL, over HTTP en in een eigen lege database.

   Lokaal leeft elke wijziging meteen. Op PostgreSQL leeft een gewone wijziging
   in haar verzoek tot het antwoord, en een eigen vastlegging niet. Drie soorten
   fouten zijn daarom alleen hier te zien, en alle drie waren ze er:
   1. LEZEN MAAKT NIETS AAN. Een scherm dat bij het kijken een lege bak neerzet,
      geeft een 500 zolang er nog niets is.
   2. WAT DE AIRLINE WIJZIGT, BLIJFT. Nalezen wie dat moet horen mag de
      vertraging zelf niet wegdrukken.
   3. VALT DE SERVER OM TIJDENS EEN HELE REIS, dan staat daarna alles er of is
      al het geld terug. Hij valt hier echt om: een trigger laat een schrijfactie
      wachten op een slot dat wij vasthouden, en dan volgt SIGKILL.
   test/heelreis.test.js doet dat laatste na elke stap, met namaakopslag.
   Draai los: DATABASE_URL=postgres://... node --test test/reis-opslag.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
const { startServer, stopHard, stopNet, wachtOpWaarde } = require('./helper');
const bron = process.env.DATABASE_URL || process.env.PG_URL;
const skip = require('./infra').vereist('pg', !!bron, 'de reis op PostgreSQL vereist een echte database');

const dag = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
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
  const iso = await require('./lib/living-world-pg-database')(bron), map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-reis-pg-'));
  const { Pool } = require('../server/pgwire'), pool = new Pool({ connectionString: iso.url, max: 3 });
  const env = { DATABASE_URL: iso.url, PG_URL: '', REDIS_URL: '', RTG_STORE: 'postgres', RTG_ENC_KEY: '', SMTP_URL: '', RTG_DATA_DIR: map, OFFICE_CODE: 'KANTOOR-REIS-1',
    RTG_VAULT_KEY: crypto.randomBytes(32).toString('hex'), RTG_SECRET_KEY: crypto.randomBytes(32).toString('hex') };
  let srv = null, minuten = 0;
  /* Een reis die bleef hangen is na twee minuten los te laten; de klok van de volgende server staat drie minuten verder. */
  const start = async () => { srv = await startServer({ env: Object.assign({ RTG_KLOK: minuten ? '+' + minuten + 'm' : '' }, env) }); };
  const post = (pad, body, token) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) })
    .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
  const goed = async (pad, body, token) => { const r = await post(pad, body, token); assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 300)); return r.body; };
  const zaak = async code => { const m = (await goed('/api/supplier/roster', { code })).staff.find(x => x.role === 'manager'); return (await goed('/api/supplier/login', { code, staffId: m.id, pin: '1234' })).token; };
  /* De eerste vraag van een lid schrijft iets kleins bij zijn abonnement, en dat zou een vergeten save verbergen. Die gaat dus vooraf. */
  const inlog = async () => { const token = (await goed('/api/auth/login', { login: 'reis@voorbeeld.test', password: 'ProefGeheim123!' })).token; await goed('/api/mijn/abonnement/automatisch/stand', {}, token); return token; };
  const bak = async naam => { const { rows } = await pool.query('SELECT val FROM kv WHERE key=$1 AND NOT weg', [naam]); return rows.length ? JSON.parse(rows[0].val) : null; };
  const geld = async () => { const b = (await bak('payBoekingen') || []), som = soort => b.filter(x => x.soort === soort).map(x => x.centen); return { betaald: som('ovkaart'), terug: som('ovteruggave') }; };
  const tel = lijst => lijst.reduce((a, b) => a + b, 0);
  const f = {};

  /* Laat de server omvallen op het moment dat hij iets wil vastleggen waarvoor `als` geldt. */
  async function valOm(als, tik) {
    const slot = await pool.connect();
    try {
      await slot.query('SELECT pg_advisory_lock(4711, 1)');
      await pool.query(`CREATE FUNCTION reis_wacht() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF (${als}) THEN PERFORM pg_advisory_xact_lock(4711, 1); END IF; RETURN NEW; END $$`);
      await pool.query('CREATE TRIGGER reis_wacht BEFORE INSERT OR UPDATE ON kv FOR EACH ROW EXECUTE FUNCTION reis_wacht()');
      const antwoord = tik().then(r => 'antwoord ' + r.status + ' ' + JSON.stringify(r.body).slice(0, 200), () => 'weg');
      await wachtOpWaarde(async () => (await pool.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND classid=4711 AND objid=1 AND NOT granted")).rows[0].n > 0, { ms: 30000, wat: 'een server die op deze schrijfactie wacht' });
      await stopHard(srv.child); srv = null; minuten += 3;
      assert.equal(await antwoord, 'weg', 'het lid kreeg geen antwoord');
    } finally {
      await slot.query('SELECT pg_advisory_unlock(4711, 1)'); slot.release();
      await pool.query('DROP TRIGGER IF EXISTS reis_wacht ON kv'); await pool.query('DROP FUNCTION IF EXISTS reis_wacht()');
    }
  }
  const reis = "(NEW.val::jsonb)->0", kaartjes = stand => `(SELECT count(*) FROM jsonb_array_elements(${reis}->'onderdelen') d WHERE d->>'soort'='kaartje' AND d->>'stand'='${stand}')`;
  const bijReis = als => `CASE WHEN NEW.key='mobHeleReizen' AND NOT NEW.weg THEN ${als} ELSE false END`;

  try {
    await start();
    const reg = await goed('/api/auth/register', { name: 'Reis Proef', email: 'reis@voorbeeld.test', phone: '0612345678', password: 'ProefGeheim123!', geboortedatum: '1990-05-05', geslacht: 'v', pasApp: 'rtg' });
    // alleen de persona van deze proef: een bestaand betaald lid, in deze wegwerpdatabase
    await stopNet(srv.child); srv = null;
    assert.equal((await pool.query("UPDATE users SET tier='rtg' WHERE codename=$1 AND tier='guest'", [reg.state.user.codename])).rowCount, 1);
    await start();
    let lid = await inlog(); const ops = await zaak('LUCHT'), kantoor = (await goed('/api/office/login', { code: 'KANTOOR-REIS-1' })).token;
    for (const id of ['partner_contracts', 'public_transport_ticketing']) await goed('/api/office/mob/module/zet', { id, aan: true }, kantoor);
    await goed('/api/office/mob/overeenkomst', { vervoerder: 'TRANSIT', van: '2020-01-01', tot: '2099-12-31', producten: ['enkel'], lijnen: ['L1'], getekendDoor: 'J. Directeur' }, kantoor);
    f.vlucht = (await goed('/api/lucht/vlucht/maak', { nummer: 'RP1', soort: 'vertrek', bestemming: 'Porto', datum: dag(5), tijd: '15:00' }, ops)).vlucht.id;
    await goed('/api/lucht/verkoop/zet', { id: f.vlucht, stoelen: 10, prijs: 12900, aankomst: { label: 'Luchthaven Porto', lat: 41.24, lng: -8.68, minuten: 125 } }, ops);
    await goed('/api/onboarding/paspoort', { nummer: 'NX1234567', vervaldatum: '2032-01-01', nationaliteit: 'Nederlandse', geboortedatum: '1990-05-05' }, lid);

    await t.test('lezen maakt niets aan, ook niet als er nog helemaal niets is', async () => {
      const er = async () => (await pool.query('SELECT key FROM kv WHERE NOT weg')).rows.map(x => x.key).filter(k => BAKKEN.includes(k)).sort();
      const eerst = await er(); assert.ok(!eerst.includes('mobHeleReizen') && !eerst.includes('verblijven') && !eerst.includes('reispolis'), 'er is nog niets: ' + eerst);
      for (const [pad, body] of Object.entries(LEEST.lid)) await goed(pad, typeof body === 'function' ? body(f) : body, lid);
      const polis = await require('./helper').wachtOpWaarde(async () => (await bak('suppliers')).find(s => s.type === 'verzekeraar') || 'geen', { wat: 'de zakenlijst' });
      if (polis !== 'geen') for (const pad of Object.keys(LEEST.zaak)) await goed(pad, {}, await zaak(polis.code));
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
  } finally {
    if (srv) await stopHard(srv.child);
    await pool.end().catch(() => {}); await iso.close(); fs.rmSync(map, { recursive: true, force: true });
  }
});

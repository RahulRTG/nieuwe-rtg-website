/* "VERWIJDER MIJN GEGEVENS" TERWIJL EEN ANDER IETS BEWAART, op een echte PostgreSQL.

   Een verzoek werkt op een kopie en legt aan het eind alles in een keer vast. De wissing
   herzegelt het hele handelingsspoor, en ieder ander verzoek zet daar een regel bij. Tot
   27 december 2026 kon zo'n herschrijving alleen landen als er intussen niemand iets
   bewaarde: op een drukke site kreeg het lid elke keer "laad opnieuw en probeer nogmaals",
   en waren zijn foto's, zijn kluis en zijn identiteitsscans toch al van de schijf.

   Bewezen wordt, zonder op toeval te rekenen:
   - een ander eerst, de wissing erna, en andersom: allebei lukken ze, en het spoor klopt;
   - ook als die ander in DEZELFDE LIJST schrijft: een verblijf boekt bij dezelfde verhuurder,
     of op dezelfde gastenlijst komt (server/pg/verzoekmerge-wissing.js);
   - boekt iemand een huis op het moment dat de verhuurder zich laat wissen, dan leest een van de
     twee opnieuw: niemand houdt een bevestigd verblijf in een huis dat er niet meer is;
   - lukt het vastleggen niet, dan is er NIETS weg: zijn account niet, zijn bestanden niet
     en zijn regel in de ledengids niet. Vraagt hij het opnieuw, dan gaat alles weg;
   - valt de server uit op het moment dat de wissing vaststaat en het opruimen begint, dan
     haalt de volgende start alsnog alles weg (kern/vergeten/rest.js);
   - een afgeronde bestelling houdt haar klant tot de termijn om is, en daarna in de opslag en in
     het grootboek niet meer (opzet/vergeetlos.js).

   Het lid en de ander zitten elk op een eigen server. Een buitenstaander houdt het slot op het
   spoor vast tot beide verzoeken wachten; PostgreSQL laat ze daarna op volgorde door. Of ze ook
   zo landden, leest de eerste toets uit het spoor zelf. Die draait in de productiestand: alleen
   daar doet het account mee in dezelfde vastlegging (accounts/duurzaamheid.js).

   Draai: DATABASE_URL=postgres://... node --test test/vergeten-samenloop.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopHard, wachtOpWaarde, maakBetaaldRtgTestaccount } = require('./helper');
process.env.RTG_ENC_KEY = 'k'.repeat(64); // de kluis van dit proces leest wat de productieserver versleuteld bewaart
const { Pool } = require('../server/pgwire'), kluis = require('../server/kluis');
const { commandHeel } = require('../server/pg/spoorketen');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; twee verzoeken tegelijk vragen PostgreSQL');
// 'vandaag' is de dag van het huis, niet die van UTC: na middernacht in Amsterdam is het in UTC nog gisteren
const { datumIn, plusDagen } = require('../server/kern/tijdzone');
const datum = (over) => plusDagen(datumIn(), over);
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

/* Servers op een eigen, verse database, met een tweede verbinding ernaast. */
async function opzet(aantal, extra, werk, alleenEerst) {
  const pg = await require('./lib/living-world-pg-database')(BRON), pool = new Pool({ connectionString: pg.url, max: 3 });
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-vergeten-samen-')), servers = [];
  let nr = 0;
  const gebruikers = async () => (await pool.query('SELECT id FROM users')).rows.map((r) => 'user-' + r.id);
  const gids = async (lid) => Number((await pool.query('SELECT count(*) AS n FROM member_dir WHERE key = $1', [lid.sleutel])).rows[0].n);
  const bak = async (naam) => JSON.parse(kluis.ontsleutel((await pool.query('SELECT val FROM kv WHERE key = $1', [naam])).rows[0].val));
  const spoor = async () => (await bak('apiSpoor')).commandJournaal;
  const start = async (eigen, omgeving, alleenNu) => {
    const srv = await startServer({ env: { DATABASE_URL: pg.url, PG_URL: '', REDIS_URL: '', RTG_DATA_DIR: eigen, RTG_AI_UIT: '1', ...omgeving, ...alleenNu } });
    const api = async (pad, body, token) => {
      const r = await fetch(srv.base + pad, { method: 'POST', body: JSON.stringify(body || {}), headers: {
        'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    // de ankerpost bestaat in de productiestand niet; het alarm daarover zet de opslag af en toe even op 503, en dan is er niets bewaard
    const lukt = async (...a) => { const r = await wachtOpWaarde(async () => { const x = await api(...a); return x.status !== 503 && x; }, { ms: 20000, wat: a[0] });
      assert.equal(r.status, 200, a[0] + ': ' + JSON.stringify(r.body).slice(0, 240)); return r.body; };
    const nieuwLid = async (naam) => {
      const email = naam + '@voorbeeld.test', password = 'Geheim123!';
      const { token } = await lukt('/api/auth/register', { name: naam + ' Proef', email, password, phone: '06' + (12345678 + 1111 * ++nr), geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
      return { email, token, sleutel: (await lukt('/api/member/connections', {}, token)).me,
        login: async (via = api) => (await via('/api/auth/login', { login: email, password, pasApp: 'rtg' })).status };
    };
    // wat er van de leden op de schijf van deze server staat: foto's, kluisbestanden en identiteitsbewijzen
    const schijf = () => ['media', 'bestanden', 'uploads'].map((m) => {
      const lees = (d) => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? lees(path.join(d, e.name)) : [e.name]) : [];
      return lees(path.join(eigen, m)).length;
    });
    const deze = { api, lukt, nieuwLid, schijf, map: eigen, child: srv.child, herstart: (alleenNu) => start(eigen, omgeving, alleenNu) };
    servers.push(deze);
    return deze;
  };
  try {
    for (let n = 0; n < aantal; n++) {
      const eigen = path.join(map, 'server' + n); fs.mkdirSync(eigen);
      await start(eigen, extra(eigen), alleenEerst);
    }
    await werk({ servers, gebruikers, gids, spoor, bak, pool });
  } finally {
    for (const srv of servers) await stopHard(srv.child);
    await pool.end().catch(() => {});
    await pg.close();
    fs.rmSync(map, { recursive: true, force: true });
  }
}
/* De verzoeken in deze volgorde laten wachten, en dan los. */
async function opVolgorde(pool, stappen) {
  const slot = await pool.connect(), samen = [];
  try {
    await slot.query("SELECT pg_advisory_lock(hashtext('apiSpoor')::bigint)");
    for (const stap of stappen) {
      /* Dezelfde 503 van het ankeralarm als bij `lukt`: dat verzoek komt nooit bij het slot, en er is niets
         bewaard. Zolang deze stap nog niet wacht, gaat hij dus opnieuw; daarna telt elk antwoord. */
      const beurt = { wacht: false };
      const probeer = async () => { for (;;) { const r = await stap(); if (r.status !== 503 || beurt.wacht) return r; await new Promise((k) => setTimeout(k, 100)); } };
      samen.push(probeer());
      await wachtOpWaarde(async () => Number((await pool.query("SELECT count(*) AS n FROM pg_locks l JOIN pg_database d ON d.oid = l.database"
        + " WHERE l.locktype = 'advisory' AND NOT l.granted AND d.datname = current_database()")).rows[0].n) >= samen.length,
      { ms: 20000, wat: samen.length + ' verzoek(en) voor het slot' });
      beurt.wacht = true;
    }
    await slot.query("SELECT pg_advisory_unlock(hashtext('apiSpoor')::bigint)");
    return await Promise.all(samen);
  } finally { slot.release(); }
}
const productie = (map) => {
  const ankers = ['a', 'b'].map((n) => path.join(map, 'anker-' + n));
  for (const a of ankers) fs.mkdirSync(a);
  const env = { NODE_ENV: 'production', RTG_DEMO: '0', STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
    TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026', APP_URL: 'https://rtg.voorbeeld.test/',
    SMTP_URL: 'smtp://rtg:test@mail.voorbeeld.test:587', RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://alarm.voorbeeld.test/rtg',
    RTG_ENC_KEY: process.env.RTG_ENC_KEY, RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64), RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl',
    OFFICE_CODE: 'GEHEIME-CODE-123', OFFICE_TOTP_SECRET: 'JBSWY3DPEHPK3PXP', RTG_MEDIA_BACKEND: 's3', RTG_MEDIA_S3_ENDPOINT: 'https://media.voorbeeld.test',
    RTG_MEDIA_S3_BUCKET: 'rtg-test', RTG_MEDIA_S3_KEY: 'test-key', RTG_MEDIA_S3_SECRET: 'test-secret', ...require('./lib/auditanker-sleutels').publiekeEnv(map),
    RTG_AUDIT_ANKER_DIRS: ankers.join(','), RTG_ISOLATIE_AFDWINGEN: '1', RTG_BETALEN_UIT: '1', RTG_HERSTEL_SMS_UIT_BEWUST: '1' };
  const keuring = require('../server/config').valideer({ ...process.env, DATABASE_URL: BRON, RTG_DATA_DIR: map, RTG_AI_UIT: '1', ...env });
  assert.deepEqual(keuring.fouten, [], 'productieconfiguratie');
  return env;
};

test('een lid verwijdert zijn gegevens terwijl een ander iets bewaart: allebei lukt, wie ook eerst is', { timeout: 240000 }, () => opzet(2, productie, async (o) => {
  const [hier, daar] = o.servers;
  const maak = (srv, lid, naam) => srv.api('/api/bedrijf/werkruimte/maak', { naam, idem: 'samen-' + naam }, lid.token);
  const ander = await daar.nieuwLid('ander');
  const vanAnder = (await daar.lukt('/api/bedrijf/werkruimte/maak', { naam: 'Van de ander', idem: 'samen-ander' }, ander.token)).werkruimte;
  for (const eerst of ['ander', 'wissing']) {
    const lid = await hier.nieuwLid('weg' + eerst);
    const eigen = await maak(hier, lid, 'Eigen ' + eerst);
    assert.equal(eigen.status, 200);
    // en hij vroeg toegang bij de ander: in productie hangt zijn account al aan de wachtlijst
    const { lidId } = await hier.lukt('/api/bedrijf/lid/aanmeld', { werkruimte: vanAnder }, lid.token);
    assert.equal((await o.bak('werkruimtes'))[vanAnder].leden[lidId].rtgKey, lid.sleutel);
    assert.ok((await o.spoor()).some((r) => r.actor === lid.sleutel), 'er staat iets van hem in het spoor');
    const stappen = [() => maak(daar, ander, 'Tussendoor ' + eerst), () => hier.api('/api/privacy/delete', {}, lid.token)];
    if (eerst === 'wissing') stappen.reverse();
    const uit = await opVolgorde(o.pool, stappen);
    assert.deepEqual(uit.map((r) => r.status), [200, 200], eerst + ' eerst: ' + JSON.stringify(uit.map((r) => r.body)).slice(0, 300));

    assert.equal((await o.gebruikers()).includes(lid.sleutel), false, 'zijn account is weg');
    // de ankerpost bestaat hier niet; de melding daarvan zet de opslag even op 503
    await wachtOpWaarde(async () => (await lid.login()) === 401, { ms: 20000, wat: 'dat inloggen wordt geweigerd' });
    const spoor = await o.spoor();
    assert.equal(commandHeel(spoor), true, 'de keten van het spoor klopt nog');
    const geland = spoor.map((r) => r.actie.split('/').pop()).filter((x) => x === 'delete' || x === 'maak').slice(-2);
    assert.deepEqual(geland, eerst === 'ander' ? ['maak', 'delete'] : ['delete', 'maak'], 'in deze volgorde landden ze ook');
    assert.equal(spoor.some((r) => r.actor === lid.sleutel), false, 'en zijn sleutel staat er niet meer in');
    assert.ok(spoor.filter((r) => r.actor === ander.sleutel).length >= (eerst === 'ander' ? 1 : 2), 'wat de ander deed staat er wel');
    const { [vanAnder]: bijAnder, [eigen.body.werkruimte]: zijn } = await o.bak('werkruimtes');
    assert.equal(bijAnder.leden[lidId], undefined, 'van zijn vraag om toegang is niets over');
    assert.ok(Object.values(bijAnder.leden).some((l) => l.rtgKey === ander.sleutel && l.status === 'actief'), 'de ander werkt er gewoon door');
    assert.deepEqual(Object.values(zijn.leden).map((l) => [l.status, l.rtgKey, l.rtgCodenaam]), [['uit dienst', null, null]], 'zijn eigen werkruimte kent zijn account niet meer');
  }
}));

const proefstand = () => ({ NODE_ENV: 'test', RTG_DEMO: '1', RTG_STORE: 'postgres', SMTP_URL: '', RTG_ENC_KEY: '' });

test('schrijft een ander in dezelfde lijst, dan landt de wissing er gewoon naast', { timeout: 240000 }, () => opzet(2,
  proefstand, async ({ servers: [hier, daar], pool, bak, spoor }) => {
    const lid = async (srv, naam) => { const l = await srv.nieuwLid(naam); maakBetaaldRtgTestaccount(srv.map, l.email); const { state } = await srv.lukt('/api/state', {}, l.token); assert.ok(state.user.codename); return { ...l, codenaam: state.user.codename }; };
    const [bram, karel] = [await lid(daar, 'bram'), await lid(daar, 'karel')];
    const huis = (await daar.lukt('/api/thuis/huis', { huis: { titel: 'Finca aan zee', plaats: 'Ibiza', land: 'Spanje', type: 'villa', prijs: 100, maxGasten: 4, minNachten: 1, instant: true } }, bram.token)).huis.id;
    const { staff } = await daar.lukt('/api/supplier/roster', { code: 'KIKUNOI' });
    const zaak = (await daar.lukt('/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find((x) => x.role === 'manager').id, pin: '1234' })).token;
    const event = (await daar.lukt('/api/supplier/event', { action: 'add', event: { name: 'Proeverij', date: datum(14), time: '20:00', capacity: 40 } }, zaak)).events[0].id;
    await daar.lukt('/api/supplier/event', { action: 'publish', id: event }, zaak);
    const boek = (srv, wie, over) => srv.api('/api/thuis/boek', { id: huis, van: datum(over), tot: datum(over + 2), gasten: 2 }, wie.token);
    const kom = (srv, wie) => srv.api('/api/event/rsvp', { supplierCode: 'KIKUNOI', eventId: event, qty: 1 }, wie.token);
    const gasten = async () => (await bak('suppliers')).find((s) => s.code === 'KIKUNOI').events.find((e) => e.id === event).guests;

    // wat de andere server van deze twee lijsten weet: zonder Wilma's rij botst Karel zelf al
    const gezien = { 'het verblijf': async (r) => (await daar.lukt('/api/thuis/bord', {}, bram.token)).komend.some((b) => b.ref === r.boeking.ref),
      'de gastenlijst': async (r, wie) => (await daar.lukt('/api/supplier/state', {}, zaak)).state.events.find((e) => e.id === event).guests.some((g) => g.codename === wie.codenaam) };
    for (const [waar, doe] of [['het verblijf', boek], ['de gastenlijst', kom]]) {
      const wilma = await lid(hier, 'wilma' + waar.length);
      const eerste = await wachtOpWaarde(async () => { const r = await doe(hier, wilma, 30); return r.status === 200 && r.body; }, { ms: 15000, wat: 'dat deze server het huis en het event kent' });
      await wachtOpWaarde(() => gezien[waar](eerste, wilma), { ms: 15000, wat: 'dat de andere server Wilma ziet staan' });
      const uit = await opVolgorde(pool, [() => doe(daar, karel, 40), () => hier.api('/api/privacy/delete', {}, wilma.token)]);
      assert.deepEqual(uit.map((r) => r.status), [200, 200], waar + ': ' + JSON.stringify(uit.map((r) => r.body)).slice(0, 300));
      const nu = JSON.stringify([await bak('thuisBoekingen'), await gasten()]);
      assert.equal(nu.includes(wilma.codenaam) || nu.includes(wilma.sleutel + '"'), false, waar + ': van Wilma staat er niets meer');
      if (waar === 'het verblijf') {
        const rijen = await bak('thuisBoekingen');
        assert.equal(rijen.find((b) => b.ref === eerste.boeking.ref).status, 'geannuleerd', 'haar verblijf gaat niet door');
        assert.deepEqual(rijen.filter((b) => b.gast === karel.codenaam).map((b) => [b.ref, b.status]), [[uit[0].body.boeking.ref, 'wacht-op-betaling']], 'en dat van Karel wel, dat nog betaald moet worden');
      } else assert.deepEqual((await gasten()).map((g) => g.key), [karel.sleutel], 'alleen Karel staat op de lijst');
    }

    /* Een huis waar nog nooit iemand sliep, en de VERHUURDER laat zich wissen. Dan raakt zijn wissing
       geen boeking aan; dat ze elkaar zien komt doordat een boeking ook op het huis komt te staan. */
    for (const eerst of ['de boeking', 'de wissing']) {
      const rosa = await lid(hier, eerst === 'de boeking' ? 'rosa' : 'roza');
      const leeg = (await hier.lukt('/api/thuis/huis', { huis: { titel: 'Huis van Rosa', plaats: 'Utrecht', land: 'Nederland', type: 'huis', prijs: 90, maxGasten: 4, minNachten: 1, instant: true } }, rosa.token)).huis.id;
      await wachtOpWaarde(async () => (await daar.api('/api/thuis/detail', { id: leeg }, karel.token)).status === 200, { ms: 15000, wat: 'dat de andere server het huis kent' });
      const boekt = () => daar.api('/api/thuis/boek', { id: leeg, van: datum(50), tot: datum(52), gasten: 1 }, karel.token), wist = () => hier.api('/api/privacy/delete', {}, rosa.token);
      const [voor, na] = eerst === 'de boeking' ? [boekt, wist] : [wist, boekt];
      // de tweede botst, en begint dan vanzelf opnieuw op de stand van de eerste (server/db/herkans.js)
      const uit = await opVolgorde(pool, [voor, na]);
      assert.deepEqual(uit.map((r) => r.status), [200, eerst === 'de boeking' ? 200 : 404], eerst + ' eerst: ' + JSON.stringify(uit.map((r) => r.body)).slice(0, 300));
      const nogVanHaar = [rosa.codenaam in (await bak('pasOvergangen')), rosa.codenaam in (await bak('laatstActief')), (await spoor()).some((r) => r.actor === rosa.sleutel)];
      assert.deepEqual(nogVanHaar, [false, false, false], eerst + ' eerst: haar passen, haar bezoekdag, het spoor');
      assert.equal((await bak('thuisHuizen'))[leeg], undefined, 'het huis is weg');
      assert.deepEqual((await bak('thuisBoekingen')).filter((b) => b.huisId === leeg).map((b) => [b.status, b.terugPct, b.host]),
        eerst === 'de boeking' ? [['geannuleerd', 100, '(verwijderd)']] : [], eerst + ' eerst: niemand houdt een verblijf in een huis dat er niet is');
    }
  }));

test('lukt het vastleggen niet, dan is er niets weg; vraagt hij het opnieuw, dan gaat alles weg', { timeout: 240000 }, () => opzet(1,
  proefstand, async ({ servers: [srv], pool, gebruikers, gids, bak, spoor }) => {
    const lid = await srv.nieuwLid('wilma');
    maakBetaaldRtgTestaccount(srv.map, lid.email);
    const { codename } = (await srv.lukt('/api/state', {}, lid.token)).state.user; // zet hem in de ledengids
    await srv.lukt('/api/salon/plaats', { tekst: 'Met beeld', media: [{ beeld: PNG, alt: 'stipje' }] }, lid.token);
    await srv.lukt('/api/bestanden/upload', { naam: 'brief.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from('van Wilma').toString('base64') }, lid.token);
    await srv.lukt('/api/verify/upload', { image: PNG }, lid.token);
    // ook zijn passen, zijn bezoekdag en het spoor zeggen of hij er nog is
    const stand = async () => ({ schijf: srv.schijf(), gids: await gids(lid), account: (await gebruikers()).includes(lid.sleutel),
      passen: codename in (await bak('pasOvergangen')), bezocht: codename in ((await bak('laatstActief')) || {}), spoor: (await spoor()).some((r) => r.actor === lid.sleutel) });
    const voor = await wachtOpWaarde(async () => { const s = await stand(); return s.gids === 1 && s.account && s.passen && s.bezocht && s.spoor && s; }, { ms: 10000, wat: 'zijn account, zijn regel in de gids en wat er nog meer van hem staat' });
    assert.ok(voor.schijf.every((n) => n > 0), JSON.stringify(voor));

    await pool.query("CREATE FUNCTION proef_weiger() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'proef: vastleggen lukt niet'; END $$ LANGUAGE plpgsql");
    await pool.query("CREATE TRIGGER proef_weiger BEFORE INSERT OR UPDATE ON kv FOR EACH ROW WHEN (NEW.key = 'apiSpoor') EXECUTE FUNCTION proef_weiger()");
    const mis = await srv.api('/api/privacy/delete', {}, lid.token);
    assert.ok(mis.status >= 500, 'het antwoord zegt dat het niet lukte: ' + mis.status);
    await pool.query('DROP TRIGGER proef_weiger ON kv');
    assert.deepEqual(await stand(), voor, 'er is niets weg');
    await wachtOpWaarde(async () => (await lid.login()) === 200, { ms: 20000, wat: 'dat hij weer kan inloggen' });

    await srv.lukt('/api/privacy/delete', {}, lid.token);
    const leeg = { schijf: [0, 0, 0], gids: 0, account: false, passen: false, bezocht: false, spoor: false };
    await wachtOpWaarde(async () => JSON.stringify(await stand()) === JSON.stringify(leeg), { ms: 10000, wat: 'dat zijn bestanden weg zijn' }).catch(() => {});
    assert.deepEqual(await stand(), leeg, 'en nu is alles weg');
    assert.equal(await lid.login(), 401);
  }));

/* De termijn staat nog open (server/bewaarveger.js, loskoppelDagen); deze proef zet hem in het
   serverproces op een paar seconden. */
test('na de termijn zit een bestelling in de opslag en in het grootboek niet meer aan het lid vast', { timeout: 240000 }, () => opzet(1,
  proefstand, async ({ servers: [srv], bak, pool }) => {
    const lid = await srv.nieuwLid('wilma'), blijver = await srv.nieuwLid('karel'), refs = [];
    const baas = (await srv.lukt('/api/supplier/roster', { code: 'KIKUNOI' })).staff.find((x) => x.role === 'manager');
    const { token } = await srv.lukt('/api/supplier/login', { code: 'KIKUNOI', staffId: baas.id, pin: '1234' });
    for (const wie of [lid, blijver]) {
      maakBetaaldRtgTestaccount(srv.map, wie.email);
      const { order } = await srv.lukt('/api/order', { supplierCode: 'KIKUNOI', items: [{ id: 'm1', qty: 1 }], allergieAkkoord: true }, wie.token);
      await srv.lukt('/api/supplier/order/status', { ref: order.ref, status: 'geweigerd' }, token);
      refs.push(order.ref); wie.naam = order.customerCodename || (await bak('orders')).find((o) => o.ref === order.ref).customerCodename;
    }
    const klanten = async () => Object.fromEntries((await pool.query("SELECT ref, klant FROM tx_ledger WHERE soort = 'order' ORDER BY ref")).rows
      .filter((r) => refs.includes(r.ref)).sort((a, b) => refs.indexOf(a.ref) - refs.indexOf(b.ref)).map((r) => [r.ref, r.klant]));
    await wachtOpWaarde(async () => Object.keys(await klanten()).length === 2, { ms: 20000, wat: 'de bestellingen in het grootboek' });
    await srv.lukt('/api/privacy/delete', {}, lid.token);
    await wachtOpWaarde(async () => JSON.stringify((await bak('vergeetRest')).map((r) => r.stukken)) === JSON.stringify([[{ soort: 'loskoppelen', wat: lid.sleutel }]]),
      { ms: 20000, wat: 'dat alleen het loskoppelen nog wacht' });
    assert.deepEqual(await klanten(), { [refs[0]]: lid.sleutel, [refs[1]]: blijver.sleutel }, 'voor de termijn kan de zaak nog bij het lid');

    await stopHard(srv.child);
    const kort = path.join(srv.map, 'termijn.cjs');
    fs.writeFileSync(kort, 'require(' + JSON.stringify(path.join(__dirname, '..', 'server', 'bewaarveger')) + ').STANDAARD.loskoppelDagen = 1 / 86400;');
    await srv.herstart({ NODE_OPTIONS: '-r ' + kort });
    await wachtOpWaarde(async () => (await bak('vergeetRest')).length === 0, { ms: 30000, wat: 'dat het loskoppelen af is' });
    assert.deepEqual(await klanten(), { [refs[0]]: '(verwijderd)', [refs[1]]: blijver.sleutel });
    const [zijn, haar] = refs, orders = await bak('orders');
    const los = orders.find((o) => o.ref === zijn), blijft = orders.find((o) => o.ref === haar);
    assert.deepEqual([los.customerKey, los.customerCodename, los.supplierCode, los.items.length], ['(verwijderd)', '(verwijderd)', 'KIKUNOI', 1]);
    assert.equal(JSON.stringify(orders).includes(lid.naam), false);
    assert.equal(blijft.customerKey, blijver.sleutel);
  }));

/* In de productiestand gaat het account in de vastlegging zelf mee en staan de foto's elders (S3,
   hier niet bereikbaar); in de proefstand staan ze op de schijf en gaat het account erna. */
for (const [stand, omgeving] of [['proefstand', proefstand], ['productiestand', productie]]) {
  test('valt de server uit zodra de wissing vaststaat, dan haalt de volgende start alsnog alles weg: ' + stand, { timeout: 240000 }, () => opzet(1,
    omgeving, async ({ servers: [srv], bak, gebruikers, gids }) => {
      const lid = await srv.nieuwLid('wilma'), blijver = await srv.nieuwLid('karel');
      for (const wie of [lid, blijver]) {
        if (stand === 'proefstand') {
          maakBetaaldRtgTestaccount(srv.map, wie.email);
          await srv.lukt('/api/salon/plaats', { tekst: 'Met beeld', media: [{ beeld: PNG, alt: 'stipje' }] }, wie.token);
        }
        await srv.lukt('/api/state', {}, wie.token);
        await srv.lukt('/api/bestanden/upload', { naam: 'brief.txt', dataUrl: 'data:text/plain;base64,' + Buffer.from('van ' + wie.email).toString('base64') }, wie.token);
        await srv.lukt('/api/verify/upload', { image: PNG }, wie.token);
        await wachtOpWaarde(async () => (await gids(wie)) === 1, { ms: 10000, wat: 'de regel in de gids' });
      }
      const voor = srv.schijf();
      await srv.api('/api/privacy/delete', {}, lid.token).catch(() => null);
      await wachtOpWaarde(() => srv.child.signalCode === 'SIGKILL', { ms: 10000, wat: 'dat de server wegvalt' });
      const opdrachten = () => bak('vergeetRest');
      assert.equal((await opdrachten()).length, 1, 'de wissing staat vast, met wat er nog weg moet');
      assert.deepEqual([srv.schijf(), await gids(lid)], [voor, 1], 'en er was nog niets opgeruimd');

      const weer = await srv.herstart();
      await wachtOpWaarde(async () => (await opdrachten()).length === 0, { ms: 20000, wat: 'dat het opruimen af is' });
      assert.deepEqual(weer.schijf(), voor.map((n) => n / 2), 'van ieder bestand is alleen dat van de ander over');
      assert.deepEqual([await gids(lid), await gids(blijver)], [0, 1]);
      await wachtOpWaarde(async () => { const ids = await gebruikers(); return !ids.includes(lid.sleutel) && ids.includes(blijver.sleutel); }, { ms: 10000, wat: 'dat alleen zijn account weg is' });
      await wachtOpWaarde(async () => (await lid.login(weer.api)) === 401, { ms: 20000, wat: 'dat inloggen wordt geweigerd' });
    }, { NODE_OPTIONS: '-r ' + path.join(__dirname, 'fixtures/vergeet-uitval.cjs') }));
}

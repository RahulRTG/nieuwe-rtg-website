/* EEN VERSE DATABASE: ELK ADRES EEN KEER, EN GEEN ENKEL ADRES VALT OM.

   WAAROM DEZE TOETS ER IS. Op 28 december 2026 bleek een lege productie op
   PostgreSQL onbruikbaar: de eerste bezoeker van buiten kreeg op elke pagina een
   500, en van de adressen die een lid, een zaak of het kantoor aanroept vielen er
   honderden om. Alle toetsen waren groen. Zij draaien op een gezaaide database of
   op een opslag die een vergeten save() laat zitten, en op een gezaaide database
   bestaat vrijwel elke bak al. De oorzaak was overal dezelfde: een lezer die bij
   zijn eerste blik iets klaarlegt. De responsepoort van PostgreSQL weigert zo'n
   antwoord (server/db/postgres-verzoeken.js), en daar heeft zij gelijk in.

   Wat hij doet. Een lege database en een server zoals hij in productie staat.
   Eerst de bezoeker van buiten. Dan de eerste dag langs de echte deuren
   (test/lib/eerste-dag.js), en na elke stap alle adressen die daardoor opengaan:
   het eerste lid, het kantoor en het technische bord, de eerste zaak. De adressen
   komen uit DEKKING.json, dus een nieuw adres loopt vanzelf mee. Tijdens zo'n
   ronde bewaart de requestcommit niets (test/lib/verzoekcommit-stil.js): elk adres
   ziet dezelfde lege database, in welke volgorde dan ook. Daarna nog een keer in
   de demostand met een betaalde pas, voor de producten die in productie dicht zijn.

   Wat hij NIET bewijst: dat het antwoord klopt. Elk adres krijgt een lege opdracht
   en zegt dus vaak nee; dat is goed. Fout is een 500, een opslag die weigert, of
   geen antwoord. Een 503 van een product dat bewust dicht is telt niet als fout.

   De regel per onderdeel: test/leeszonderscheppen-verse-database.test.js. De regel
   van de poort: test/legebak.test.js. Deze toets hoort bij de verplichte
   PostgreSQL-lijst (scripts/lib/pg-toetslijst.js).
   Draai: DATABASE_URL=postgres://... node --test test/verse-database.pg.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stopNet, maakBetaaldRtgTestaccount, kantoorAlsPersoon } = require('./helper');
const { OWNER_EMAIL } = require('../server/eigenaar');
const eersteDag = require('./lib/eerste-dag');

const BRON = process.env.DATABASE_URL || process.env.PG_URL;
require('./infra').verplicht('pg', !!BRON, 'DATABASE_URL ontbreekt; een verse database vraagt PostgreSQL');

/* Elk adres zonder iets in te vullen, met wie er aanklopt. */
const VAN = { lid: [], zaak: [], kantoor: [], techniek: [] };
for (const regel of require('../DEKKING.json').aangeraakt) {
  const [methode, pad] = regel.split(' ');
  if (!pad.startsWith('/api/') || pad.includes(':')) continue;
  const wie = /^\/api\/(supplier|staff)\//.test(pad) ? 'zaak' : /^\/api\/techniek\//.test(pad) ? 'techniek'
    : /^\/api\/(office|boardroom|kantoor|command|cluster|rtfkantoor)(\/|$)/.test(pad) ? 'kantoor' : 'lid';
  VAN[wie].push([methode, pad]);
}

/* Deze twee sluiten de sessie waarmee de rest nog moet kijken. Zij lopen niet mee in de
   ronde maar komen erna aan de beurt, elk met een eigen lid en zonder dempen. */
const SLUIT = ['/api/logout', '/api/privacy/delete'];

/* De opslag die niet kon bevestigen. Zo'n antwoord draagt geen code (db/opslagfout.js, db/opstartpoort). */
const OPSLAG = /opslagbevestiging|duurzaam bevestigen|laadt zijn gegevens|schrijfgezond/i;

async function verseServer(t, env) {
  const db = await require('./lib/living-world-pg-database')(BRON);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-verse-db-')), vlag = path.join(tmp, 'stil');
  const srv = await startServer({ env: { ...env(tmp), DATABASE_URL: db.url, PG_URL: '', RTG_PROEF_STIL: vlag,
    NODE_OPTIONS: ((process.env.NODE_OPTIONS || '') + ' -r ' + path.join(__dirname, 'lib', 'verzoekcommit-stil.js')).trim() } });
  t.after(async () => { await stopNet(srv.child); await db.close(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); });
  let teller = 0;
  const vraag = async (methode, pad, body, token) => {
    // elke tweehonderd vragen een ander adres van buiten: de deurrem van 300 per minuut is hier niet het onderwerp
    const kop = { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https', 'X-Forwarded-For': '203.0.113.' + (1 + Math.floor(teller++ / 200) % 250) };
    if (token) kop.Authorization = 'Bearer ' + token;
    const r = await fetch(srv.base + pad, { method: methode, headers: kop, redirect: 'manual', signal: AbortSignal.timeout(20000),
      ...(methode === 'GET' ? {} : { body: JSON.stringify(body || {}) }) });
    if (/event-stream/.test(r.headers.get('content-type') || '')) { await r.body.cancel(); return { status: r.status, body: {}, tekst: '' }; }
    const tekst = await r.text(); let b = {};
    try { b = JSON.parse(tekst); } catch (e) {}
    return { status: r.status, body: b, tekst: tekst.slice(0, 300) };
  };
  /* Een klok van het huis die buiten een verzoek om bewaart, zet de opslag een
     tiende seconde dicht voor iedereen; het antwoord zegt dan met Retry-After dat je
     het nog eens moet proberen. Dat doet een scherm, en dat doen wij dus ook. Een
     adres dat de opslag ZELF dichtgooit doet dat elke keer, en blijft dus staan. */
  let gewacht = 0;
  const metGeduld = async (...wat) => {
    for (let keer = 0; ; keer++) {
      const r = await vraag(...wat);
      if (r.status !== 503 || !OPSLAG.test(r.tekst) || keer > 7) return r;
      gewacht++; await new Promise(ja => setTimeout(ja, 250));
    }
  };
  const post = (pad, body, token) => metGeduld('POST', pad, body, token);

  /* Alle adressen van een deur, zes tegelijk. Geeft hoeveel er slaagden. */
  async function veeg(wie, token, leeft) {
    fs.writeFileSync(vlag, '');
    const rij = VAN[wie].filter(([, pad]) => !SLUIT.includes(pad)), fout = [], tel = { gelukt: 0, dicht: 0 };
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let adres; (adres = rij.shift());) {
        const naam = adres.join(' ');
        try {
          const r = await metGeduld(adres[0], adres[1], {}, token);
          if (r.status < 400) tel.gelukt++;
          if (r.status === 500 || (r.status > 500 && OPSLAG.test(r.tekst))) fout.push(naam + ' -> ' + r.status + ' ' + (r.body.error || r.tekst));
          else if (r.status > 500) tel.dicht++;
        } catch (e) { fout.push(naam + ' -> geen antwoord (' + e.message + ')'); }
      }
    }));
    fs.rmSync(vlag);
    assert.deepEqual(fout.sort(), [], wie + ': ' + fout.length + ' van ' + VAN[wie].length + ' adressen vallen om op een verse database');
    // een ronde waarin de sessie halverwege dichtging heeft niets gemeten
    const nog = await post(leeft, {}, token);
    assert.equal(nog.status, 200, wie + ': de sessie leeft na de ronde nog: ' + nog.tekst);
    t.diagnostic(wie + ': ' + VAN[wie].length + ' adressen, ' + tel.gelukt + ' gelukt, ' + tel.dicht + ' bewust dicht, ' + gewacht + ' keer opnieuw geprobeerd');
    return tel.gelukt;
  }
  return { ...srv, tmp, vlag, vraag: metGeduld, post, veeg };
}

test('productie: van de eerste bezoeker tot de eerste zaak valt geen enkel adres om', { timeout: 420000 }, async t => {
  assert.ok(VAN.lid.length > 3000 && VAN.zaak.length > 900 && VAN.kantoor.length > 600 && VAN.techniek.length > 50, 'de adressenlijst is er');
  const s = await verseServer(t, eersteDag.productie);
  for (const pad of ['/', '/apps/app.html', '/api/ready']) assert.equal((await s.vraag('GET', pad)).status, 200, 'de allereerste bezoeker van buiten opent ' + pad);

  const dag = eersteDag(s.post), lid = await dag.lid('Eerste Lid', 'eerste-lid@voorbeeld.test');
  assert.ok(await s.veeg('lid', lid, '/api/auth/me') > 400);

  /* TEGENPROEF: tijdens een ronde blijft er niets staan, en erna wel weer. */
  const inlog = async email => (await s.post('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).status;
  fs.writeFileSync(s.vlag, '');
  await dag.lid('Vluchtig Lid', 'vluchtig@voorbeeld.test');
  fs.rmSync(s.vlag);
  assert.equal(await inlog('vluchtig@voorbeeld.test'), 401);

  for (const [i, pad] of SLUIT.entries()) {
    const email = 'vertrekt-' + i + '@voorbeeld.test', weg = await dag.lid('Vertrekt ' + i, email);
    assert.equal(await inlog(email), 200, 'buiten een ronde blijft een lid wel staan');
    await dag.stap(pad, {}, weg);
    assert.equal((await s.post('/api/auth/me', {}, weg)).status, 401, pad + ' sluit de sessie');
    assert.equal(await inlog(email), pad === '/api/logout' ? 200 : 401, pad + ': en wat er daarna van het account over is');
  }

  const { kantoor, techniek } = await dag.eigenaar();
  assert.ok(await s.veeg('kantoor', kantoor, '/api/office/state') > 250);
  assert.ok(await s.veeg('techniek', techniek, '/api/techniek/vingerafdruk') > 20);
  const { zaak } = await dag.eersteZaak(kantoor);
  assert.ok(await s.veeg('zaak', zaak, '/api/supplier/state') > 220);
});

test('demo met een betaalde pas: ook wat in productie nog dicht is valt niet om', { timeout: 420000 }, async t => {
  const s = await verseServer(t, tmp => ({ RTG_DATA_DIR: tmp, RTG_DEMO: '1', SMTP_URL: '', RTG_AI_UIT: '1' }));
  const dag = eersteDag(s.post), email = 'betaald-lid@voorbeeld.test';
  await dag.lid('Betaald Lid', email);
  maakBetaaldRtgTestaccount(s.tmp, email);
  const lid = (await dag.stap('/api/auth/login', { login: email, password: eersteDag.WACHTWOORD, pasApp: 'rtg' })).token;
  assert.equal((await dag.stap('/api/auth/me', {}, lid)).user.tier, 'rtg', 'met een betaalde pas');
  assert.ok(await s.veeg('lid', lid, '/api/auth/me') > 480);

  const { staff } = await dag.stap('/api/supplier/roster', { code: 'KIKUNOI' });
  const { token: zaak } = await dag.stap('/api/supplier/login', { code: 'KIKUNOI', staffId: staff.find(x => x.role === 'manager').id, pin: '1234' });
  assert.ok(await s.veeg('zaak', zaak, '/api/supplier/state') > 220);
  const kantoor = await kantoorAlsPersoon(s.base, null, OWNER_EMAIL);
  assert.ok(await s.veeg('kantoor', kantoor, '/api/office/state') > 250);
});

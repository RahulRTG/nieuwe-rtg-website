/* GELD DAT EEN GEWIST ACCOUNT OVERLEEFT (server/kern/pay/geldcode.js, oplaadwaarheid.js).
   Over de routes: eerst de code, dan wissen, dan ophalen met een nieuw account. En van binnenuit:
   een oplading die pas na het wissen wordt bevestigd, en een ophaalbeurt die halverwege stopt. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { startServer, stop } = require('./helper');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

test('wissen met saldo: eerst de code, daarna haalt een nieuw account het geld precies een keer op', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldcode-'));
  const srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: map, RTG_STORE: 'json' } });
  const api = (pad, body, token) => fetch(srv.base + pad, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {})
  }).then(async r => ({ status: r.status, cache: r.headers.get('cache-control'), body: await r.json().catch(() => ({})) }));
  let n = 0;
  const lid = async centen => {
    const token = (await api('/api/auth/register', { name: 'Geldcode ' + ++n, email: 'gc' + Date.now() + n + '@toets.example', password: 'geheim123', geboortedatum: '1985-05-05', tier: 'rtg' })).body.token;
    assert.equal((await api('/api/verify/upload', { image: PNG }, token)).status, 200);
    if (centen) assert.equal((await api('/api/pay/oplaad', { centen, idem: 'op' + n }, token)).status, 200);
    return { token, codenaam: (await api('/api/pay/overzicht', {}, token)).body.codenaam };
  };
  const saldo = async token => (await api('/api/pay/overzicht', {}, token)).body.saldo;
  try {
    const weg = await lid(4250), nieuw = await lid(), ander = await lid();
    const eerst = await api('/api/privacy/delete', {}, weg.token);
    assert.equal(eerst.status, 409); assert.equal(eerst.body.code, 'GELD_VAST');
    assert.match(eerst.body.error, /42,50 op uw RTG-saldo/);
    assert.match(eerst.cache || '', /no-store/, 'de code komt in geen enkele tussenopslag');
    const code = eerst.body.geldcode; assert.match(code, /^RG(-[0-9A-F]{4}){8}$/);
    assert.ok(eerst.body.error.includes('geldig tot ') && eerst.body.error.includes(String(new Date().getUTCFullYear() + 7)), 'de einddatum staat er vooraf bij');
    assert.equal(await saldo(weg.token), 4250, 'er is nog niets gewist');
    assert.equal((await api('/api/pay/geldcode', { code }, nieuw.token)).status, 404, 'zolang hij niet wist, geldt de code niet');

    const klaar = await api('/api/privacy/delete', { geldGezien: true, geldcode: code }, weg.token);
    assert.equal(klaar.status, 200); assert.equal(klaar.body.geldcode, code);
    const db = fs.readFileSync(path.join(map, 'db.json'), 'utf8');
    assert.ok(!db.includes(code) && !db.includes(code.replace(/-/g, '')), 'de code zelf staat nergens');
    assert.deepEqual(Object.values(JSON.parse(db).payGeldcode).map(r => Object.keys(r).sort()), [['at', 'beurt', 'bezig', 'codenaam', 'tot']]);

    assert.equal((await api('/api/pay/geldcode', { code: 'RG-' + '0000-'.repeat(7) + '0000' }, nieuw.token)).status, 404);
    // twee accounts tegelijk, en een dubbele tik
    const uit = await Promise.all([nieuw, nieuw, ander].map(x => api('/api/pay/geldcode', { code: code.toLowerCase() }, x.token)));
    assert.ok(uit.some(r => r.status === 200), JSON.stringify(uit));
    assert.equal(await saldo(nieuw.token) + await saldo(ander.token), 4250, 'precies een keer');
    assert.equal((await api('/api/pay/geldcode', { code }, nieuw.token)).status, 409);

    // een oud scherm stuurt geen code mee, en krijgt hem in het antwoord
    const oud = await lid(1000), r = await api('/api/privacy/delete', { geldGezien: true }, oud.token), voor = await saldo(ander.token);
    assert.equal(r.status, 200);
    assert.equal((await api('/api/pay/geldcode', { code: r.body.geldcode }, ander.token)).body.centen, 1000);
    assert.equal(await saldo(ander.token), voor + 1000);
    // zonder geld verandert er niets aan het wissen
    const leeg = await api('/api/privacy/delete', {}, (await lid()).token);
    assert.equal(leeg.status, 200); assert.ok(!('geldcode' in leeg.body));
  } finally { stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});

/* Van binnenuit, op de echte opslaglaag (SQLite): een aanbieder die pas later bevestigt. Een opslag
   per proces, dus beide toetsen delen hem. */
let een = null;
test.after(() => { if (een) fs.rmSync(een.map, { recursive: true, force: true }); });
function kern() {
  if (een) return een;
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-geldcode-'));
  Object.assign(process.env, { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, NODE_ENV: 'test' });
  const dbm = require('../server/db'); dbm.load();
  const { db } = dbm, leden = new Set(['OUD', 'NIEUW']), bezet = [];
  const bank = { n: 0, terug: [], stuk: false, stand: 'succeeded' };
  const betaal = { AANBIEDER: 'simulatie',
    maakBetaling: async o => ({ id: 'pi_' + ++bank.n, status: 'processing', aanbieder: 'stripe', bedrag: o.bedrag, valuta: 'eur', referentie: o.referentie }),
    maakTerugbetaling: async o => {
      if (bank.stuk) throw Object.assign(new Error('bank weg'), { nietVerstuurd: true });
      if (!bank.terug.some(t => t.sleutel === o.idempotentieSleutel)) bank.terug.push({ sleutel: o.idempotentieSleutel, centen: o.bedrag, van: o.providerId });
      return { id: 're_' + o.providerId, status: bank.stand, bedrag: o.bedrag, valuta: 'eur' };
    } };
  const waarheid = require('../server/kern/betaalwaarheid')({ d: () => db.data, save: dbm.save, crypto, betaal, log: null });
  const haak = { boek: null };
  const { pay } = require('../server/kern/pay')({ betaalWaarheid: waarheid, db, save: dbm.save, bijeen: dbm.bijeen, bewerkCollectie: dbm.bewerkCollectie,
    vrijgave: require('../scripts/lib/proefvrijgave').proefVrijgave(),
    economischeBoekingEenmaal: (...a) => { const r = dbm.economischeBoekingEenmaal(...a); if (haak.boek) haak.boek(); return r; },
    payBoekingenVoegToe: require('../server/kern/pay/loshistorie')(db), crypto, betaal,
    accounts: { opCodenaamKeuze: fn => bezet.push(fn) },
    keyVanCodenaam: async c => (leden.has(c) ? { key: 'k:' + c } : null), sseToCustomer() {}, schoon: x => String(x || ''), betaaldienstKosten: () => 0,
    betaalOpdrachten: { registreerTeruggang() {}, maak: () => ({ id: 'p' }), dienIn: async () => ({}) } });
  const wis = require('../server/kern/vergeten/betaalsporen')({ db });
  const weg = naam => { leden.delete(naam); wis('k:' + naam, naam); dbm.save(); };
  const meld = (w, id) => waarheid.providerMelding({ eventId: 'evt_' + id, gebeurtenis: 'payment_intent.succeeded', aanbieder: 'stripe',
    providerId: w.providerId, status: 'succeeded', referentie: w.id, bedrag: w.centen, valuta: 'eur' });
  return een = { map, db, pay, waarheid, leden, bezet, bank, haak, weg, meld };
}

test('van binnenuit: laat bevestigd geld gaat terug naar de betaalmethode, en een halve ophaalbeurt wordt afgemaakt', async () => {
  const k = kern(), { pay, waarheid, bank } = k;
  const laad = async (naam, centen, idem) => waarheid.van((await pay.laadOp({ codenaam: naam, centen, idem, userId: 7 })).betalingId);
  const later = () => waarheid.ronde({ tot: Date.now() + 9 * 3600e3 });
  {
    await k.meld(await laad('OUD', 3000, 'een'), 1);
    assert.equal(pay.saldoVan('lid:OUD'), 3000);
    const late = await laad('OUD', 2500, 'twee'), derde = await laad('OUD', 1500, 'drie'), blijft = await laad('NIEUW', 700, 'vier');
    assert.deepEqual(pay.geldcode.stand('OUD'), { centen: 3000, open: true, nodig: true });
    const code = pay.geldcode.nieuw(); await pay.geldcode.leg('OUD', code);
    assert.match((await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code })).error, /bestaat nog/);
    k.weg('OUD');
    assert.ok(!('userId' in waarheid.van(late.id).context), 'het accountnummer gaat uit de betaling');
    assert.equal(waarheid.van(blijft.id).context.userId, 7, 'die van een ander blijft heel');

    await k.meld(late, 2); await k.meld(late, 2); await k.meld(late, '2b').catch(() => {}); await later();
    assert.deepEqual(bank.terug.map(t => [t.centen, t.van]), [[2500, late.providerId]], 'precies een keer terug naar de bron');
    assert.equal(waarheid.van(late.id).status, 'TERUGBETAALD'); assert.ok(waarheid.van(late.id).afgehandeldAt);
    assert.equal(pay.saldoVan('lid:OUD'), 3000, 'en niets op de rekening van niemand');

    // de bank is er even niet: de ronde maakt het later af
    bank.stuk = true; await assert.rejects(() => k.meld(derde, 3)); assert.equal(bank.terug.length, 1);
    bank.stuk = false; await later(); await later();
    assert.deepEqual(bank.terug.map(t => t.centen), [2500, 1500]); assert.equal(waarheid.van(derde.id).status, 'TERUGBETAALD');
    await k.meld(blijft, 4); assert.equal(pay.saldoVan('lid:NIEUW'), 700, 'wie er nog is krijgt zijn oplading gewoon');

    // zijn codenaam gaat niet naar een nieuw lid
    assert.equal(k.bezet[0]('OUD'), true); assert.equal(k.bezet[0]('VRIJ'), false);

    // de uitval valt na de boeking en voor het afronden
    k.haak.boek = () => { k.haak.boek = null; throw new Error('server weg'); };
    assert.equal((await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code })).status, 503);
    assert.equal(pay.saldoVan('lid:NIEUW'), 3700, 'het geld was al over');
    assert.equal(Object.values(k.db.data.payGeldcode)[0].bezig.naar, 'NIEUW');
    k.leden.add('DERDE');
    assert.equal((await pay.geldcodeVerzilver({ codenaam: 'DERDE', code })).status, 409, 'een ander maakt die beurt alleen af');
    assert.deepEqual(['OUD', 'NIEUW', 'DERDE'].map(n => pay.saldoVan('lid:' + n)), [0, 3700, 0]);
    assert.equal(Object.values(k.db.data.payGeldcode)[0].bezig, null);

    // komt er later nog iets terug, dan werkt dezelfde code weer
    await pay.boekAsync({ van: 'lid:NIEUW', naar: 'lid:OUD', centen: 300, soort: 'terug', oms: 'later terug' });
    assert.equal((await pay.geldcodeVerzilver({ codenaam: 'DERDE', code })).centen, 300);
    assert.equal(pay.sluitcontrole().klopt, true);
  }
});

test('een oplading die voor het wissen al was bijgeschreven gaat niet ook nog terug', async () => {
  const k = kern(), { pay, waarheid, bank } = k;
  {
    k.leden.add('HALF');
    const w = waarheid.van((await pay.laadOp({ codenaam: 'HALF', centen: 900, idem: 'h' })).betalingId);
    await pay.oplaadAfronden({ codenaam: 'HALF', centen: 900, ref: w.id }); // bijgeschreven, nog niet afgehandeld
    k.weg('HALF'); await k.meld(w, 9);
    assert.equal(pay.saldoVan('lid:HALF'), 900); assert.deepEqual(bank.terug.filter(t => t.van === w.providerId), []);
    assert.ok(waarheid.van(w.id).afgehandeldAt);
  }
});

test('zeven jaar geldig: daarna blijft het geld staan, een begonnen beurt gaat door, en een nieuwe code trekt de vorige in', async () => {
  const k = kern(), { pay, db } = k, rij = c => Object.entries(db.data.payGeldcode).find(([, r]) => r.codenaam === c);
  const leg = async (naam, centen) => {
    k.leden.add(naam);
    await k.meld(k.waarheid.van((await pay.laadOp({ codenaam: naam, centen, idem: naam })).betalingId), naam);
    const code = pay.geldcode.nieuw(); await pay.geldcode.leg(naam, code); return code;
  };
  const code = await leg('ZEVEN', 800), r = rij('ZEVEN')[1];
  const t = new Date(r.at); t.setUTCFullYear(t.getUTCFullYear() + 7);
  assert.ok(Math.abs(Date.parse(r.tot) - t) < 1000, r.at + ' tot ' + r.tot);
  k.weg('ZEVEN');
  const zet = waarde => { rij('ZEVEN')[1].tot = waarde; }, voor = pay.saldoVan('lid:NIEUW');
  for (const fout of [new Date(Date.now() - 1000).toISOString(), undefined, 'onzin']) {
    zet(fout);
    assert.equal((await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code })).status, 410);
  }
  assert.deepEqual([pay.saldoVan('lid:ZEVEN'), pay.saldoVan('lid:NIEUW')], [800, voor], 'er beweegt niets');
  assert.equal(k.bezet[0]('ZEVEN'), true, 'ook dan krijgt niemand anders die codenaam');

  // de beurt begon op tijd, de server viel uit, en daarna verliep de code
  zet(new Date(Date.now() + 60000).toISOString());
  k.haak.boek = () => { k.haak.boek = null; throw new Error('server weg'); };
  assert.equal((await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code })).status, 503);
  zet(new Date(Date.now() - 1000).toISOString());
  assert.equal((await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code })).centen, 800);
  assert.deepEqual([pay.saldoVan('lid:ZEVEN'), pay.saldoVan('lid:NIEUW')], [0, voor + 800]);

  // het wissen mislukte; een half uur later vraagt het lid een nieuwe code
  const eerste = await leg('WEER', 600); rij('WEER')[1].at = new Date(Date.now() - 30 * 60000).toISOString();
  const tweede = pay.geldcode.nieuw(), derde = pay.geldcode.nieuw();
  await pay.geldcode.leg('WEER', tweede); await pay.geldcode.leg('WEER', derde);
  k.weg('WEER');
  const haal = async c => { const r = await pay.geldcodeVerzilver({ codenaam: 'NIEUW', code: c }); return r.ok ? 200 : r.status; };
  assert.equal(await haal(eerste), 404, 'de oude code is ingetrokken');
  assert.equal(await haal(tweede), 200, 'twee schermen vlak na elkaar: allebei geldig');
  assert.equal(await haal(derde), 409, 'en samen toch maar een keer geld');
  assert.equal(pay.sluitcontrole().klopt, true);
});

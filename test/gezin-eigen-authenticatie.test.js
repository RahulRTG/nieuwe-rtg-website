'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');
const { EventEmitter } = require('node:events');
const { maakAuthenticator } = require('./webauthn-authenticator');
const S = require('../server/accounts/state');
const accounts = require('../server/accounts');
const state = require('../server/db/state');
const context = require('../server/db/verzoekcontext');
const { DOEL } = require('../server/foundation/gezinsidentiteit');
const origin = 'https://rtg.test';
// Minderjarig in dezelfde Nederlandse kalender als het account, ook rond oudjaar.
const jaar = Number(require('../server/kern/tijdzone').datumIn(require('../server/lib/klok').datum()).slice(0, 4));
const geboren = `${jaar - 40}-01-01`;
const env = process.env.RTG_ENC_KEY;
process.env.RTG_ENC_KEY = crypto.randomBytes(32).toString('hex');
const kluis = require('../server/kluis');
if (env === undefined) delete process.env.RTG_ENC_KEY; else process.env.RTG_ENC_KEY = env;
const kopie = v => JSON.parse(JSON.stringify(v));

// Echte accounts/kluis, gezinsfabrieken, passkeyregistratie, verifier en DB-proxy.
// De duurzame schijfbevestiging is een gerichte adapter. COW gebruikt de echte
// requestcontext en dezelfde vroege-publicatiegrens, geen draaiende PG-server.
async function wereld(t, { cow = false } = {}) {
  const oud = { db:S.db, SECRET:S.SECRET, VAULT:S.VAULT, RING:S.RING };
  const oudData = state.getRuweData(), oudVervers = state.db.verversVerzoekCollectie;
  const sql = new DatabaseSync(':memory:');
  require('../server/migraties').draai(sql);
  Object.assign(S, { db:sql, SECRET:crypto.randomBytes(32), VAULT:crypto.randomBytes(32) });
  S.RING = [S.VAULT];
  t.after(() => { Object.assign(S, oud); sql.close(); state.setRuweData(oudData);
    state.db.verversVerzoekCollectie = oudVervers; });
  const user = accounts.createUserSync({ username:'eigenaar', password:crypto.randomBytes(24).toString('hex') });
  accounts.setVerification(user.id, 'verified');
  accounts.saveMemberState(user.id, { geboren, geborenBron:'paspoort' });
  const accountToken = accounts.issueToken(user.id);
  const db = state.db; db.data = { foundation:{ gezinnen:{} }, webauthn:{} };
  const verversingen = [];
  db.verversVerzoekCollectie = async (naam, opties) => { verversingen.push([naam, opties]); };
  let storing = false, tussen = null, opslagen = 0;
  const tx = require('../server/db/collectie-bewerken')({ store:'json', db,
    saveDuurzaam() { if (storing) throw Error('schijf weigert'); opslagen++; return { duurzaam:true }; } });
  function bewerkCollectie(contract, werk, opties) {
    const doe = () => { if (tussen) { const f = tussen; tussen = null; f(); } return tx(contract, werk, opties); };
    const r = cow ? context.zonder(doe) : doe();
    if (cow) context.eigenCommit(Object.keys(contract));
    return r;
  }
  const ctx = { db, crypto, save() { context.noteerSave(); }, F:() => db.data.foundation,
    eigenVeld:(o, k) => Object.hasOwn(o || {}, k) ? o[k] : undefined,
    nu:() => new Date().toISOString(), rid:n => crypto.randomBytes(n).toString('hex'),
    schoon:(s, n) => String(s || '').slice(0, n), LETTERS:'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
    volwassenSleutel:() => true, router:{ post() {} } };
  const hulp = require('../server/foundation/gezinshulp')(ctx), gctx = { ...ctx, ...hulp };
  const rtf = { ...require('../server/foundation/gezinseigenaar')(gctx, ctx, hulp.plicht),
    ...require('../server/foundation/sollicitaties')(gctx) };
  const gemaakt = rtf.eigenGezinMaak({ userId:user.id, codenaam:user.codename, leeftijd:40,
    gezinsnaam:'Samen', naam:'Eigenaar', bevoegdGezin:true, privacyAkkoord:true });
  assert.ok(gemaakt.token);
  const gezin = () => db.data.foundation.gezinnen[gemaakt.code];
  const profiel = () => gezin().profielen[gemaakt.profiel.id];
  const webauthn = require('../server/kern/webauthn').maakWebauthn({ db, bewerkCollectie, accounts, schoon:ctx.schoon });
  const authenticator = maakAuthenticator('rtg.test');
  const reg = await webauthn.webauthnRegOpties(user, 'rtg.test', 'ledensessie:test-registratie');
  const geregistreerd = await webauthn.webauthnRegMaak(user,
    authenticator.registratieAntwoord(reg.opties.challenge, origin), 'Eigen sleutel', origin, 'rtg.test', 'ledensessie:test-registratie');
  assert.equal(geregistreerd.ok, true);
  const routes = new Map(), app = { post(p, ...h) { routes.set(p, h); } };
  const kern = { app, db, accounts, rtf, ...webauthn, bewerkCollectie, appUrl:() => origin,
    auth(req, res, next) { req.session = { account:accounts.verifyToken(req.get('authorization')?.slice(7)) }; next(); },
    eisAccount(req, res) { if (req.session.account) return true; res.status(401).json({ error:'account' }); return false; },
    welzijn:{ ...require('../server/kern/welzijn')({ save:ctx.save }).welzijn,
      steun:require('../server/kern/welzijn-steun')({ kluis }) } };
  require('../server/routes/member/gezin')(kern);
  require('../server/routes/welzijn')(kern, { bewerkCollectie, leesFoundation:() => db.data.foundation,
    verversFoundation:async () => { for (const naam of ['foundation', 'webauthn']) await db.verversVerzoekCollectie(naam, { bewaarLezing:true }); } });
  const caches = [require('../server/lib/idem-poort')(),
    require('../server/lib/dubbeltik').maakDubbeltik({ overslaan:req => require('../server/opzet/geldwegen').slaOver(req.path) }).middleware()];
  async function vraag(pad, body, raw = accountToken, headers = {}) {
    const req = { body, method:'POST', path:pad, url:pad, ip:'127.0.0.1',
      get:n => n.toLowerCase() === 'authorization' ? (raw ? 'Bearer ' + raw : undefined) : headers[n.toLowerCase()] };
    const res = new EventEmitter(), uit = { status:200, headers:{} };
    res.statusCode = 200;
    res.status = n => { uit.status = res.statusCode = n; return res; };
    res.set = res.setHeader = (k, v) => { uit.headers[k] = v; return res; };
    res.get = res.getHeader = k => Object.entries(uit.headers).find(([n]) => n.toLowerCase() === k.toLowerCase())?.[1];
    res.json = b => { uit.body = b; res.emit('finish'); return res; };
    res.type = () => res; res.send = b => res.json(typeof b === 'string' ? JSON.parse(b) : b);
    const hs = [...caches, ...routes.get(pad)]; let index = 0;
    const draai = () => new Promise((resolve, reject) => {
      res.once('finish', resolve);
      const next = () => { try { const r = hs[index++]?.(req, res, next); r?.catch?.(reject); } catch (e) { reject(e); } };
      next();
    });
    const c = cow && context.nieuw(req);
    if (c) {
      try { await context.voer(c, draai); assert.deepEqual(context.onbevestigdeWijzigingen(c), [], 'geen verloren requestwrite'); }
      finally { context.sluit(c); }
    } else await draai();
    return uit;
  }
  const sessie = (body, raw, headers) => vraag('/api/rtf/eigen-gezin/sessie', body, raw, headers);
  let teller = 0;
  const begin = (body = {}, raw) => sessie({ doel:DOEL, ...body }, raw);
  const antwoord = (r, extra = {}) => ({ doel:DOEL, ceremonie:r.body.bevestiging.ceremonie,
    antwoord:authenticator.loginAntwoord(r.body.bevestiging.opties.challenge, origin, ++teller), ...extra });
  async function open() {
    const b = await begin(); assert.equal(b.status, 401, JSON.stringify(b.body));
    const r = await sessie(antwoord(b)); assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.token); return r.body.token;
  }
  const prive = (actie, token, body = {}, raw, headers) => vraag('/api/rtf/welzijn/steun/' + actie,
    { code:gemaakt.code, token, ...body }, raw, headers);
  const consent = token => prive('toestemming', token, { doel:DOEL, consentRevisie:'leeg', verzoekId:crypto.randomUUID(), aan:true, bevestig:'TOESTEMMING' });
  const schrijf = () => ({ doel:DOEL, revisie:profiel().steun.revisie, verzoekId:crypto.randomUUID(), bevestig:'BEWAAR', woord:'zwaar' });
  return { db, user, sql, accounts, accountToken, gemaakt, gezin, profiel, webauthn, authenticator,
    kern, hulp, vraag, sessie, begin, antwoord, open, prive, consent, schrijf, verversingen,
    storing(v) { storing = v; }, tussen(f) { tussen = f; }, opslagen:() => opslagen };
}

for (const cow of [false, true]) test(`eigen volwassen beheerder: echte passkey, privé-Steun en duurzame teller (COW=${cow})`, async t => {
  const w = await wereld(t, { cow });
  assert.equal(w.profiel().geboren, undefined);
  assert.equal((await w.prive('historie', w.gemaakt.token)).status, 403);
  const token = await w.open();
  assert.equal(w.db.data.webauthn[w.user.id][0].counter, 1);
  const h = await w.prive('historie', token);
  assert.equal(h.status, 200); assert.equal(h.body.zelfToestemming, true); assert.equal(h.body.leeftijdBekend, true);
  assert.equal((await w.consent(token)).status, 200);
  const b = w.schrijf();
  assert.equal((await w.prive('bewaar', token, b)).status, 200);
  const voor = kopie(w.db.data);
  assert.equal((await w.prive('bewaar', token, b)).status, 200, 'idempotente herhaling');
  assert.deepEqual(kopie(w.db.data), voor);
  assert.equal((await w.prive('historie', token)).body.regels[0].woord, 'zwaar');
  assert.equal((await w.prive('historie', token, { profielId:'ander' })).status, 400);
  assert.equal(w.profiel().geboren, undefined, 'geen kluisdatum naar gezinsdatabase');
  const opgeslagen = JSON.stringify(w.gezin());
  assert.ok(!opgeslagen.includes(geboren)); assert.ok(!opgeslagen.includes(w.authenticator.credId.toString('base64url')));
  assert.ok(!opgeslagen.includes('zwaar'));
  assert.deepEqual(new Set(w.verversingen.map(x => x[0])), new Set(['foundation', 'webauthn']));
});

test('eigen passkeysessie importeert en trekt in met stabiele ontvangsten en zonder hercreatie', async t => {
  const w = await wereld(t, { cow:true }), token = await w.open();
  const toestemming = { doel:DOEL, consentRevisie:'leeg', verzoekId:crypto.randomUUID(),
    aan:true, bevestig:'TOESTEMMING' };
  const c = await w.prive('toestemming', token, toestemming);
  assert.equal(c.status, 200);
  const naConsent = kopie(w.db.data);
  assert.deepEqual(await w.prive('toestemming', token, toestemming), c);
  assert.deepEqual(kopie(w.db.data), naConsent);
  const invoer = { doel:DOEL, revisie:w.profiel().steun.revisie, verzoekId:crypto.randomUUID(),
    bevestig:'IMPORT', eigendom:'van-mij', regels:[{ d:`${jaar}-01-01`, m:0 }] };
  const r = await w.prive('import', token, invoer);
  assert.equal(r.status, 200);
  const naImport = kopie(w.db.data);
  assert.deepEqual(await w.prive('import', token, invoer), r);
  assert.deepEqual(kopie(w.db.data), naImport);
  assert.equal((await w.prive('import', token, { ...invoer, regels:[{ d:`${jaar}-01-01`, m:1 }] })).status, 409);
  assert.deepEqual(kopie(w.db.data), naImport);
  assert.equal((await w.prive('historie', token)).body.regels.length, 1);
  assert.deepEqual(kopie(w.db.data), naImport, 'historie lezen verandert geen bron');
  const intrekken = { doel:DOEL, consentRevisie:c.body.consentRevisie,
    verzoekId:crypto.randomUUID(), aan:false, bevestig:'WIS' };
  const weg = await w.prive('toestemming', token, intrekken);
  assert.equal(weg.status, 200);
  const naIntrekken = kopie(w.db.data);
  assert.deepEqual(await w.prive('toestemming', token, intrekken), weg);
  assert.deepEqual(kopie(w.db.data), naIntrekken);
  assert.equal((await w.prive('import', token, invoer)).status, 409);
  assert.deepEqual((await w.prive('historie', token)).body.regels, []);
  assert.deepEqual(kopie(w.db.data), naIntrekken, 'een oude import maakt ingetrokken inhoud niet opnieuw');
});

test('doel, sessie, profielversie, origin en user verification blijven aan de echte ceremonie gebonden', async t => {
  const w = await wereld(t);
  for (const wijzig of [
    (b, a) => ({ ...a, doel:'ander-doel' }),
    (b, a) => ({ ...a, antwoord:w.authenticator.loginAntwoord(b.body.bevestiging.opties.challenge, 'https://ander.test', 20) }),
    (b, a) => ({ ...a, antwoord:w.authenticator.loginAntwoord(b.body.bevestiging.opties.challenge, origin, 20, { zonderUv:true }) })
  ]) {
    const b = await w.begin(), a = wijzig(b, w.antwoord(b));
    assert.ok([400, 401].includes((await w.sessie(a)).status));
  }
  const b = await w.begin();
  assert.equal((await w.sessie(w.antwoord(b), accounts.issueToken(w.user.id))).status, 401);
  const c = await w.begin(), a = w.antwoord(c);
  w.profiel().at = 'gewijzigd';
  assert.equal((await w.sessie(a)).status, 401);
  const d = await w.begin(), goed = w.antwoord(d);
  assert.equal((await w.sessie(goed)).status, 200);
  assert.equal((await w.sessie(goed)).status, 401, 'ceremonie is eenmalig');
});

test('geen positieve uitgifte voor kind, onbekende leeftijd, opgegeven bron, PIN-overname of vreemde eigenaar', async t => {
  const w = await wereld(t);
  const g = kopie(w.gezin()), md = { geboren, geborenBron:'paspoort' };
  const verander = [
    () => { w.profiel().rol = 'kind'; },
    () => { w.profiel().account.userId++; },
    () => { w.gezin().eigenaar.userId++; },
    () => { w.gezin().eigenaar.via = 'meegenomen'; },
    () => { w.gezin().registratie.via = 'pin'; },
    () => accounts.saveMemberState(w.user.id, { geboren }),
    () => accounts.saveMemberState(w.user.id, { geboren:'onbekend', geborenBron:'paspoort' }),
    () => accounts.saveMemberState(w.user.id, { geboren:`${jaar - 40}-02-30`, geborenBron:'paspoort' }),
    () => accounts.saveMemberState(w.user.id, { geboren:`${jaar - 17}-01-01`, geborenBron:'paspoort' }),
    () => accounts.setVerification(w.user.id, 'unverified')
  ];
  for (const f of verander) {
    w.db.data.foundation.gezinnen[g.code] = kopie(g); accounts.saveMemberState(w.user.id, md); accounts.setVerification(w.user.id, 'verified');
    f(); assert.equal((await w.begin()).status, 403, String(f));
  }
});

test('actuele account, sessie, credential en profiel worden bij iedere privéaanroep opnieuw geverifieerd', async t => {
  const w = await wereld(t), token = await w.open();
  await w.consent(token); await w.prive('bewaar', token, w.schrijf());
  const voor = kopie(w.db.data), md = { geboren, geborenBron:'paspoort' };
  assert.equal((await w.prive('historie', token, {}, null)).status, 403);
  assert.equal((await w.prive('historie', token, {}, accounts.issueToken(w.user.id))).status, 403);
  for (const f of [
    () => { w.db.data.webauthn[w.user.id] = []; },
    () => { w.db.data.webauthn[w.user.id][0].publicKey = 'vervangen'; },
    () => { w.db.data.webauthn[w.user.id][0].registratieId = 'nieuwe-registratie'; },
    () => { w.profiel().at = 'andere-persoon'; },
    () => { w.profiel().account.at = 'herkoppeling'; },
    () => { w.gezin().eigenaar.at = 'overdracht'; },
    () => { w.profiel().rol = 'kind'; },
    () => accounts.saveMemberState(w.user.id, { geboren }),
    () => accounts.setVerification(w.user.id, 'unverified'),
    () => w.sql.prepare('UPDATE users SET actief=0 WHERE id=?').run(w.user.id)
  ]) {
    f();
    for (const actie of ['historie', 'toestemming', 'bewaar', 'import'])
      assert.equal((await w.prive(actie, token)).status, 403, actie);
    w.db.data = kopie(voor); accounts.saveMemberState(w.user.id, md); accounts.setVerification(w.user.id, 'verified');
    w.sql.prepare('UPDATE users SET actief=1 WHERE id=?').run(w.user.id);
  }
  await accounts.trekIn(w.accountToken);
  assert.equal((await w.prive('historie', token)).status, 403, 'echte accounttokenintrekking');
});

test('wijziging tussen eerste autorisatie en duurzame write verhindert opslaan', async t => {
  const w = await wereld(t, { cow:true }), token = await w.open(); await w.consent(token);
  const voor = kopie(w.db.data);
  for (const f of [
    () => { w.db.data.webauthn[w.user.id] = []; },
    () => { w.profiel().account.userId++; },
    () => w.sql.prepare('UPDATE users SET actief=0 WHERE id=?').run(w.user.id)
  ]) {
    w.tussen(f);
    assert.equal((await w.prive('bewaar', token, w.schrijf())).status, 403);
    assert.deepEqual(kopie(w.profiel().steun), voor.foundation.gezinnen[w.gemaakt.code].profielen[w.gemaakt.profiel.id].steun);
    w.db.data = kopie(voor); w.sql.prepare('UPDATE users SET actief=1 WHERE id=?').run(w.user.id);
  }
});

test('ook een profiel met bekende geboortedatum verliest privébevoegdheid binnen de schrijftransactie', async t => {
  const w = await wereld(t, { cow:true }); w.profiel().geboren = geboren;
  const token = await w.open(); await w.consent(token);
  const voor = kopie(w.profiel().steun);
  w.tussen(() => { w.db.data.webauthn[w.user.id] = []; });
  assert.equal((await w.prive('bewaar', token, w.schrijf())).status, 403);
  assert.deepEqual(kopie(w.profiel().steun), voor);
});

test('credentialconflict en mislukte duurzame commit geven geen privésessie of halve tellerwrite', async t => {
  const w = await wereld(t, { cow:true });
  const b = await w.begin(), a = w.antwoord(b), voor = kopie(w.db.data);
  w.storing(true); assert.equal((await w.sessie(a)).status, 503);
  assert.deepEqual(kopie(w.db.data), voor);
  w.storing(false); assert.equal((await w.sessie(a)).status, 401);
  const c = await w.begin();
  w.tussen(() => { w.db.data.webauthn[w.user.id][0].counter = 50; });
  assert.equal((await w.sessie(w.antwoord(c))).status, 409);
  assert.equal(w.db.data.webauthn[w.user.id][0].counter, 50);
  assert.deepEqual(kopie(w.profiel().sessies), voor.foundation.gezinnen[w.gemaakt.code].profielen[w.gemaakt.profiel.id].sessies);
});

test('intrekken of vervangen tussen crypto en commit geeft geen nieuwe sessie', async t => {
  const w = await wereld(t, { cow:true }), voor = kopie(w.db.data);
  for (const f of [
    () => { w.db.data.webauthn[w.user.id] = []; },
    () => { w.db.data.webauthn[w.user.id][0].publicKey = 'andere-sleutel'; },
    () => { w.profiel().account.at = 'andere-binding'; },
    () => w.sql.prepare('UPDATE users SET actief=0 WHERE id=?').run(w.user.id)
  ]) {
    const b = await w.begin();
    w.tussen(f);
    assert.equal((await w.sessie(w.antwoord(b))).status, 409);
    assert.deepEqual(kopie(w.profiel().sessies), voor.foundation.gezinnen[w.gemaakt.code].profielen[w.gemaakt.profiel.id].sessies);
    w.db.data = kopie(voor); w.sql.prepare('UPDATE users SET actief=1 WHERE id=?').run(w.user.id);
  }
});

test('twee echte gelijktijdige ceremonies kunnen dezelfde oude credentialteller niet bevestigen', async t => {
  const w = await wereld(t, { cow:true }), aantal = w.profiel().sessies.length;
  const a = w.antwoord(await w.begin()), b = w.antwoord(await w.begin());
  const r = await Promise.all([w.sessie(a), w.sessie(b)]);
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409]);
  assert.equal(w.profiel().sessies.length, aantal + 1);
  assert.equal(w.db.data.webauthn[w.user.id][0].counter, 1);
});

test('bestaande WebAuthn-aanroeper zonder persistcallback behoudt verificatie en telleropslag', async t => {
  const w = await wereld(t);
  const b = await w.webauthn.webauthnStapOpOpties(w.user, 'rtg.test', 'gewone-handeling');
  const r = await w.webauthn.webauthnStapOpMaak(w.user, b.ceremonie,
    w.authenticator.loginAntwoord(b.opties.challenge, origin, 9), origin, 'rtg.test', 'gewone-handeling');
  assert.equal(r.ok, true); assert.equal(r.credentialId, w.authenticator.credId.toString('base64url'));
  assert.equal(w.db.data.webauthn[w.user.id][0].counter, 9);
});

test('beide headercaches controleren identiteit opnieuw bij gelijke Idempotency-Key', async t => {
  const w = await wereld(t), token = await w.open(); await w.consent(token);
  const headers = { 'idempotency-key':'zelfde-prive-aanroep' };
  assert.equal((await w.prive('historie', token, {}, undefined, headers)).status, 200);
  w.db.data.webauthn[w.user.id] = [];
  assert.equal((await w.prive('historie', token, {}, undefined, headers)).status, 403);
});

test('rotatie behoudt doelbinding en oorspronkelijke bewijstermijn; normale sessie blijft gesloten', async t => {
  const w = await wereld(t), token = await w.open();
  const bewijs = kopie(w.hulp.gezinstoken.zoek(w.gezin(), token).authenticatie.bewijs);
  const geroteerd = w.hulp.gezinstoken.roteer(w.gezin(), token, { verleng:true });
  assert.ok(geroteerd); assert.equal((await w.prive('historie', token)).status, 403);
  assert.equal((await w.prive('historie', geroteerd)).status, 200);
  assert.deepEqual(w.hulp.gezinstoken.zoek(w.gezin(), geroteerd).authenticatie.bewijs, bewijs);
  const gewoon = await w.sessie({}); assert.equal(gewoon.status, 200);
  assert.equal((await w.prive('historie', gewoon.body.token)).status, 403);
  assert.equal(w.hulp.gezinstoken.geefEigen(w.gezin(), w.profiel(), bewijs), null, 'geen cliënt- of herstelclaim als ontvangst');
  assert.equal(w.hulp.gezinstoken.geefEigen(w.gezin(), w.profiel(), {}), null);
  const klok = require('../server/lib/klok'), oudNu = klok.nu;
  t.after(() => { klok.nu = oudNu; });
  klok.nu = () => Date.parse(bewijs.tot) + 1;
  assert.equal((await w.prive('historie', geroteerd)).status, 403, 'verlenging verlengt geen eigen bewijs');
});

test('wachtwoordherstel en een nieuw accounttoken reconstrueren geen eigen bewijs', async t => {
  const w = await wereld(t), token = await w.open();
  accounts.setPasswordSync(w.user.id, crypto.randomBytes(24).toString('hex'));
  assert.equal((await w.prive('historie', token)).status, 403);
  const nieuw = accounts.issueToken(w.user.id);
  const r = await w.sessie({}, nieuw); assert.equal(r.status, 200);
  assert.equal((await w.prive('historie', r.body.token, {}, nieuw)).status, 403);
  assert.equal((await w.prive('historie', token, {}, nieuw)).status, 403);
  const b = await w.begin({}, nieuw);
  assert.equal((await w.sessie(w.antwoord(b), nieuw)).status, 200, 'heropenen vereist echte nieuwe bevestiging');
});

test('tijdelijke kluisleeftijd geeft geen onherbeoordeelbare toestemming voor een kind', async t => {
  const w = await wereld(t), token = await w.open();
  const kind = w.kern.rtf.eigenGezinKind({ userId:w.user.id, volwassen:true, naam:'Kind', geboortedatum:`${jaar - 12}-01-01` });
  assert.ok(kind.profiel?.id);
  assert.equal((await w.begin({ profielId:kind.profiel.id })).status, 403);
  const kindsessie = await w.sessie({ profielId:kind.profiel.id });
  assert.equal(kindsessie.status, 200, 'gewone gezinsfuncties blijven beschikbaar');
  assert.equal((await w.prive('historie', kindsessie.body.token)).status, 403);
  assert.equal((await w.prive('oudertoestemming', token, { profielId:kind.profiel.id, doel:DOEL,
    aan:true, bevestig:'TOESTEMMING', consentRevisie:'leeg', verzoekId:crypto.randomUUID() })).status, 403);
});

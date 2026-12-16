'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const bewaardeSleutel = process.env.RTG_ENC_KEY;
process.env.RTG_ENC_KEY = crypto.randomBytes(32).toString('hex');
const kluis = require('../server/kluis');
if (bewaardeSleutel === undefined) delete process.env.RTG_ENC_KEY;
else process.env.RTG_ENC_KEY = bewaardeSleutel;
const maakSteun = require('../server/kern/welzijn-steun');
const { DOEL } = maakSteun.contract;
// Letterlijke adressen verbinden de uitgevoerde routeproeven ook aan de
// bestaande statische endpointcontrole, zonder een tweede router te maken.
const STEUN_PADEN = Object.freeze({
  historie: '/api/rtf/welzijn/steun/historie',
  toestemming: '/api/rtf/welzijn/steun/toestemming',
  bewaar: '/api/rtf/welzijn/steun/bewaar',
  import: '/api/rtf/welzijn/steun/import',
  ouderstatus: '/api/rtf/welzijn/steun/ouderstatus',
  oudertoestemming: '/api/rtf/welzijn/steun/oudertoestemming'
});
const tokenbron = require('../server/foundation/gezinstoken').maak({ crypto });
const jaar = new Date().getUTCFullYear();
const datum = n => `${jaar - n}-01-01`;
const verzoek = () => crypto.randomUUID();
const ouderGeeft = (profielId = 'kind') => ({ doel:DOEL, profielId, aan:true,
  bevestig:'TOESTEMMING', consentRevisie:'leeg', verzoekId:verzoek() });

function wereld(extra = {}) {
  const profielen = {
    ouder: { id:'ouder', rol:'beheerder', geboren:datum(40), at:'ouder-begin' },
    ander: { id:'ander', rol:'ouder', geboren:datum(38), at:'ander-begin' },
    kind: { id:'kind', rol:'kind', geboren:datum(12), at:'kind-begin' },
    zus: { id:'zus', rol:'kind', geboren:datum(10), at:'zus-begin' },
    groot: { id:'groot', rol:'gezinslid', geboren:datum(20), at:'groot-begin' },
    gast: { id:'gast', rol:'gast', geboren:datum(30) }
  };
  const g = { id:'gezin-id', code:'GEZIN', eigenaar:{ userId:1 }, profielen };
  const db = extra.db || { writable:true };
  db.data = { foundation:{ gezinnen:{ GEZIN:g } } };
  const tokens = Object.fromEntries(Object.values(profielen).map(p => [p.id, tokenbron.geef(g, p)]));
  const sessie = id => ({ g:db.data.foundation.gezinnen.GEZIN, p:db.data.foundation.gezinnen.GEZIN.profielen[id], gast:id === 'gast' });
  const steun = maakSteun({ kluis:extra.kluis || kluis });
  const pas = (id, actie, body) => {
    const s = sessie(id), r = steun.bereid(s, actie, body);
    if (r.waarde !== undefined) s.g.profielen[r.profielId].steun = structuredClone(r.waarde);
    return r.antwoord;
  };
  const geef = (kind = 'kind', door = 'ouder') => {
    const s = sessie(kind);
    return pas(door, door === kind ? 'toestemming' : 'oudertoestemming', {
      ...(door === kind ? {} : { profielId:kind }), doel:DOEL, aan:true, bevestig:'TOESTEMMING',
      consentRevisie:s.p.steun?.consentRevisie || 'leeg', verzoekId:verzoek()
    });
  };
  const schrijf = (kind = 'kind', extra = {}) => ({ doel:DOEL, revisie:sessie(kind).p.steun?.revisie || 'leeg',
    verzoekId:verzoek(), bevestig:'BEWAAR', woord:'zwaar', ...extra });
  return { db, tokens, sessie, steun, pas, geef, schrijf };
}

test('apart per kind: algemene gezondheidstoestemming geeft geen Steun-opslag', () => {
  const w = wereld();
  w.sessie('kind').g.toestemmingGezondheid = { at:'eerder' };
  assert.equal(w.pas('kind', 'bewaar', w.schrijf()).status, 409);
  assert.equal(w.geef().ok, true);
  assert.equal(w.pas('kind', 'bewaar', w.schrijf()).ok, true);
  assert.equal(w.pas('zus', 'bewaar', w.schrijf('zus')).status, 409);
  assert.equal(w.steun.historie(w.sessie('kind')).regels[0].woord, 'zwaar');
});

test('ouders zien alleen toestemming: geen inhoud, aantallen, activiteit of historierevisie', () => {
  const w = wereld(); w.geef();
  const voor = w.steun.ouderStatus(w.sessie('ouder'), { profielId:'kind' });
  w.pas('kind', 'bewaar', w.schrijf());
  assert.deepEqual(w.steun.ouderStatus(w.sessie('ouder'), { profielId:'kind' }), voor);
  assert.deepEqual(Object.keys(voor).sort(), ['beschikbaar','consentRevisie','doel','ok','profielId','toestemming']);
  assert.equal(w.steun.historie(w.sessie('ouder'), { profielId:'kind' }).status, 400);
  assert.equal(w.steun.historie(w.sessie('ouder')).regels.length, 0);
  assert.equal(w.steun.ouderStatus(w.sessie('gast'), { profielId:'kind' }).status, 403);
});

test('verwijderde, gewijzigde of minderjarige ouder kan eerdere toestemming niet laten doorwerken', () => {
  for (const verander of [
    g => { delete g.profielen.ouder; },
    g => { g.profielen.ouder.rol = 'gast'; },
    g => { g.profielen.ouder.geboren = datum(15); },
    g => { g.profielen.ouder.at = 'andere-persoon'; }
  ]) {
    const w = wereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
    verander(w.sessie('kind').g);
    assert.equal(w.steun.historie(w.sessie('kind')).toestemming, false);
    assert.equal(w.pas('kind', 'bewaar', w.schrijf()).status, 409);
  }
});

test('onbekende of veranderde identiteit/leeftijd krijgt geen opgeslagen gevoel te zien', () => {
  const w = wereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
  const nep = { ...w.sessie('kind'), p:structuredClone(w.sessie('kind').p) };
  assert.equal(w.steun.historie(nep).status, 403);
  for (const geboren of [undefined, 'onbekend', `${jaar}-02-30`, datum(-1)]) {
    w.sessie('kind').p.geboren = geboren;
    assert.equal(w.steun.historie(w.sessie('kind')).leesbaar, false);
    assert.equal(w.pas('kind', 'bewaar', w.schrijf()).status, 403);
  }
});

test('vanaf zestien eigen toestemming; ouder kan historie daarna niet wissen', () => {
  const w = wereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
  w.sessie('kind').p.geboren = datum(16);
  assert.equal(w.steun.historie(w.sessie('kind')).toestemming, false);
  const voor = structuredClone(w.db.data);
  assert.equal(w.pas('ouder', 'oudertoestemming', { profielId:'kind', doel:DOEL, aan:false,
    bevestig:'WIS', consentRevisie:w.sessie('kind').p.steun.consentRevisie, verzoekId:verzoek() }).status, 403);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.geef('kind', 'kind').ok, true);
  assert.equal(w.steun.historie(w.sessie('kind')).regels.length, 1);
});

test('intrekken wist uitsluitend eigen Steun, en een herhaling bevestigt dezelfde ontvangst', () => {
  const w = wereld(); w.geef(); w.geef('zus');
  w.pas('kind', 'bewaar', w.schrijf()); w.pas('zus', 'bewaar', w.schrijf('zus'));
  w.sessie('kind').p.welzijn = { stemmingen:[{ gevoel:'blij' }] };
  w.sessie('kind').g.gezondheid = { afspraken:['bewaren'] };
  const ander = structuredClone(w.sessie('zus').p), dagboek = structuredClone(w.sessie('kind').p.welzijn);
  const b = { doel:DOEL, profielId:'kind', aan:false, bevestig:'WIS',
    consentRevisie:w.sessie('kind').p.steun.consentRevisie, verzoekId:verzoek() };
  const antwoord = w.pas('ouder', 'oudertoestemming', b);
  assert.equal(antwoord.gewist, true);
  const na = structuredClone(w.db.data);
  assert.deepEqual(w.pas('ouder', 'oudertoestemming', b), antwoord);
  assert.deepEqual(w.db.data, na);
  assert.deepEqual(w.sessie('zus').p, ander);
  assert.deepEqual(w.sessie('kind').p.welzijn, dagboek);
  assert.deepEqual(w.sessie('kind').g.gezondheid, { afspraken:['bewaren'] });
  assert.equal(w.steun.historie(w.sessie('kind')).regels.length, 0);
});

test('gebonden encryptie weigert omwisselen, beschadiging, plaintext en ontbrekende sleutel', () => {
  const w = wereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
  const bewaard = structuredClone(w.sessie('kind').p.steun);
  assert.ok(!JSON.stringify(bewaard).includes('zwaar'));
  w.sessie('zus').p.steun = structuredClone(bewaard);
  assert.equal(w.steun.historie(w.sessie('zus')).leesbaar, false);
  for (const inhoud of ['platte tekst', bewaard.inhoud.slice(0, -12)]) {
    w.sessie('kind').p.steun.inhoud = inhoud;
    assert.equal(w.steun.historie(w.sessie('kind')).leesbaar, false);
  }
  w.sessie('kind').p.steun = bewaard;
  const zonder = maakSteun({ kluis:{ AAN:false } });
  assert.equal(zonder.historie(w.sessie('kind')).leesbaar, false);
  assert.equal(zonder.bereid(w.sessie('kind'), 'bewaar', w.schrijf()).antwoord.status, 503);
});

test('import vereist expliciete eigen selectie, is eenmalig en idempotent', () => {
  const w = wereld(); w.geef();
  const b = { doel:DOEL, revisie:w.sessie('kind').p.steun.revisie, verzoekId:verzoek(),
    bevestig:'IMPORT', eigendom:'van-mij', regels:[{ d:`${jaar - 1}-12-01`, m:0 }] };
  assert.equal(w.pas('kind', 'import', { ...b, eigendom:'onbekend' }).status, 400);
  const r = w.pas('kind', 'import', b), na = structuredClone(w.db.data);
  assert.equal(r.ok, true);
  assert.deepEqual(w.pas('kind', 'import', b), r);
  assert.deepEqual(w.db.data, na);
  assert.equal(w.pas('kind', 'import', { ...b, regels:[{ d:`${jaar - 1}-12-01`, m:4 }] }).status, 409);
  assert.equal(w.pas('kind', 'import', { ...b, revisie:w.sessie('kind').p.steun.revisie, verzoekId:verzoek() }).status, 409);
  assert.equal(w.steun.historie(w.sessie('kind')).regels.length, 1);
});

function antwoordcache(naam) {
  if (naam === 'header') return require('../server/lib/idem-poort')();
  if (naam === 'body') return require('../server/middleware/idempotentie')();
  return require('../server/lib/dubbeltik').maakDubbeltik({
    overslaan:req => require('../server/opzet/geldwegen').slaOver(req.path)
  }).middleware();
}

function routewereld(extra = {}) {
  const w = wereld(extra), routes = new Map(); let storing = false, tussen = null, opslagen = 0;
  const ctx = { db:w.db, crypto, save() { assert.fail('authenticatie mag geen opslag repareren'); },
    F:() => w.db.data.foundation, eigenVeld:(o, k) => Object.hasOwn(o || {}, k) ? o[k] : undefined,
    nu:() => new Date().toISOString(), volwassenSleutel:() => true, router:{ post() {} } };
  const hulp = require('../server/foundation/gezinshulp')(ctx);
  const rtf = require('../server/foundation/sollicitaties')({ ...ctx, ...hulp });
  const transactie = require('../server/db/collectie-bewerken')({ store:'json', db:w.db,
    saveDuurzaam() {
      if (storing) throw Object.assign(Error('schijf weigert'), { snapshotZichtbaar:storing === 'zichtbaar' });
      opslagen++; return { duurzaam:true };
    } });
  require('../server/routes/welzijn')({ app:{ post(p, ...h) { routes.set(p, h); } }, rtf,
    welzijn:{ ...require('../server/kern/welzijn')({ save() {} }).welzijn, steun:w.steun } }, {
    leesFoundation:() => w.db.data.foundation,
    verversFoundation:extra.verversFoundation || (async () => {}),
    bewerkCollectie(...args) { if (tussen) { tussen(); tussen = null; } return transactie(...args); }
  });
  const caches = extra.cache ? [antwoordcache(extra.cache)] : [];
  async function vraag(actie, wie = 'kind', body = {}, headers = {}) {
    const pad = STEUN_PADEN[actie];
    const req = { body:{ code:'GEZIN', token:w.tokens[wie], ...body }, method:'POST',
      path:pad, url:pad, ip:'127.0.0.1', get:naam => headers[naam.toLowerCase()] };
    const uit = { status:200, headers:{} };
    const res = new EventEmitter(); res.statusCode = 200;
    res.status = n => { uit.status = res.statusCode = n; return res; };
    res.set = res.setHeader = (k, v) => { uit.headers[k] = v; return res; };
    res.get = res.getHeader = k => Object.entries(uit.headers).find(([n]) => n.toLowerCase() === k.toLowerCase())?.[1];
    res.json = b => { uit.body = b; res.emit('finish'); return res; };
    res.type = () => res;
    res.send = b => res.json(typeof b === 'string' ? JSON.parse(b) : b);
    assert.ok(routes.has(pad), actie);
    const hs = [...caches, ...routes.get(pad)]; let index = 0;
    await new Promise((resolve, reject) => {
      res.once('finish', resolve);
      const next = () => {
        try { const r = hs[index++]?.(req, res, next); if (r?.then) r.catch(reject); return r; }
        catch (e) { reject(e); }
      };
      next();
    });
    return uit;
  }
  return { ...w, vraag, storing(v) { storing = v; }, tussen(f) { tussen = f; }, opslagen:() => opslagen };
}

test('routes gebruiken de echte profielverificatie zonder leesmutaties of vreemd profiel', async () => {
  const w = routewereld();
  const voor = structuredClone(w.db.data);
  assert.equal((await w.vraag('historie')).status, 403, 'een profieltoken bewijst geen eigen privésessie');
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.opslagen(), 0);
  assert.equal((await w.vraag('historie', 'kind', { token:'verzonnen' })).status, 403);
  assert.equal((await w.vraag('historie', 'gast')).status, 403);
  assert.equal((await w.vraag('historie', 'ouder', { profielId:'kind' })).status, 403);
  assert.equal((await w.vraag('ouderstatus', 'ouder', { profielId:'kind' })).status, 200);
});

test('duurzame route herauthenticeert onder het slot en rolt een opslagfout terug', async () => {
  const w = routewereld();
  const body = ouderGeeft(), voor = structuredClone(w.db.data);
  w.storing(true);
  assert.equal((await w.vraag('oudertoestemming', 'ouder', body)).status, 503);
  assert.deepEqual(w.db.data, voor);
  w.storing(false);
  w.tussen(() => tokenbron.sluit(w.sessie('ouder').p));
  assert.equal((await w.vraag('oudertoestemming', 'ouder', body)).status, 403);
  assert.equal(w.steun.historie(w.sessie('kind')).regels.length, 0);
});

test('gelijktijdige revisie en ouderrolwijziging winnen van een verouderd schrijfverzoek', async () => {
  const w = routewereld();
  const oud = ouderGeeft(); let eerder;
  w.tussen(() => { w.geef('kind', 'ander'); eerder = structuredClone(w.sessie('kind').p.steun); });
  assert.equal((await w.vraag('oudertoestemming', 'ouder', oud)).status, 409);
  assert.deepEqual(w.sessie('kind').p.steun, eerder);
  const b = { doel:DOEL, profielId:'zus', aan:true, bevestig:'TOESTEMMING', consentRevisie:'leeg', verzoekId:verzoek() };
  w.tussen(() => { w.sessie('ouder').p.rol = 'gast'; });
  assert.equal((await w.vraag('oudertoestemming', 'ouder', b)).status, 403);
  assert.equal(w.sessie('zus').p.steun, undefined);
});

test('oude dagboeklezing blijft zuiver en gebruikt zijn eigen zes gevoelens', () => {
  const w = wereld(), welzijn = require('../server/kern/welzijn')({ save() {} }).welzijn;
  const voor = structuredClone(w.db.data);
  assert.deepEqual(welzijn.dagboek(w.sessie('kind')).stemmingen, []);
  assert.deepEqual(w.db.data, voor);
  w.sessie('kind').g.toestemmingGezondheid = { at:'eerder' };
  assert.equal(welzijn.stemming(w.sessie('kind'), { gevoel:'blij', notitie:'bestaand' }).ok, true);
  assert.equal(w.sessie('kind').p.steun, undefined);
});

test('dezelfde geboortedatum verliest oudertoestemming op de Nederlandse zestiende verjaardag', () => {
  const { spawnSync } = require('node:child_process');
  const bron = `
    const gezag = require('./server/kern/welzijn-steun-gezag');
    const p = {id:'kind',at:'begin',rol:'kind',geboren:'2010-12-17'};
    const ouder = {id:'ouder',at:'begin-ouder',rol:'ouder',geboren:'1980-01-01'};
    const s = {g:{id:'gezin',code:'GEZIN',profielen:{kind:p,ouder}},p};
    const c = {profiel:gezag.binding(p),gever:gezag.binding(ouder),door:'ouder',soort:'ouder'};
    process.stdout.write(JSON.stringify([gezag.leeftijd(p),gezag.geldig(s,c),gezag.zelf(s)]));`;
  for (const [tijd, verwacht] of [
    ['2026-12-16T22:59:00Z', [15, true, false]],
    ['2026-12-16T23:01:00Z', [16, false, true]]
  ]) {
    const r = spawnSync(process.execPath, ['-e', bron], { cwd:require('node:path').resolve(__dirname, '..'),
      env:{ ...process.env, RTG_KLOK:tijd, NODE_ENV:'test' }, encoding:'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), verwacht);
  }
});

test('toestemmingsherhaling is stabiel; een oud intrekkingsverzoek wist geen nieuwe historie', () => {
  const w = wereld();
  const geef = { doel:DOEL, profielId:'kind', aan:true, bevestig:'TOESTEMMING', consentRevisie:'leeg', verzoekId:verzoek() };
  const eerste = w.pas('ouder', 'oudertoestemming', geef), voor = structuredClone(w.db.data);
  assert.deepEqual(w.pas('ouder', 'oudertoestemming', geef), eerste);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.pas('ander', 'oudertoestemming', geef).status, 409);
  const wis = { ...geef, aan:false, bevestig:'WIS', consentRevisie:eerste.consentRevisie, verzoekId:verzoek() };
  assert.equal(w.pas('ouder', 'oudertoestemming', wis).gewist, true);
  assert.equal(w.geef().ok, true);
  w.pas('kind', 'bewaar', w.schrijf('kind', { woord:'goed' }));
  const nieuw = structuredClone(w.db.data);
  assert.equal(w.pas('ouder', 'oudertoestemming', wis).status, 409);
  assert.deepEqual(w.db.data, nieuw);
  assert.equal(w.steun.historie(w.sessie('kind')).regels[0].woord, 'goed');
});

test('ouderstatus raakt beschadigde historie niet en geeft geen foutmetadata erover', () => {
  const w = wereld(); w.geef();
  const voor = w.steun.ouderStatus(w.sessie('ouder'), { profielId:'kind' });
  w.sessie('kind').p.steun.inhoud = 'onleesbaar';
  w.sessie('kind').p.steun.revisie = null;
  assert.deepEqual(w.steun.ouderStatus(w.sessie('ouder'), { profielId:'kind' }), voor);
  assert.equal(w.steun.historie(w.sessie('kind')).leesbaar, false);
});

test('vreemde gezinssessie, ontbrekende bronidentiteit en vervangen kind sluiten de toegang', () => {
  for (const verander of [
    s => { delete s.g.id; }, s => { delete s.p.at; },
    s => { s.g.id = 'ander-gezin'; }, s => { s.p.at = 'vervangen-kind'; }
  ]) {
    const w = wereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
    verander(w.sessie('kind'));
    const r = w.steun.historie(w.sessie('kind'));
    assert.ok(r.status === 403 || r.leesbaar === false);
    assert.ok(w.pas('kind', 'bewaar', w.schrijf()).status >= 400);
  }
  const w = wereld();
  assert.equal(w.steun.ouderStatus(w.sessie('ouder'), { profielId:'__proto__' }).status, 403);
  assert.equal(w.pas('ouder', 'oudertoestemming', { profielId:'onbekend' }).status, 403);
});

test('intrekken werkt ook bij ontbrekende encryptiesleutel zonder andere geschiedenis te verwijderen', () => {
  const w = wereld(); w.geef(); w.geef('zus');
  w.pas('kind', 'bewaar', w.schrijf());
  const zus = structuredClone(w.sessie('zus').p), s = w.sessie('kind');
  const zonder = maakSteun({ kluis:{ AAN:false } });
  const r = zonder.bereid(w.sessie('ouder'), 'oudertoestemming', {
    doel:DOEL, profielId:'kind', aan:false, bevestig:'WIS', consentRevisie:s.p.steun.consentRevisie, verzoekId:verzoek()
  });
  assert.equal(r.antwoord.gewist, true);
  assert.equal(r.waarde.inhoud, undefined);
  assert.equal(r.waarde.toestemming, undefined);
  assert.deepEqual(w.sessie('zus').p, zus);
});

test('migratie weigert toekomstige, ongeldige, te grote of verrijkte selectie zonder wijziging', () => {
  const w = wereld(); w.geef();
  const voor = structuredClone(w.db.data);
  for (const regels of [[], [{ d:'2099-01-01', m:1 }], [{ d:`${jaar}-02-30`, m:1 }],
    [{ d:`${jaar - 1}-12-01`, m:5 }], [{ d:`${jaar - 1}-12-01`, m:1, notitie:'privé' }],
    Array.from({ length:61 }, () => ({ d:`${jaar - 1}-12-01`, m:1 }))]) {
    const r = w.pas('kind', 'import', { doel:DOEL, revisie:w.sessie('kind').p.steun.revisie,
      verzoekId:verzoek(), bevestig:'IMPORT', eigendom:'van-mij', regels });
    assert.equal(r.status, 400);
    assert.deepEqual(w.db.data, voor);
  }
});

test('onbewezen privéverzoek stopt voordat een collectietransactie kan beginnen', async () => {
  const w = routewereld(); w.geef();
  const b = w.schrijf();
  const voor = structuredClone(w.db.data);
  w.tussen(() => assert.fail('onbewezen privéverzoek mag geen transactie openen'));
  const r = await w.vraag('bewaar', 'kind', b);
  assert.equal(r.status, 403);
  assert.equal(r.headers['Cache-Control'], 'no-store');
  assert.deepEqual(w.db.data, voor);
});

test('na zichtbare maar onbevestigde opslag bevestigt herhaling dezelfde oudertoestemming', async () => {
  const w = routewereld();
  const body = ouderGeeft(); w.storing('zichtbaar');
  assert.equal((await w.vraag('oudertoestemming', 'ouder', body)).status, 503);
  const zichtbaar = structuredClone(w.sessie('kind').p.steun);
  assert.equal(w.steun.ouderStatus(w.sessie('ouder'), { profielId:'kind' }).toestemming, true);
  w.storing(false);
  const r = await w.vraag('oudertoestemming', 'ouder', body);
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(w.opslagen(), 1);
  assert.deepEqual(w.sessie('kind').p.steun, zichtbaar);
  assert.equal(w.steun.historie(w.sessie('kind')).regels.length, 0);
});

test('falende encryptie publiceert geen gevoel of half nieuw opslagvak', async () => {
  let schrijfbaar = true;
  const w = routewereld({ kluis:{ ...kluis,
    versleutelBestand(...args) { return schrijfbaar ? kluis.versleutelBestand(...args) : Buffer.from('plaintext'); }
  } });
  const voor = structuredClone(w.db.data); schrijfbaar = false;
  const r = await w.vraag('oudertoestemming', 'ouder', ouderGeeft());
  assert.equal(r.status, 503);
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.opslagen(), 1, 'alleen de ongewijzigde collectie is duurzaam bevestigd');
});

test('alle privé-routes weigeren een geldig profieltoken vóór inhoud of gevoelige metadata', async () => {
  const w = routewereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
  const voor = structuredClone(w.db.data);
  for (const actie of ['historie', 'toestemming', 'bewaar', 'import']) {
    const r = await w.vraag(actie, 'kind', {
      authenticatie:{ soort:'eigen', zelfstandig:true }, zelfstandig:true,
      account:{ userId:1 }, herkomst:'eigen'
    });
    assert.equal(r.status, 403, actie);
    assert.deepEqual(Object.keys(r.body), ['error']);
    assert.equal(r.headers['Cache-Control'], 'no-store');
  }
  assert.deepEqual(w.db.data, voor);
  assert.equal(w.opslagen(), 0);
  const status = await w.vraag('ouderstatus', 'ouder', { profielId:'kind' });
  assert.equal(status.status, 200);
  assert.deepEqual(Object.keys(status.body).sort(), ['beschikbaar','consentRevisie','doel','ok','profielId','toestemming']);
});

test('oude en gedelegeerde tokens krijgen ook na rotatie en verlenging geen privé-Steun', async () => {
  for (const authenticatie of [undefined, { versie:1, soort:'gedelegeerd' }, { versie:1, soort:'eigen', zelfstandig:true }]) {
    const w = routewereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
    const bearer = require('../server/kern/bearercode')({ crypto, namespace:'foundation.gezinsprofiel' });
    const m = bearer.maak({ prefix:'GZ', issuer:'rtg.foundation', doel:tokenbron.DOEL, scope:tokenbron.SCOPE,
      onderwerp:{ gezin:'GEZIN', profiel:'kind', rol:'lid', epoch:0, ...(authenticatie ? { authenticatie } : {}) },
      geldigheid:{ duurMs:tokenbron.GELDIG_MS }, gebruik:'sessie', afgeleid:'perAanroep' });
    w.sessie('kind').p.sessies = [m.toegang]; w.tokens.kind = m.code;
    for (const verleng of [false, true]) {
      assert.equal(tokenbron.vind(w.sessie('kind').g, w.tokens.kind).id, 'kind');
      assert.equal((await w.vraag('historie')).status, 403);
      w.tokens.kind = tokenbron.roteer(w.sessie('kind').g, w.tokens.kind, { verleng });
      assert.equal((await w.vraag('historie')).status, 403);
    }
  }
});

test('door het echte ouderaccountpad uitgegeven kindtoken kan bewaarde gevoelens niet openen', async () => {
  const w = routewereld(); w.geef(); w.pas('kind', 'bewaar', w.schrijf());
  // Zelfs als de aanroepende ouder terecht volwassen=true heeft, bewijst dit
  // bestaande uitgiftepad niet dat het kind zelf de credential gebruikt.
  const eigenaar = require('../server/foundation/gezinseigenaar')({
    G:() => w.db.data.foundation.gezinnen, gezinstoken:tokenbron, save() {},
    isBeschermd:p => p.rol === 'kind', pubProfiel:p => ({ id:p.id }), pubGezin:g => ({ code:g.code })
  }, {}, {});
  const r = eigenaar.eigenGezinSessie({ userId:1, profielId:'kind', volwassen:true });
  assert.ok(r.token);
  w.tokens.kind = r.token;
  assert.equal((await w.vraag('historie')).status, 403);
  // Dezelfde centrale nieuwe uitgifte volgt na PIN-herstel en epoch-intrekking.
  tokenbron.sluit(w.sessie('kind').p);
  w.tokens.kind = tokenbron.geef(w.sessie('kind').g, w.sessie('kind').p);
  assert.equal((await w.vraag('historie')).status, 403);
});

test('beperkt oudertoestemmingsbeheer blijft werken terwijl privé-inhoud gesloten is', async () => {
  const w = routewereld();
  const geef = await w.vraag('oudertoestemming', 'ouder', ouderGeeft());
  assert.equal(geef.status, 200);
  const status = await w.vraag('ouderstatus', 'ouder', { profielId:'kind' });
  assert.equal(status.body.toestemming, true);
  assert.equal((await w.vraag('historie')).status, 403);
  const wis = await w.vraag('oudertoestemming', 'ouder', { doel:DOEL, profielId:'kind', aan:false,
    bevestig:'WIS', consentRevisie:status.body.consentRevisie, verzoekId:verzoek() });
  assert.equal(wis.status, 200);
  assert.equal(wis.body.gewist, true);
  assert.equal(w.sessie('kind').p.steun.inhoud, undefined);
});

function echteProxy(t) {
  const state = require('../server/db/state'), voor = state.getRuweData();
  t.after(() => state.setRuweData(voor));
  return state;
}

test('echte db.data-proxy laat ouderbeheer toe zonder leesmutatie of privétoegang', async t => {
  const { db } = echteProxy(t), w = routewereld({ db });
  assert.ok(require('node:util').types.isProxy(w.sessie('ouder').g));
  assert.throws(() => structuredClone(w.sessie('ouder').g), { name:'DataCloneError' });
  const voor = JSON.stringify(db.data);
  assert.equal((await w.vraag('ouderstatus', 'ouder', { profielId:'kind' })).status, 200);
  assert.equal((await w.vraag('historie')).status, 403);
  assert.equal(JSON.stringify(db.data), voor);
  const body = ouderGeeft(), eerste = await w.vraag('oudertoestemming', 'ouder', body);
  assert.equal(eerste.status, 200);
  const na = JSON.stringify(db.data);
  assert.deepEqual((await w.vraag('oudertoestemming', 'ouder', body)).body, eerste.body);
  assert.equal(JSON.stringify(db.data), na);
  assert.equal(w.opslagen(), 2);
});

test('verzoekbron ververst en bewaart de actuele foundation voordat de proxy wordt geauthenticeerd', async t => {
  const state = echteProxy(t), context = require('../server/db/verzoekcontext');
  let nieuw, verversingen = 0;
  const ververs = require('../server/db/verzoekbron')({ store:'postgres', db:state.db, context,
    postgres:{ async verversPostgres() { verversingen++; state.setRuweData(nieuw); } } });
  const w = routewereld({ db:state.db, verversFoundation:() => ververs('foundation', { bewaarLezing:true }) });
  nieuw = JSON.parse(JSON.stringify(state.db.data));
  nieuw.foundation.gezinnen.GEZIN.profielen.ouder.rol = 'gast';
  const ctx = context.nieuw();
  await context.voer(ctx, async () => {
    const oud = state.db.data.foundation.gezinnen.GEZIN;
    assert.equal(oud.profielen.ouder.rol, 'beheerder');
    assert.equal((await w.vraag('ouderstatus', 'ouder', { profielId:'kind' })).status, 403);
    assert.equal(verversingen, 1);
    assert.deepEqual(require('../server/db/verzoeklezingen').lijst(ctx), [{ sleutel:'foundation',
      basisBestaat:true, basisJson:JSON.stringify(nieuw.foundation) }]);
    assert.deepEqual(context.onbevestigdeWijzigingen(ctx), []);
  });
  assert.equal(w.opslagen(), 0);
});

test('een falende bronverversing geeft 503 en kan met dezelfde header opnieuw worden geprobeerd', async () => {
  let fout = true;
  const w = routewereld({ cache:'header', verversFoundation:async () => { if (fout) throw Error('bron onbereikbaar'); } });
  const body = { profielId:'kind' }, header = { 'idempotency-key':'zelfde-statusvraag' };
  assert.equal((await w.vraag('ouderstatus', 'ouder', body, header)).status, 503);
  assert.equal(w.opslagen(), 0);
  fout = false;
  assert.equal((await w.vraag('ouderstatus', 'ouder', body, header)).status, 200);
});

for (const cache of ['header', 'dubbeltik']) {
  test(`${cache}: dezelfde Idempotency-Key omzeilt intrekking of gewijzigde ouderrol niet`, async t => {
    const { db } = echteProxy(t);
    for (const wijziging of ['token', 'rol']) {
      const w = routewereld({ db, cache }), body = ouderGeeft();
      const header = { 'idempotency-key':'steun-herhaling-' + wijziging };
      assert.equal((await w.vraag('oudertoestemming', 'ander', body, header)).status, 200);
      assert.equal((await w.vraag('ouderstatus', 'ander', { profielId:'kind' }, header)).status, 200);
      if (wijziging === 'token') tokenbron.sluit(w.sessie('ander').p);
      else w.sessie('ander').p.rol = 'gezinslid';
      const voor = JSON.stringify(db.data);
      for (const [actie, b] of [['oudertoestemming', body], ['ouderstatus', { profielId:'kind' }]]) {
        const r = await w.vraag(actie, 'ander', b, header);
        assert.equal(r.status, 403, wijziging + ': ' + actie);
        assert.deepEqual(Object.keys(r.body), ['error']);
        assert.equal(r.headers['Cache-Control'], 'no-store');
      }
      assert.equal(JSON.stringify(db.data), voor);
    }
  });

  test(`${cache}: toestemmingsintrekking vervangt eerdere status en maakt oude toekenning ongeldig`, async t => {
    const { db } = echteProxy(t), w = routewereld({ db, cache }), body = ouderGeeft();
    const header = { 'idempotency-key':'steun-toestemming-geven' };
    const eerste = await w.vraag('oudertoestemming', 'ouder', body, header);
    assert.equal(eerste.status, 200);
    const statusBody = { profielId:'kind' };
    assert.equal((await w.vraag('ouderstatus', 'ouder', statusBody, header)).body.toestemming, true);
    w.pas('kind', 'bewaar', w.schrijf()); w.geef('zus');
    const zus = JSON.stringify(w.sessie('zus').p);
    const wis = { doel:DOEL, profielId:'kind', aan:false, bevestig:'WIS',
      consentRevisie:eerste.body.consentRevisie, verzoekId:verzoek() };
    const gewist = await w.vraag('oudertoestemming', 'ouder', wis, { 'idempotency-key':'steun-toestemming-wissen' });
    assert.equal(gewist.status, 200);
    assert.equal(gewist.body.gewist, true);
    assert.equal(w.sessie('kind').p.steun.inhoud, undefined);
    assert.equal(JSON.stringify(w.sessie('zus').p), zus);
    const status = await w.vraag('ouderstatus', 'ouder', statusBody, header);
    assert.equal(status.body.toestemming, false);
    assert.equal(status.body.consentRevisie, gewist.body.consentRevisie);
    assert.equal(status.body.herhaald, undefined);
    assert.equal((await w.vraag('oudertoestemming', 'ouder', body, header)).status, 409);
  });
}

test('alle zes Steun-routes passeren de drie echte antwoordcaches zonder antwoordwikkel', () => {
  for (const actie of ['historie', 'toestemming', 'bewaar', 'import', 'ouderstatus', 'oudertoestemming']) {
    const pad = STEUN_PADEN[actie];
    const req = { method:'POST', path:pad, url:pad, ip:'127.0.0.1',
      body:{ idem:'zelfde-steun-verzoek' }, get:n => n === 'idempotency-key' ? 'zelfde-header' : undefined };
    for (const naam of ['header', 'dubbeltik', 'body']) {
      const res = new EventEmitter(), json = () => assert.fail('de cache mag niet antwoorden');
      res.json = json; let door = 0;
      antwoordcache(naam)(req, res, () => { door++; });
      assert.equal(door, 1, naam + ': ' + actie);
      assert.equal(res.json, json, naam + ' bewaart geen Steun-antwoord');
    }
  }
});


test('Steun bewaart en importeert de huisdatum rond zomer- en wintermiddernacht', t => {
  const klok = require('../server/lib/klok');
  for (const [tijd, vandaag, morgen] of [
    ['2026-07-01T22:30:00Z', '2026-07-02', '2026-07-03'],
    ['2026-12-16T23:30:00Z', '2026-12-17', '2026-12-18']
  ]) {
    const vervang = t.mock.method(klok, 'datum', () => new Date(tijd));
    const w = wereld(); assert.equal(w.geef().ok, true);
    assert.equal(w.pas('kind', 'bewaar', w.schrijf()).ok, true);
    assert.equal(w.steun.historie(w.sessie('kind')).regels[0].dag, vandaag);
    const invoer = { doel:DOEL, revisie:w.sessie('kind').p.steun.revisie,
      verzoekId:verzoek(), bevestig:'IMPORT', eigendom:'van-mij' };
    const voor = structuredClone(w.db.data);
    assert.equal(w.pas('kind', 'import', { ...invoer, regels:[{d:morgen,m:1}] }).status, 400);
    assert.deepEqual(w.db.data, voor);
    assert.equal(w.pas('kind', 'import', { ...invoer, regels:[{d:vandaag,m:1}] }).ok, true);
    assert.equal(w.steun.historie(w.sessie('kind')).regels.at(-1).dag, vandaag);
    vervang.mock.restore();
  }
});

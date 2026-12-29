/* WAT LIVE BINNENKOMT, STAAT OOK BEWAARD (server/mail-na-commit.js bij de les, de gezinschat en het belkanaal).

   Op PostgreSQL ligt een verzoek pas vast nadat de route antwoordde, en tot dan kan het botsen en opnieuw lopen. De drie
   live-kanalen schreven meteen: een leerling zag een opgave twee keer, waarvan er een niet bestond, en inleveren daarop gaf
   404. Dit draait de ECHTE routes op een echte HTTP-server met de echte opslaglaag; alleen de databaseverbinding, de
   sessie en het ticket van gezin en school zijn nagespeeld (./lib/verzoekdeur.js). Een botsing dwingen we af.

   Na elke proef gaat er een laatste bericht achteraan. Komt dat binnen, dan was alles ervoor er ook al: zo wacht geen
   toets op de klok om te zien dat er NIETS kwam. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { opzet, save, state } = require('./lib/verzoekdeur');
const web = require('../server/web');
const herkans = require('../server/db/herkans');
const { eigenVeld } = require('../server/kern/util');
const sessiestroom = require('../server/kern/sessiestroom');

const basisCtx = () => ({ save, eigenVeld, crypto, nu: () => new Date().toISOString(), rid: n => crypto.randomBytes(n).toString('hex'),
  schoon: (v, n) => String(v == null ? '' : v).slice(0, n), encS: x => x, decS: x => x,
  teVaak: () => false, misluktePoging() {}, goedePoging() {}, ipVan: () => 'proef' });

/* De routes hangen waar ze in het echt hangen; alleen onder /api krijgt een verzoek een nieuwe ronde. */
const BIJ = '/api/foundation';
function onder(app) { const router = web.Router(); app.use(herkans.terugpunt); app.use(BIJ, router); return router; }

/* De verbinding van de ander: elk blok dat binnenkomt, en wachten tot er een langskomt die past. */
async function luister(t, url) {
  const stop = new AbortController(), r = await fetch(url, { signal: stop.signal });
  assert.equal(r.status, 200, 'het live-kanaal opent');
  t.after(() => stop.abort());
  const lezer = r.body.getReader(), dec = new TextDecoder(), gezien = [];
  let rest = '';
  const verder = async () => {
    const { done, value } = await lezer.read();
    assert.ok(!done, 'het kanaal bleef open');
    rest += dec.decode(value, { stream: true });
    for (let i; (i = rest.indexOf('\n\n')) >= 0; rest = rest.slice(i + 2)) {
      const m = /^event: (\w+)\ndata: (.*)$/s.exec(rest.slice(0, i));
      if (m) gezien.push({ event: m[1], ...JSON.parse(m[2]) });
    }
  };
  await verder();
  return async past => { while (!gezien.some(past)) await verder(); return gezien; };
}
/* De eerstvolgende vastlegging (of elke, met `altijd`) botst. */
function botst(w, altijd) {
  let n = 0;
  w.motor.code = 'PG_REQUEST_CONFLICT';
  w.motor.faal = () => { n++; return altijd || n === 1; };
  return () => { w.motor.faal = null; return n; };
}

const LEERLING = 'leerling', JUF = 'juf';
async function klas(t) {
  let dicht = false;
  t.after(() => { dicht = true; });
  const w = await opzet(t, { foundation: { lessen: {} } }, (app, stap) => {
    const leeg = { lessen: {} }, F = () => (!dicht ? state.db.data.foundation : leeg);   // een verbinding gaat soms pas na de proef dicht
    const ctx = { ...basisCtx(), router: onder(app), F, db: state.db, bewerkCollectie: stap, SYSTEM: '', DEMO: '', TIPS: [], anthropic: null,
      G: () => ({ FAM: {} }), profielVan: () => ({ id: 'p' }) };
    require('../server/foundation/onderwijs')(ctx);
    // een les maken vraagt een account; dat staat hier buiten de proef
    const toegang = require('../server/foundation/onderwijs/toegang')({ db: state.db, crypto, bewerkCollectie: stap });
    app.post('/proef/les', async (_req, res) => {
      const uit = await toegang.nieuweLes({});
      F().lessen[uit.lesId] = { id: uit.lesId, v: 2, vak: 'Rekenen', docentNaam: JUF, bord: { strokes: [] }, leerlingen: {}, opgaven: [], agenda: [], at: 'nu' };
      save(); res.json(uit);
    });
  });
  const les = (await w.post('/proef/les')).body;
  const kind = (await w.post(BIJ + '/les/join', { lescode: les.lescode, naam: LEERLING, gezinCode: 'FAM', gezinToken: 'x' })).body;
  const kijk = async token => {
    const { body } = await w.post(BIJ + '/les/stroomticket', { code: les.lesId, token });
    return luister(t, w.adres + BIJ + '/les/' + les.lesId + '/stream?ticket=' + encodeURIComponent(body.ticket));
  };
  const opgave = tekst => w.post(BIJ + '/opgave', { code: les.lesId, token: les.token, tekst });
  return { w, les, kind, kijk, opgave, opgaven: () => w.bewaard('foundation').lessen[les.lesId].opgaven };
}

test('de les: een opgave die botst en opnieuw loopt, ziet een leerling een keer, en die bestaat', async t => {
  const k = await klas(t), tot = await k.kijk(k.kind.token);
  const klaar = botst(k.w);
  assert.equal((await k.opgave('Som een')).status, 200);
  assert.equal(klaar(), 2, 'de eerste ronde botste, de tweede legde vast');
  await k.opgave('Som twee');
  const gezien = (await tot(b => b.tekst === 'Som twee')).filter(b => b.event === 'opgave');
  assert.deepEqual(gezien.map(o => [o.id, o.tekst]), k.opgaven().map(o => [o.id, o.tekst]));
  assert.equal((await k.w.post(BIJ + '/opgave/inleveren', { code: k.les.lesId, token: k.kind.token, opgaveId: gezien[0].id, antwoord: '4' })).status, 200);
});

test('de les: een opgave die niet bewaard wordt, ziet niemand', async t => {
  const k = await klas(t), tot = await k.kijk(k.kind.token);
  const klaar = botst(k.w, true);
  assert.equal((await k.opgave('Bestaat niet')).status, 409);
  klaar();
  await k.opgave('Bestaat wel');
  const gezien = await tot(b => b.tekst === 'Bestaat wel');
  assert.deepEqual(gezien.filter(b => b.event === 'opgave').map(o => o.tekst), ['Bestaat wel']);
});

test('de les: wie de stroom opent hoort meteen wie er is; dat wacht nergens op', async t => {
  const k = await klas(t), tot = await k.kijk(k.les.token);
  const [een] = await tot(b => b.event === 'presentie');
  assert.deepEqual(een.leerlingen.map(l => [l.naam, l.online]), [[LEERLING, false]]);
  const kind = await k.kijk(k.kind.token);
  const later = await tot(b => b.event === 'presentie' && b.leerlingen[0].online);
  assert.ok(later.length >= 2);
  await k.opgave('Som');
  assert.deepEqual((await kind(b => b.tekst === 'Som')).map(b => b.event), ['opgave'], 'wie er in de klas zitten ziet alleen de begeleider');
});

async function gezin(t) {
  const MA = { id: 'ma', naam: 'Ma', rol: 'ouder' }, BO = { id: 'bo', naam: 'Bo', rol: 'kind' };
  const w = await opzet(t, { foundation: { gezinnen: { FAM: { code: 'FAM', naam: 'Fam', profielen: { ma: MA, bo: BO }, chats: {} } } } }, app => {
    const g = () => state.db.data.foundation.gezinnen.FAM;
    require('../server/foundation/berichten')({ ...basisCtx(), router: onder(app), sessieVan: () => ({ g: g(), p: g().profielen.ma }),
      gezinsstroom: { open: async () => ({ ok: true, g: g(), p: g().profielen.bo, leeft: () => true }) } });
  });
  return { w, tot: await luister(t, w.adres + BIJ + '/gezin/FAM/kanaal?ticket=x'), zeg: tekst => w.post(BIJ + '/gezin/chat', { naar: 'bo', tekst }),
    chats: () => Object.values(w.bewaard('foundation').gezinnen.FAM.chats).flat() };
}

test('de gezinschat: een bericht dat botst en opnieuw loopt, komt een keer binnen', async t => {
  const f = await gezin(t), klaar = botst(f.w);
  assert.equal((await f.zeg('Eten!')).status, 200);
  assert.equal(klaar(), 2);
  await f.zeg('Kom je?');
  const gezien = await f.tot(b => b.tekst === 'Kom je?');
  assert.deepEqual(gezien.map(b => [b.id, b.tekst]), f.chats().map(m => [m.id, m.tekst]));
  assert.equal(gezien.length, 2);
});

test('de gezinschat: een bericht dat niet bewaard wordt, komt bij niemand binnen', async t => {
  const f = await gezin(t), klaar = botst(f.w, true);
  assert.equal((await f.zeg('Weg')).status, 409);
  klaar();
  await f.zeg('Blijft');
  assert.deepEqual((await f.tot(b => b.tekst === 'Blijft')).map(b => b.tekst), ['Blijft']);
});

test('het belkanaal: de bel gaat een keer, en de beller hoort meteen of er iemand is', async t => {
  const oud = sessiestroom.actief;
  sessiestroom.actief = () => ({ soorten: () => ['schoolbel'], open: async () => ({ ok: true, token: 'juf' }) });
  t.after(() => { sessiestroom.actief = oud; });
  const KLAS = { code: 'KLAS', token: 'juf', leraar: 'Juf', leerlingen: [{ gezinCode: 'FAM' }], gebeld: 0 };
  const FAM = { code: 'FAM', profielen: { ma: { naam: 'Ma', rol: 'ouder' } } };
  const w = await opzet(t, { school: { klassen: { KLAS } } }, app => {
    const K = () => state.db.data.school.klassen;
    // een bel bewaart zelf niets; hier schrijft er iets mee, want zonder schrijven is er niets om op te botsen
    const router = onder(app);
    router.use((req, _res, door) => { if (req.path.endsWith('/school/bel')) { K().KLAS.gebeld++; save(); } door(); });
    require('../server/school/bellen')({ ...basisCtx(), router, K, S: () => ({}), G: () => ({ FAM }), profielVan: () => FAM.profielen.ma,
      gezinSessie: () => ({ g: FAM, p: FAM.profielen.ma, beheerder: true }) });
  });
  const bel = kind => w.post(BIJ + '/school/bel', { klasCode: 'KLAS', naar: 'leraar', kind });
  assert.deepEqual((await bel('ring')).body, { ok: true, bezorgd: 0 }, 'er luistert nog niemand');
  const tot = await luister(t, w.adres + BIJ + '/school/belkanaal?klasCode=KLAS&ticket=x'), klaar = botst(w);
  assert.deepEqual((await bel('ring')).body, { ok: true, bezorgd: 1 });
  assert.equal(klaar(), 2);
  await bel('hangup');
  assert.deepEqual((await tot(b => b.kind === 'hangup')).map(b => b.kind), ['ring', 'hangup']);
  assert.equal(w.bewaard('school').klassen.KLAS.gebeld, 3);
});

/* HET GEHEUGEN VAN DE SERVER BIJ EEN VERZOEK DAT NIET DOORGAAT (server/db/terugdraaien.js).

   Uit de opslag is zo'n verzoek vanzelf weg. Een wachttijd, een tarief op de gedeelde tabel, een gesprek dat een vraag verder
   is of een foto op de schijf niet. Hier loopt elk van die plekken door een echte HTTP-server met de echte opslaglaag; alleen de
   databaseverbinding is nagespeeld (./lib/verzoekdeur.js). De database wijst de vastlegging af, en dan telt wat er nog staat:
   ZONDER tweede kans bij het volgende verzoek van dezelfde klant, en MET tweede kans (./tweede-kans.test.js) meteen. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), crypto = require('node:crypto');
process.env.RTG_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-terugdraaien-huis-'));   // voor de modules laden: de accounts horen in een eigen map
const { opzet, save, state, context } = require('./lib/verzoekdeur');
const herkans = require('../server/db/herkans');
const { alsNietVast, bijNieuweRonde, houdRij, zetVolgend, pasAlsVast } = require('../server/db/terugdraaien');

const db = state.db;
const botst = (w, keer = 1) => { w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => keer-- > 0; };
const niet = reden => herkans.stand().niet[reden] || 0;
test.after(() => fs.rmSync(process.env.RTG_DATA_DIR, { recursive: true, force: true }));
const mapje = t => { const m = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-terugdraaien-')); t.after(() => fs.rmSync(m, { recursive: true, force: true })); return m; };
/* Een wereld met een route die `doe(body)` uitvoert en vastlegt. `nee: true` in de invoer is een weigering van de route. */
const wereld = (t, basis, doe, { kans = false } = {}) => opzet(t, { boek: [], ...basis }, (app, stap) => {
  if (kans) app.use(herkans.terugpunt);
  app.post('/api/doe', async (req, res) => {
    const uit = await doe(req.body, stap);
    if (req.body.nee) return res.status(400).json({ error: 'Zo kan het niet.' });
    db.data.boek.push({ ja: 1 }); save();
    return res.status((uit && uit.status) || 200).json(uit === undefined ? {} : uit);
  });
});

test('een wachttijd telt pas als er iets is vastgelegd', async t => {
  const stempels = new Map([['oud', 1]]);
  const w = await wereld(t, {}, ({ wie, tik }) => { const eerst = stempels.get(wie) || 0; if (!zetVolgend(stempels, wie, tik)) throw new Error('geen verzoek'); return { eerst }; });
  assert.equal((await w.post('/api/doe', { wie: 'lid', tik: 5, nee: true })).status, 400);
  assert.equal(stempels.has('lid'), false, 'geweigerd: geen wachttijd');
  botst(w);
  assert.equal((await w.post('/api/doe', { wie: 'oud', tik: 6 })).status, 409);
  assert.equal(stempels.get('oud'), 1, 'gebotst: de vorige wachttijd staat er weer');
  assert.equal((await w.post('/api/doe', { wie: 'lid', tik: 7 })).status, 200);
  assert.equal(stempels.get('lid'), 7, 'vastgelegd: dan telt hij');
  assert.equal(zetVolgend(stempels, 'los', 8), false); assert.equal(stempels.get('los'), 8, 'buiten een verzoek geldt hij meteen');
});

/* Een code voor eenmalig gebruik, met een teller van foute pogingen. Hij woont alleen in het geheugen van de server. */
function codekluis() {
  const codes = new Map([['lid', { code: '1234', fout: 0 }]]);
  return { codes, probeer({ wie, code }) {
    houdRij(codes, wie); houdRij(codes, wie);
    const r = codes.get(wie);
    if (!r) return { status: 401, weg: true };
    if (r.code !== code) { r.fout++; return { status: 401, fout: r.fout }; }
    codes.delete(wie); return { ok: true };
  } };
}

test('een eenmalige code: een foute poging blijft tellen, en alleen een nieuwe ronde krijgt terug wat de vorige had', async t => {
  const k = codekluis(), w = await wereld(t, {}, k.probeer, { kans: true });
  assert.deepEqual((await w.post('/api/doe', { wie: 'lid', code: 'fout' })).body, { status: 401, fout: 1 });
  assert.deepEqual(k.codes.get('lid'), { code: '1234', fout: 1 }, 'een weigering draait de teller niet terug');
  botst(w);
  assert.deepEqual((await w.post('/api/doe', { wie: 'lid', code: '1234' })).body, { ok: true }, 'gebotst, en in de nieuwe ronde was de code er weer');
  assert.equal(k.codes.has('lid'), false, 'en nu is hij op');
  assert.equal(w.bewaard('boek').length, 1);
});

test('zonder nieuwe ronde blijft een eenmalige code op, ook na een botsing', async t => {
  const k = codekluis(), w = await wereld(t, {}, k.probeer);
  botst(w);
  assert.equal((await w.post('/api/doe', { wie: 'lid', code: '1234' })).status, 409);
  assert.equal(k.codes.has('lid'), false);
});

for (const [wat, doe] of [['een verse code op dezelfde plek', codes => codes.set('lid', { code: '9999', fout: 0 })],
  ['een stap verder in dezelfde rij', codes => { codes.get('lid').fout = 3; }]])
  test('kwam een ander intussen aan dezelfde rij, dan geldt die en begint er geen nieuwe ronde: ' + wat, async t => {
    const k = codekluis(); k.codes.get('lid').code = 'anders';
    const w = await wereld(t, {}, body => { const uit = k.probeer(body); return { ok: true, uit }; }, { kans: true });
    w.motor.code = 'PG_REQUEST_CONFLICT'; w.motor.faal = () => { doe(k.codes); return true; };
    const voor = niet('geheugen'), r = await w.post('/api/doe', { wie: 'lid', code: '1234' });
    assert.deepEqual([r.status, r.body.reden, niet('geheugen') - voor], [409, 'opslag-botsing', 1]);
    const na = new Map([['lid', { code: 'anders', fout: 1 }]]); doe(na);
    assert.deepEqual(k.codes, na, 'wat de ander neerzette staat er nog');
  });

test('een upload is pas op als de post er staat', async t => {
  const uploads = new Map([['u1', { src: 'foto', regels: [] }]]);
  const w = await wereld(t, {}, () => { houdRij(uploads, 'u1', { volgt: true }); uploads.delete('u1'); });
  assert.equal((await w.post('/api/doe', { nee: true })).status, 400);
  assert.deepEqual([...uploads], [['u1', { src: 'foto', regels: [] }]], 'geweigerd: hij kan opnieuw');
  assert.equal((await w.post('/api/doe')).status, 200);
  assert.equal(uploads.size, 0);
});

test('wat niet terug te draaien is, gebeurt een keer en pas als het vaststaat', async t => {
  const weg = [];
  const w = await wereld(t, {}, ({ wat }) => pasAlsVast(() => weg.push([wat, w.bewaard('boek').length, context.huidige()])), { kans: true });
  assert.equal((await w.post('/api/doe', { wat: 'geweigerd', nee: true })).status, 400);
  botst(w, Infinity);
  assert.equal((await w.post('/api/doe', { wat: 'gebotst' })).status, 409);
  assert.deepEqual(weg, []);
  botst(w);
  assert.equal((await w.post('/api/doe', { wat: 'goed' })).status, 200);
  assert.deepEqual(weg, [['goed', 1, null]], 'een keer, na de vastlegging en buiten het verzoek');
  pasAlsVast(() => weg.push('los')); assert.equal(weg.at(-1), 'los', 'buiten een verzoek meteen');
});

test('wat voor het terugpunt gebeurde draait een keer: een telling blijft staan, en volgt er al geheugen, dan komt er geen nieuwe ronde', async t => {
  let teller = 0, ronde = 0;
  const w = await opzet(t, { boek: [] }, app => {
    app.use((req, res, next) => { teller++; bijNieuweRonde(() => { teller--; }); if (req.body.volgt) alsNietVast(() => { teller = -99; }); next(); });
    app.use(herkans.terugpunt);
    app.post('/api/doe', (req, res) => { ronde++; teller++; bijNieuweRonde(() => { teller--; }); db.data.boek.push({ ronde }); save(); res.json({ ronde }); });
  });
  botst(w);
  assert.deepEqual((await w.post('/api/doe', {})).body, { ronde: 2 });
  assert.equal(teller, 2, 'de laag ervoor een keer, de route een keer');
  const voor = niet('al-begonnen'); botst(w); ronde = 0;
  assert.equal((await w.post('/api/doe', { volgt: true })).status, 409);
  assert.deepEqual([ronde, niet('al-begonnen') - voor, teller], [1, 1, -99]);
});

/* ---- DE GEDEELDE TABELLEN: geheugen van dit proces, opgebouwd uit wat er is opgeslagen. ---- */
const jaargang = (land, wijzigingen, geldigVanaf, id) => ({ id, land, geldigVanaf, wijzigingen, opgenomenOp: geldigVanaf + 'T08:00:00.000Z', stand: 'goedgekeurd' });

function tarieven(dag) {
  const LANDEN = { NL: { naam: 'Nederland', uurloonMin: 14, tarieven: { eten: 9, standaard: 21 } } }, klok = { dag };
  const { regelwacht } = require('../server/kern/fiscaal/regelwacht')({ db, save, LANDEN, peiljaar: 2026, nu: () => klok.dag + 'T09:00:00.000Z' });
  return { LANDEN, klok, regelwacht, eten: () => LANDEN.NL.tarieven.eten };
}

for (const kans of [false, true])
  test('een tarief van het kantoor staat op de gedeelde tabel als het is opgeslagen' + (kans ? ', ook als het in een nieuwe ronde lukt' : ', en gaat er anders weer af'), async t => {
    let u;
    const w = await wereld(t, {}, ({ eten }) => u.regelwacht.pasToe({ landen: { NL: { tarieven: { eten } } } }, 'kantoor', 'v' + eten), { kans });
    u = tarieven('2026-12-01');
    botst(w);
    const r = await w.post('/api/doe', { eten: 11 });
    if (kans) assert.deepEqual([r.status, r.body.landen], [200, 1]);
    else {
      assert.equal(r.status, 409); assert.equal(u.eten(), 9, 'niet opgeslagen, dus ook niet op de tabel');
      const nog = await w.post('/api/doe', { eten: 11 });
      assert.deepEqual([nog.status, nog.body.landen], [200, 1], 'de tweede keer verandert er echt iets');
    }
    assert.equal(u.eten(), 11);
    assert.deepEqual(w.bewaard('fiscaalJaargangen').NL.map(j => j.wijzigingen), [{ tarieven: { eten: 11 } }]);
  });

test('een tarief van een andere server, en een tarief waarvan de dag er is, komen zonder herstart op de tabel', async t => {
  let u;
  const w = await wereld(t, {}, () => {});
  u = tarieven('2026-12-31');
  const { volg } = u.regelwacht.jaargangen;
  assert.equal(volg(), true); assert.equal(volg(), false, 'er veranderde niets: dan ook geen werk');
  assert.equal(w.bewaard('fiscaalJaargangen'), undefined); assert.equal(w.data().fiscaalJaargangen, undefined, 'kijken legt niets aan');
  await w.zet(d => { d.fiscaalJaargangen = { NL: [jaargang('NL', { tarieven: { eten: 10 } }, '2026-12-01', 'a'), jaargang('NL', { uurloonMin: 15 }, '2027-01-01', 'b')] }; });
  assert.equal(volg(), true); assert.deepEqual([u.eten(), u.LANDEN.NL.uurloonMin], [10, 14]);
  u.klok.dag = '2027-01-01';
  assert.equal(volg(), true); assert.equal(u.LANDEN.NL.uurloonMin, 15, 'op 1 januari gaat hij vanzelf in');
  await w.zet(d => { d.fiscaalJaargangen = {}; });
  assert.equal(volg(), true); assert.deepEqual([u.eten(), u.LANDEN.NL.uurloonMin], [9, 14], 'en wat weg is gaat er ook weer af');
});

test('een rechtsvorm die niet werd opgeslagen staat ook niet in het register, en die van een andere server wel', async t => {
  const RV = require('../server/kern/onderneming/rechtsvorm'), eerst = JSON.parse(JSON.stringify(RV.RECHTSVORMEN));
  t.after(() => { for (const id of Object.keys(RV.RECHTSVORMEN)) delete RV.RECHTSVORMEN[id]; Object.assign(RV.RECHTSVORMEN, eerst); });
  const lda = { land: 'PT', label: 'Lda', rechtspersoon: true, oprichting: ['Akte bij de notaris'] };
  let wacht;
  const w = await wereld(t, {}, ({ vormen }) => wacht.pasToe({ rechtsvormen: vormen }, 'kantoor', 'v1'));
  wacht = require('../server/kern/onderneming/rechtsvormwacht')({ db, save }).rechtsvormwacht;
  const vormen = { bv: { label: 'B.V. nieuw', verboden: ['bestuur'] }, 'pt-lda': lda };
  botst(w);
  assert.equal((await w.post('/api/doe', { vormen })).status, 409);
  assert.deepEqual(RV.RECHTSVORMEN, eerst, 'alles staat weer zoals het was');
  assert.equal((await w.post('/api/doe', { vormen })).body.vormen, 2, 'de tweede keer verandert er echt iets');
  assert.deepEqual([RV.RECHTSVORMEN.bv.label, RV.RECHTSVORMEN['pt-lda'].label], ['B.V. nieuw', 'Lda']);
  assert.ok(RV.RECHTSVORMEN.bv.verboden.includes('bestuur'));
  await w.zet(d => { d.rechtsvormRegels.wijzigingen.vof = { label: 'Firma', rechtspersoon: true }; d.rechtsvormRegels.at = '2026-12-29T10:00:00.000Z'; });
  assert.equal(wacht.volg(), true); assert.equal(wacht.volg(), false);
  assert.deepEqual([RV.RECHTSVORMEN.vof.label, RV.RECHTSVORMEN.vof.rechtspersoon], ['Firma', eerst.vof.rechtspersoon], 'de grendels gelden ook hier');
  assert.equal(RV.RECHTSVORMEN.bv.label, 'B.V. nieuw');
});

test('de hoogste belastingschijf telt ook nadat de tabel is opgeslagen en teruggelezen', async t => {
  const { ZZP } = require('../server/kern/fiscaal/landen'), eerst = structuredClone(ZZP.NL);
  t.after(() => { ZZP.NL = eerst; });
  let zzp;
  const w = await wereld(t, {}, () => zzp.pasToe({ landen: { NL: { schijven: [[40000, 0.3], [null, 0.5]] } } }, 'kantoor', 'v1'));
  zzp = require('../server/kern/fiscaal/zzpwacht')({ db, save, peiljaar: 2026, nu: () => '2026-12-01T09:00:00.000Z' }).zzpwacht;
  const schijf = () => zzp.bereken('NL', 100000, { urencriterium: false }).posten.find(p => /schijven/.test(p.label)).bedrag;
  assert.equal((await w.post('/api/doe')).status, 200);
  const vers = schijf();
  assert.ok(vers > 30000, 'er valt inkomen in de hoogste schijf: ' + vers);
  assert.deepEqual(w.bewaard('fiscaalZzpJaargangen').NL[0].wijzigingen.schijven.at(-1), [null, 0.5], 'JSON kent geen oneindig');
  await w.zet(d => { d.fiscaalZzpJaargangen = w.bewaard('fiscaalZzpJaargangen'); });
  zzp.herstel();
  assert.equal(schijf(), vers, 'na een herstart hetzelfde bedrag');
});

/* ---- BESTANDEN: de rij en de bytes gaan samen, en de bytes als laatste. ---- */
const PNG = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');

test('een foto gaat pas van de schijf als de rij weg is, en een nieuwe ronde laat er geen dubbel achter', async t => {
  const dir = mapje(t), media = require('../server/media').maakMedia({ dir, env: {} });
  const op = () => { try { return fs.readdirSync(path.join(dir, 'media')).length; } catch (e) { return 0; } };
  const w = await wereld(t, {}, async ({ weg, nu }) => (weg ? void media.verwijder(weg, { nu }) : { ref: await media.bewaar(PNG) }), { kans: true });
  botst(w);
  const { body: { ref } } = await w.post('/api/doe', {});
  assert.deepEqual([op(), await media.bestaat(ref)], [1, true], 'de foto van de eerste ronde is opgeruimd');
  botst(w, Infinity);
  assert.equal((await w.post('/api/doe', { weg: ref })).status, 409); assert.equal(op(), 1, 'de rij staat er nog, dus de foto ook');
  botst(w, 0);
  assert.equal((await w.post('/api/doe', { weg: ref })).status, 200); assert.equal(op(), 0);
  const los = await media.bewaar(PNG);
  assert.equal((await w.post('/api/doe', { weg: los, nu: true, nee: true })).status, 400); assert.equal(op(), 0, 'een bestand zonder rij wacht nergens op');
});

/* Drie eigenaars van bestanden, elk met hun eigen weg naar de schijf. */
const eigenaars = {
  'een document uit de prullenbak': ({ dir }) => {
    const kluis = require('../server/kern/bestanden').maakBestanden({ db, dir, crypto, store: 'postgres', schoon: s => s, save, bijeen: async f => f(),
      inBundel: () => false, bewerkCollectie: async (k, f) => f(db.data[k]), keyVanCodenaam: async key => ({ key }), codenaamVan: k => k, sseToCustomer() {} });
    for (const naam of ['a.bin', 'b.bin']) { fs.mkdirSync(path.join(dir, 'bestanden'), { recursive: true }); fs.writeFileSync(path.join(dir, 'bestanden', naam), 'x'); }
    return { op: () => fs.readdirSync(path.join(dir, 'bestanden')).length, was: 2, doe: () => kluis.bestandenWis('lid', 'b1'),
      basis: { bestanden: { 'lid:lid': { mappen: [], items: [{ id: 'b1', weg: '2026-12-01', ref: 'a.bin', versies: [{ ref: 'b.bin' }] }] } } } };
  },
  'een video uit het theater': ({ dir }) => {
    const theater = require('../server/kern/theater').maakTheater({ db, save, crypto, schoon: s => s, codenaamVan: k => k, notify() {}, sseToOffice() {}, sseToCustomer() {}, mediaDir: dir, findSupplier: () => null });
    fs.writeFileSync(path.join(dir, 'v1.webm'), 'x');
    return { op: () => fs.readdirSync(dir).filter(n => n.endsWith('.webm')).length, was: 1, doe: () => theater.theaterVerwijder('lid', 'v1'),
      basis: { theaterVideos: [{ id: 'v1', key: 'lid', ext: 'webm', kanaalId: 'k1', klaar: true }], theaterReacties: {}, theaterKanalen: [] } };
  },
  'een geweigerde app-versie': () => {
    const schijf = new Set(['app/abc']);
    const besluit = require('../server/kern/appstore/besluit')({ S: () => db.data.appstore, save, nu: () => '2026-12-29T09:00:00.000Z', boek() {}, norm: s => s,
      uitgever: () => ({ status: 'toegelaten' }), opslag: { weg: (s, h) => schijf.delete(s + '/' + h) }, app: () => null, versie: id => db.data.appstore.versies[id], publiekV: v => ({ id: v.id }) });
    return { op: () => schijf.size, was: 1, doe: () => besluit.besluit({ versieId: 'v1', besluit: 'geweigerd', reden: 'De app opent niet.', door: 'Keurder', doorKey: 'user-2' }),
      basis: { appstore: { versies: { v1: { id: 'v1', sleutel: 'app', hash: 'abc', org: 'maker', inzender: { id: 'user-1', naam: 'Maker' }, status: 'wacht-op-mens', manifest: { versie: '1' } } }, apps: {}, uitgevers: {} } } };
  }
};
for (const [naam, maak] of Object.entries(eigenaars))
  test('de bytes gaan pas weg als het vaststaat: ' + naam, async t => {
    let e; const dir = mapje(t), klaar = maak({ dir });
    const w = await wereld(t, klaar.basis, () => e.doe());
    e = klaar;
    botst(w);
    assert.equal((await w.post('/api/doe')).status, 409); assert.equal(e.op(), e.was, 'gebotst: alles staat er nog');
    const r = await w.post('/api/doe');
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(e.op(), 0);
  });

/* ---- EENMALIG OPRUIMEN: "klaar" is pas klaar als het vaststaat. ---- */
const ruimers = {
  'de oude ticketcodes': ({ stap }) => { const k = require('../server/kern/tickettoegang')({ db, save, bewerkCollectie: stap, crypto, oudeRijen: () => db.data });
    return { doe: () => ({ n: k.ruimLegacy() }), oud: () => db.data.boekingen[0].code }; },
  'de oude vervoerbewijzen': ({ stap }) => { const k = require('../server/kern/mobiliteit/kaarttoegang')({ crypto, nu: () => '2026-12-29T09:00:00.000Z', save, bewerkCollectie: stap, KAART_PRODUCTEN: {},
    opslag: { bak: n => db.data[n] } }); return { doe: () => ({ n: k.kaartLegacyRuim() }), oud: () => db.data.mobKaartjes[0].code }; },
  'de oude bezorgcodes': () => { const k = require('../server/kern/modebezorg/winkel')({ db, save, crypto, lijst: () => db.data.modeBezorg, KLAAR: {}, KETEN: [], schoon: s => s, getal: n => n });
    return { doe: () => ({ n: k.mijnBezorgingen('lid') && db.data.modeBezorg.filter(b => !('bezorgcode' in b)).length }), oud: () => db.data.modeBezorg[0].bezorgcode }; }
};
for (const [naam, maak] of Object.entries(ruimers))
  test('na een botsing wordt er opnieuw opgeruimd: ' + naam, async t => {
    let r;
    const w = await wereld(t, { boekingen: [{ kind: 'ticket', code: 'ABC' }], posSales: {}, mobKaartjes: [{ id: 'k1', code: 'ABC' }], mobReizen: [], modeBezorg: [{ id: 'm1', bezorgcode: '1234' }] },
      (body, stap) => { r = r || maak({ stap }); return r.doe(); });
    botst(w);
    assert.equal((await w.post('/api/doe')).status, 409); assert.ok(r.oud(), 'de oude code staat er nog');
    assert.deepEqual((await w.post('/api/doe')).body, { n: 1 }); assert.equal(r.oud(), undefined);
  });

/* ---- WAT EEN VERZOEK ZELF OPMAAKTE ---- */
test('een inlogbewijs dat een vorige ronde introk, mag hetzelfde verzoek nog een keer tonen, en een ander niet', async t => {
  const accounts = require('../server/accounts'); accounts.init();
  const u = await accounts.createUser({ email: 'ronde@voorbeeld.test', password: 'geheim12', tier: 'rtg', realName: 'Proef Ronde', phone: '+31611117755' });
  const bewijs = accounts.issueActionToken(u.id, 'inlog2', 60000), zag = [];
  let ander = null;
  const w = await wereld(t, {}, async ({ kijk }) => {
    const wie = accounts.verifyActionToken(bewijs, 'inlog2'); zag.push(!!wie);
    if (!wie) return { status: 401 };
    if (kijk) return {};
    await accounts.trekInActie(bewijs, 'inlog2');
    zag.push('daarna ' + !!accounts.verifyActionToken(bewijs, 'inlog2'));
    return {};
  }, { kans: true });
  w.motor.code = 'PG_REQUEST_CONFLICT';
  let keer = 1;
  w.motor.faal = () => { if (keer-- <= 0) return false; ander = context.zonder(() => w.post('/api/doe', { kijk: true })); return true; };
  assert.equal((await w.post('/api/doe', {})).status, 200, 'de nieuwe ronde kwam gewoon binnen');
  assert.equal((await ander).status, 401, 'wie intussen met hetzelfde bewijs kwam, niet');
  assert.deepEqual(zag.filter(x => x !== false), [true, 'daarna false', true, 'daarna false'], 'binnen een ronde is het na gebruik meteen op');
  assert.equal((await w.post('/api/doe', {})).status, 401, 'en daarna werkt het voor niemand meer');
});

test('een voorstel intrekken of klaarzetten gebeurt een keer, ook als het verzoek opnieuw begint', async t => {
  const g = require('../server/kern/stuur/goedkeuring')({ crypto }), lid = { session: { key: 'lid' } };
  const w = await wereld(t, {}, ({ doe }) => (doe === 'maak' ? { id: g.maak(lid, '/api/iets', { a: 1 }, 'lid').id } : g.trekEnige(lid, 'lid')), { kans: true });
  botst(w);
  assert.ok((await w.post('/api/doe', { doe: 'maak' })).body.id);
  assert.equal(g.mijne(lid, 'lid').length, 1, 'twee rondes, een voorstel');
  botst(w);
  const r = await w.post('/api/doe', { doe: 'trek' });
  assert.deepEqual([r.status, r.body.aantal, g.aantal()], [200, 1, 0]);
  for (let i = 0; i < 8; i++) { g.maak(lid, '/api/nr/' + i, {}, 'lid'); g.mijne(lid, 'lid').at(-1).gemaakt -= 80 - i; }
  botst(w);
  assert.equal((await w.post('/api/doe', { doe: 'maak' })).status, 200);
  assert.deepEqual(g.mijne(lid, 'lid').map(x => x.pad), [1, 2, 3, 4, 5, 6, 7].map(i => '/api/nr/' + i).concat('/api/iets'), 'er ging er een uit om plaats te maken, niet twee');
});

/* ---- VIER LOSSE STEMPELS ---- */
test('een alarm dat niet werd vastgelegd houdt het volgende alarm aan de eigenaar niet tegen', async t => {
  const naar = []; let bord;
  const w = await wereld(t, { techniek: {} }, () => { bord = bord || require('../server/beveiliging')({ db, save, notifyOwner: m => naar.push(m.body) }); bord.meld('proef', 'kritiek', 'de kluis is open', { bron: 'een' }); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 409); assert.equal(naar.length, 1);
  assert.equal((await w.post('/api/doe')).status, 200); assert.equal(naar.length, 2, 'dit alarm gaat wel weg');
  assert.equal((await w.post('/api/doe')).status, 200); assert.equal(naar.length, 2, 'en nu geldt de rem');
});

test('na een botsing mag een melding onderweg, een por en een vraag aan de organisatie gewoon nog een keer', async t => {
  const flits = require('../server/kern/flits').maakFlits({ db, save, crypto, haversine: () => 0, ghostSimuleer: () => [] });
  const tenant = { org: 'org', contract: {} }, quotum = require('../server/kern/tenant/quotum')({ pot: x => x.contract, lees: x => x.contract, grenzenVan: () => ({ apiPerUur: 100 }), haal: () => tenant, save });
  quotum.hangEigenCommit(async () => {});
  const w = await wereld(t, { flitsMeldingen: [] }, () => ({ status: (flits.flitsMeld || flits.meld)('lid', 'Blauwe Reiger', { soort: 'file', lat: 38.9, lng: 1.4, land: 'ES' }).status }));
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 409);
  assert.equal((await w.post('/api/doe')).status, 200, 'geen "rustig aan" op een melding die er niet staat');
  assert.equal((await w.post('/api/doe')).status, 429, 'nu wel');
  const q = await wereld(t, {}, () => quotum.tel('org'), { kans: true });
  botst(q);
  assert.equal((await q.post('/api/doe')).body.gebruikt, 1);
  assert.equal(quotum.verbruikt(tenant), 1, 'twee rondes, een verzoek');
});

test('de schaduwmotor hoort alleen wat er geboekt is', async t => {
  const hoort = [], saldi = () => db.data.saldi;
  const pay = require('../server/kern/pay/boeking')({ saldi, saldoVan: x => saldi()[x] || 0, grootboek: () => db.data.rijen, payBoekingenVoegToe: r => db.data.rijen.push(r), save,
    id: p => p + '1', schoon: s => s, nu: () => 'nu', waardePoort: () => null, betalingenUit: false, geldModus: 'js', schaduw: { spiegel: r => hoort.push(r.centen) }, MIN_CENTEN: 1, MAX_CENTEN: 1e6 });
  const w = await wereld(t, { saldi: { a: 500 }, rijen: [] }, () => { pay.boek({ van: 'a', naar: 'b', centen: 100, soort: 'proef' }); });
  botst(w);
  assert.equal((await w.post('/api/doe')).status, 409); assert.deepEqual(hoort, []);
  assert.equal((await w.post('/api/doe')).status, 200); assert.deepEqual(hoort, [100]);
});

/* ---- DE BIJZAAK VAN EEN VERZOEK (server/kern/eigentransactie.js): vandaag gezien, en van pas veranderd. ---- */
test('"vandaag gezien" komt na het verzoek, en een pasovergang staat er precies als de pas er staat', async t => {
  let gezien, passen, faalt = false;
  const w = await wereld(t, { lidPas: {} }, ({ wie }, stap) => {
    const bewerkCollectie = (naam, doe) => (faalt ? Promise.reject(new Error('proef')) : stap(naam, doe));
    gezien = gezien || require('../server/kern/aanwezigheid')({ db, save, bewerkCollectie, nu: () => Date.parse('2026-12-29T09:00:00Z') });
    passen = passen || require('../server/kern/pasgeschiedenis')({ db, save, bewerkCollectie });
    gezien.raakAanwezig(wie);
    if (passen.noteerPasOvergang({ codenaam: wie, van: null, naar: 'rtg', bron: 'aanmaak' })) db.data.lidPas[wie] = 'rtg';
  });
  const { wachtOpWaarde } = require('./helper');
  for (const [hoe, invoer, status] of [['geweigerd', { nee: true }, 400], ['gebotst', {}, 409]]) {
    if (status === 409) botst(w);
    assert.equal((await w.post('/api/doe', { wie: 'Reiger', ...invoer })).status, status);
    assert.deepEqual([w.bewaard('pasOvergangen'), w.bewaard('laatstActief'), w.bewaard('lidPas')], [undefined, undefined, {}], hoe);
  }
  faalt = true;
  assert.equal((await w.post('/api/doe', { wie: 'Reiger' })).status, 200, 'de bijzaak laat het verzoek niet vallen');
  assert.deepEqual([Object.keys(w.bewaard('pasOvergangen')), w.bewaard('lidPas')], [['Reiger'], { Reiger: 'rtg' }], 'de overgang staat er samen met de pas');
  assert.equal(w.bewaard('laatstActief'), undefined);
  faalt = false;
  assert.equal((await w.post('/api/doe', { wie: 'Reiger' })).status, 200);
  await wachtOpWaarde(() => w.bewaard('laatstActief'), { wat: 'het volgende verzoek schrijft hem alsnog op' });
  assert.deepEqual(w.bewaard('laatstActief'), { Reiger: [{ dag: '2026-12-29' }] });
});

test('buiten een verzoek schrijft de bijzaak meteen, ook terwijl de opslag zichzelf herstelt', () => {
  const log = [], schrijf = require('../server/kern/eigentransactie')({ naam: 'bak', eigen: {}, save() {}, bewerkCollectie: (n, doe) => { const k = {}; doe(k); log.push(k); } });
  context.beginAchtergrond();
  try { schrijf(k => { k.ja = 1; }); schrijf.mee(k => { k.ook = 1; }); } finally { context.annuleerAchtergrond(); }
  assert.deepEqual(log, [{ ja: 1 }, { ook: 1 }]);
});

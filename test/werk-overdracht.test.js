'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const B = require('../server/bedrijf/overdracht-bron'), beeld = require('../server/bedrijf/overdracht-beeld');
const maak = require('../server/bedrijf/overdracht-mutatie'), beleid = require('../server/bedrijf/rollen-beleid');
const vandaag = '2026-12-12';
function fixture() {
  const lid = (id, naam, rol = 'directie') => ({ id, naam, status: 'actief', rollen: [{ id: rol }] });
  const w = { code: 'A', leden: { a: lid('a', 'Ondernemer'), b: lid('b', 'Vervanger'), c: lid('c', 'Ander') },
    taken: { t: { id: 't', titel: 'Opdracht uitvoeren', wieId: 'a', wie: 'Ondernemer', kolom: 'te doen', deadline: '2026-12-15', wachtOp: [] } },
    kennis: { k: { id: 'k', titel: 'Uitvoering', tekst: 'Controleer de afspraak', versie: 1, geldigTot: '2027-12-31', recht: null } } };
  const g = id => ({ w, l: w.leden[id], rechten: beleid.rechtenVan(w.leden[id], vandaag) });
  let nummer = 0;
  const m = maak({ rid: () => 'o' + ++nummer, nu: () => vandaag + 'T12:00:00Z', dag: () => vandaag });
  const b = handeling => ({ taakId: 't', handeling, overdrachtId: w.taken.t.overdracht?.id, bron: B.bron(w, w.taken.t),
    versie: w.taken.t.overdrachtVersie || 0, confirmationDigest: B.bevestiging(w, w.taken.t, handeling), toelichting: 'Afspraak en instructie beproefd', akkoord: true, capaciteit: true, getest: true,
    van: vandaag, tot: '2027-01-08', naarId: 'b', artikelId: 'k' });
  return { w, g, m, b, stel: () => m.wijzig(g('a'), b('voorstellen')), neem: () => m.wijzig(g('b'), b('aannemen')) };
}
test('vier weken afwezig: echte taak, persoonlijke acceptatie, audit en bewuste teruggave', () => {
  const f = fixture(), rollen = JSON.stringify(f.w.leden);
  assert.equal(f.stel().ok, true); assert.equal(f.w.taken.t.wieId, 'a');
  assert.equal(f.m.wijzig(f.g('a'), f.b('aannemen')).status, 403);
  assert.equal(f.m.wijzig(f.g('b'), { ...f.b('aannemen'), getest: false }).status, 400);
  assert.equal(f.neem().ok, true); assert.equal(f.w.taken.t.wieId, 'b');
  assert.equal(JSON.stringify(f.w.leden), rollen, 'geen autoriteit toekennen');
  let d = beeld(f.g('a'), { lidId: 'a' }, vandaag); assert.equal(d.telling.open, 1); assert.equal(d.telling.afgedekt, 1);
  assert.equal(f.m.wijzig(f.g('b'), f.b('teruggeven')).ok, true); assert.equal(f.w.taken.t.wieId, 'a');
  assert.equal(f.w.taken.t.overdracht, null); assert.equal(f.w.taken.t.overdrachtHistorie.length, 3);
  assert.ok(f.w.gebeurtenissen.some(x => x.eventType === 'taak.wieId' && x.actor === 'b'));
  // wie de taak terugkrijgt, leest wat de vervanger schreef; de instructie zelf blijft bij het recht op het artikel
  const leest = () => { const b = beeld(f.g('a'), { lidId: 'a' }, vandaag);
    return [...b.taken, ...b.overdrachten].find(t => t.id === 't').historie.map(h => [h.stand, h.doorNaam, !!h.toelichting]); };
  const namen = f.w.leden;
  assert.deepEqual(leest(), [['voorgesteld', namen.a.naam, true], ['actief', namen.b.naam, true], ['teruggegeven', namen.b.naam, true]]);
  f.w.kennis.k.recht = 'geld'; namen.a.rollen = [{ id: 'projectleider' }, { id: 'hr' }];
  assert.deepEqual(leest().map(h => h[2]), [false, true, true]);
});
test('rollen worden elke dag getoetst, inclusief een gat tussen tijdelijke rollen', () => {
  const f = fixture(); f.w.leden.b.rollen = [{ id: 'directie', tot: '2026-12-20' }, { id: 'directie', van: '2026-12-22' }];
  assert.match(f.stel().error, /2026-12-21/); assert.equal(f.w.taken.t.overdracht, undefined);
  f.w.leden.b.rollen = [{ id: 'directie' }, { id: 'auditor', van: '2026-12-21', tot: '2026-12-21' }];
  assert.match(f.stel().error, /alleen lezen/);
});
test('bronwijziging en vervallen instructie blokkeren acceptatie zonder eigendomswijziging', () => {
  for (const verander of [f => { f.w.taken.t.deadline = '2026-12-16'; }, f => { f.w.kennis.k.vervallen = true; },
    f => { f.w.kennis.k.tekst = 'Nieuwe instructie'; }, f => { f.w.leden.a.rollen = [{ id: 'projectleider' }]; }]) {
    const f = fixture(); assert.equal(f.stel().ok, true); verander(f);
    assert.equal(f.neem().status, 409); assert.equal(f.w.taken.t.wieId, 'a');
  }
});
test('dubbelzinnige naam blijft onzeker tot een mens de persoons-id expliciet koppelt', () => {
  const f = fixture(); delete f.w.taken.t.wieId; f.w.leden.c.naam = 'Ondernemer';
  const voor = JSON.stringify(f.w); const d = beeld(f.g('a'), {}, vandaag);
  assert.equal(d.telling.open, 0); assert.equal(d.telling.onzekerOpNaam, 1); assert.equal(JSON.stringify(f.w), voor);
  assert.equal(f.stel().status, 409);
  assert.equal(f.m.wijzig(f.g('a'), { ...f.b('koppelen'), vanId: 'a' }).ok, true);
  assert.equal(f.w.taken.t.wieId, 'a'); assert.equal(f.stel().ok, true);
});
test('afhankelijke ketens, geen datum, later werk en geannuleerde taken worden onderscheiden', () => {
  const f = fixture(); Object.assign(f.w.taken, {
    u: { id: 'u', kolom: 'te doen', wachtOp: ['t'], wieId: 'c' }, v: { id: 'v', kolom: 'te doen', wachtOp: ['u'], wieId: 'c' },
    n: { id: 'n', kolom: 'te doen', wieId: 'a' }, later: { id: 'later', kolom: 'te doen', wieId: 'a', deadline: '2027-02-01' },
    weg: { id: 'weg', kolom: 'te doen', wieId: 'a', geannuleerd: true } });
  const d = beeld(f.g('a'), {}, vandaag);
  assert.equal(d.telling.open, 2); assert.equal(d.telling.zonderDatum, 1); assert.equal(d.telling.later, 1); assert.equal(d.telling.afhankelijk, 2);
});
test('intrekking van vervangersrechten blijft zichtbaar; hercontrole kan een gewijzigde bron opnieuw bevestigen', () => {
  const f = fixture(); f.stel(); f.neem(); f.w.taken.t.omschrijving = 'Nadere werkwijze';
  assert.equal(beeld(f.g('a'), {}, vandaag).telling.afgedekt, 0);
  assert.equal(f.m.wijzig(f.g('b'), f.b('herbevestigen')).ok, true);
  assert.equal(beeld(f.g('a'), {}, vandaag).telling.afgedekt, 1);
  f.w.leden.b.rollen = [{ id: 'medewerker' }]; assert.equal(beeld(f.g('a'), {}, vandaag).telling.afgedekt, 0);
});
test('teruggave overschrijft geen andere uitvoerder en heractiveert geen vertrokken lid', () => {
  const f = fixture(); f.stel(); f.neem(); f.w.leden.a.status = 'uit dienst';
  assert.equal(f.m.wijzig(f.g('b'), f.b('teruggeven')).status, 409);
  f.w.leden.a.status = 'actief'; f.w.taken.t.wieId = 'c';
  assert.equal(f.m.wijzig(f.g('b'), f.b('teruggeven')).status, 409);
  f.w.taken.t.kolom = 'klaar'; assert.equal(f.m.wijzig(f.g('b'), f.b('afronden')).ok, true);
  assert.equal(f.w.taken.t.wieId, 'c');
});
test('kennisafscherming, externe taken en ontbrekende houdbaarheid blijven harde grenzen', () => {
  const f = fixture(); f.w.kennis.k.recht = 'mens.gevoelig';
  assert.equal(f.stel().status, 403);
  delete f.w.kennis.k.recht; delete f.w.kennis.k.geldigTot; assert.equal(f.stel().status, 409);
  f.w.kennis.k.geldigTot = '2027-12-31'; f.w.taken.t.externeAfspraak = { stand: 'bevestigd' }; assert.equal(f.stel().status, 409);
});
test('leden zonder personeelsrechten zien geen afwezigheidsdossier van iemand anders', () => {
  const f = fixture(); f.w.leden.b.rollen = [{ id: 'projectleider' }];
  assert.equal(beeld(f.g('b'), { lidId: 'a' }, vandaag).status, 403);
  const d = beeld(f.g('b'), {}, vandaag); assert.deepEqual(d.leden, []); assert.deepEqual(d.artikelen, []);
});
test('paginering laat tellingen op de volledige selectie staan', () => {
  const f = fixture(); for (let i = 0; i < 31; i++) f.w.taken['t' + i] = { ...f.w.taken.t, id: 't' + i };
  const d = beeld(f.g('a'), { offset: 25 }, vandaag); assert.equal(d.pagina.totaal, 32); assert.equal(d.taken.length, 7);
  assert.equal(B.venster({ van: '2026-02-30', tot: '2027-01-01' }).status, 400);
  assert.deepEqual(B.toegang(f.w.leden.b, ['project'], { van: '9999-12-31', tot: '9999-12-31' }, vandaag), []);
  assert.match(B.toegang(f.w.leden.b, ['project'], { van: 'onbekend', tot: vandaag }, vandaag)[0], /niet geldig/);
});
/* akkoord, capaciteit en getest tellen alleen als eigen veld van de invoer
   (bedrijf/overdracht-mutatie.js). Hangt een ervan ERBIJ aan Object.prototype,
   als gewoon veld of als getter, dan is dat geen bevestiging: 400, er komt geen
   overdracht en de taak houdt haar uitvoerder. Een eigen 'ja' geeft hetzelfde;
   eigen bevestigingen met true nemen de overdracht daarna wel aan. */
test('een akkoord, capaciteit of getest die ERBIJ hangt aan Object.prototype bevestigt geen overdracht', () => {
  const zonder = (b, veld) => { const k = { ...b }; delete k[veld]; return k; };
  for (const vorm of [{ value: true, writable: true, enumerable: true }, { get: () => true }]) {
    const f = fixture();
    const erbij = (veld, doe) => { Object.defineProperty(Object.prototype, veld, { configurable: true, ...vorm });
      try { return doe(); } finally { delete Object.prototype[veld]; } };
    assert.equal(erbij('akkoord', () => f.m.wijzig(f.g('a'), zonder(f.b('voorstellen'), 'akkoord'))).status, 400);
    assert.equal(f.m.wijzig(f.g('a'), { ...f.b('voorstellen'), akkoord: 'ja' }).status, 400);
    assert.equal(f.w.taken.t.overdracht, undefined, 'geen overdracht voorgesteld');
    assert.equal(f.stel().ok, true);
    for (const veld of ['capaciteit', 'getest']) {
      assert.equal(erbij(veld, () => f.m.wijzig(f.g('b'), zonder(f.b('aannemen'), veld))).status, 400, veld);
      assert.equal(f.m.wijzig(f.g('b'), { ...f.b('aannemen'), [veld]: 'ja' }).status, 400, veld);
      assert.deepEqual([f.w.taken.t.wieId, f.w.taken.t.overdracht.stand], ['a', 'voorgesteld'], veld + ': niet aangenomen');
    }
    assert.equal(f.neem().ok, true);
  }
});
/* Een body die ERBIJ hangt aan Object.prototype, als gewoon veld of als
   getter, met eigen bevestigingen (akkoord, capaciteit en getest: true), bij
   een verzoek zonder eigen body: de route overdracht/wijzig
   (bedrijf/overdracht-routes.js) stelt geen overdracht voor en neemt er geen
   aan (404), en de taak houdt haar uitvoerder. Dezelfde body als eigen veld
   doet beide wel. Zonder server: de echte route met een nagebootste app en
   poort. */
test('een body die ERBIJ hangt aan Object.prototype stelt via de route geen overdracht voor en neemt er geen aan', async () => {
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const f = fixture(), paden = new Map(); let wie = 'a', nummer = 0;
    require('../server/bedrijf/overdracht-routes')({ app: { post: (pad, fn) => paden.set(pad, fn) }, kern: { bijeen: async fn => fn() }, werkPoort: () => f.g(wie),
      praktijk: { wijzig: (_g, _soort, _b, doe) => doe() }, rid: () => 'r' + ++nummer, nu: () => vandaag + 'T12:00:00Z', dag: () => vandaag });
    const roep = async req => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get('/api/bedrijf/overdracht/wijzig')(req, res); return status; };
    const erbij = async body => { Object.defineProperty(Object.prototype, 'body', { configurable: true, ...vorm(body) });
      try { return await roep({}); } finally { delete Object.prototype.body; } };
    assert.deepEqual([await erbij(f.b('voorstellen')), f.w.taken.t.overdracht], [404, undefined], 'geen overdracht voorgesteld');
    assert.deepEqual([await roep({ body: f.b('voorstellen') }), f.w.taken.t.overdracht.stand], [200, 'voorgesteld']);
    wie = 'b';
    assert.deepEqual([await erbij(f.b('aannemen')), f.w.taken.t.wieId, f.w.taken.t.overdracht.stand], [404, 'a', 'voorgesteld'], 'niet aangenomen');
    assert.deepEqual([await roep({ body: f.b('aannemen') }), f.w.taken.t.wieId, f.w.taken.t.overdracht.stand], [200, 'b', 'actief']);
  }
});
/* Tweede geval, de samengestelde vorm: een hele body ERBIJ (met eigen
   akkoord, capaciteit en getest: true) plus de losse velden taakId, handeling
   en idem ERBIJ, alle vier als gewoon veld of alle vier als getter, bij een
   verzoek zonder eigen body. De route overdracht/wijzig stelt geen overdracht
   voor (400) en de taak houdt haar uitvoerder; dezelfde body als eigen veld
   stelt haar wel voor. Zonder server: de echte route en de echte
   praktijk.wijzig (bedrijf/praktijk.js), met een nagebootste app en poort. */
test('een body die ERBIJ hangt plus taakId, handeling en idem die ERBIJ hangen stellen via de route geen overdracht voor', async () => {
  const crypto = require('node:crypto');
  for (const vorm of [v => ({ value: v, writable: true, enumerable: true }), v => ({ get: () => v })]) {
    const f = fixture(), paden = new Map(); let nummer = 0;
    const basis = { app: { post: (pad, ...fn) => paden.set(pad, fn.at(-1)) }, kern: { auth() {}, bijeen: async fn => fn() }, werkPoort: () => f.g('a'), crypto,
      db: { data: { werkruimtes: {} } }, save() {}, log() {}, rechtenVan: () => f.g('a').rechten, W: () => ({}), regelStand: () => ({ mag: false, ontbreekt: [] }),
      rid: () => 'r' + ++nummer, nu: () => vandaag + 'T12:00:00Z', dag: () => vandaag };
    require('../server/bedrijf/overdracht-routes')({ ...basis, praktijk: require('../server/bedrijf/praktijk')(basis).praktijk });
    const roep = async req => { let status = 200; const res = { set() {}, status(n) { status = n; return this; }, json() { return this; } };
      await paden.get('/api/bedrijf/overdracht/wijzig')(req, res); return status; };
    const body = { ...f.b('voorstellen'), idem: crypto.randomUUID() }, erbij = { body, taakId: 't', handeling: 'voorstellen', idem: body.idem };
    for (const [k, v] of Object.entries(erbij)) Object.defineProperty(Object.prototype, k, { configurable: true, ...vorm(v) });
    let status;
    try { status = await roep({}); } finally { for (const k of Object.keys(erbij)) delete Object.prototype[k]; }
    assert.deepEqual([status, f.w.taken.t.overdracht, f.w.taken.t.wieId], [400, undefined, 'a'], 'geen overdracht voorgesteld');
    assert.deepEqual([await roep({ body: { ...body, idem: crypto.randomUUID() } }), f.w.taken.t.overdracht.stand], [200, 'voorgesteld']);
  }
});

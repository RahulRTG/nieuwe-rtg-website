/* De startcheck: waar begin je als je nergens staat ingeschreven of lang weg was.

   - in weinig vragen op de goede plek, ook voor een volwassene die niets meer weet;
   - een startpunt is nooit bewijs en komt niet bij de behaalde doelen;
   - er wordt nooit iets overgeslagen wat iemand niet liet zien of wat er niet onder ligt;
   - tussendoor staat er niet of een antwoord goed was, en een dubbele tik telt niet;
   - beide deuren: het lid en het kind.
   Draai los: node --test test/startcheck.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { maakOnderwijs } = require('../server/kern/onderwijs');
const { maakLeerstof, DOELEN } = require('../server/kern/leerstof');
const { pad } = require('../server/kern/leerstof-fabric');
const { gekend, vakLijn, beginDoel, MAX_STAPPEN } = require('../server/kern/leerstof-startpunt');
const { startServer, stop } = require('./helper');

function wereld(fase) {
  const db = { data: {} }, save = () => {};
  const onderwijs = maakOnderwijs({ db, save }), leerstof = maakLeerstof({ db, save, onderwijs });
  onderwijs.inschrijf('k', { fase });
  return { db, onderwijs, leerstof };
}
/* Iemand die precies `kan` kent en de rest eerlijk niet weet. */
function doorloop(w, vak, kan) {
  let r = w.leerstof.leerstofPeilStart('k', { vak }), vragen = 0;
  assert.ok(r.ok, r.error);
  while (!r.klaar) {
    assert.ok(!('goed' in r) && !('juisteAntwoord' in r) && !JSON.stringify(r).includes('"a":'), 'de check verklapt een antwoord');
    assert.ok(r.stap <= MAX_STAPPEN); assert.ok(++vragen <= MAX_STAPPEN * 2, 'de check houdt niet op');
    const s = w.db.data.leerstofSessies['lid:k'];
    r = w.leerstof.leerstofPeilAntwoord('k', { nr: r.nr, antwoord: kan.has(s.doel) ? s.vragen[0].a : '' });
    assert.ok(r.ok, r.error);
  }
  return Object.assign(r, { vragen });
}
const totGroep = (g) => new Set(Object.values(DOELEN).filter(d => d.groep != null && d.groep <= g).map(d => d.id));

test('de check komt uit op iets wat iemand nog niet kan en waar hij klaar voor is', () => {
  for (const vak of ['rekenen', 'taal']) for (let g = 0; g <= 8; g++) {
    const w = wereld('havo'), kan = totGroep(g), r = doorloop(w, vak, kan);
    const pas = w.onderwijs.mijn('k'), kennis = gekend(pas.doelen, pas.startpunt, DOELEN);
    assert.deepEqual(pas.doelen, {}, 'de check schreef een leerdoel bij');
    for (const id of Object.keys(kennis)) assert.ok(kan.has(id), vak + ' groep ' + g + ': ' + id + ' is overgeslagen en niet gekend');
    if (!r.begin) { assert.equal(g, 8); continue; }
    assert.ok(DOELEN[r.begin.doel].groep >= g - 1, vak + ': wie t/m groep ' + g + ' kan, begint bij ' + r.begin.doel);
    assert.ok(!pad(r.begin.doel, {}, DOELEN).some(x => x.id !== r.begin.doel && !kennis[x.id]), 'het begin mist voorkennis');
    assert.equal(w.leerstof.leerstofDag('k').stukken.some(x => x.doel === r.begin.doel && /startcheck/.test(x.waarom)), true);
  }
});

test('hij scheelt echt werk: wie tot groep 6 kan rekenen, slaat het meeste over', () => {
  const w = wereld('havo'), r = doorloop(w, 'rekenen', totGroep(6));
  const pas = w.onderwijs.mijn('k'), kennis = gekend(pas.doelen, pas.startpunt, DOELEN);
  const mocht = vakLijn('rekenen', 'havo', DOELEN).filter(id => totGroep(6).has(id));
  const over = mocht.filter(id => kennis[id]).length;
  assert.ok(over >= mocht.length / 2, 'maar ' + over + ' van ' + mocht.length + ' overgeslagen in ' + r.vragen + ' vragen');
  assert.ok(r.vragen <= 16);
});

test('opnieuw doen vervangt het oude startpunt, en oefenen geeft gewoon bewijs', () => {
  const w = wereld('po-g8');
  doorloop(w, 'rekenen', totGroep(5));
  const r = doorloop(w, 'rekenen', new Set());
  assert.deepEqual(w.onderwijs.mijn('k').startpunt.rekenen.kent, []);
  assert.equal(r.begin.doel, beginDoel('rekenen', 'po-g8', {}, DOELEN));
  let o = w.leerstof.leerstofOefenStart('k', { doel: r.begin.doel });
  assert.ok(o.ok);
  do { const s = w.db.data.leerstofSessies['lid:k']; o = w.leerstof.leerstofOefenAntwoord('k', { antwoord: s.vragen[s.ix].a }); } while (!o.klaar);
  assert.ok(w.onderwijs.mijn('k').doelen[r.begin.doel], 'na oefenen hoort het in het paspoort');
  assert.ok(!w.leerstof.leerstofDag('k').stukken.some(x => x.doel === r.begin.doel && x.soort === 'verder'));
});

test('dubbel beginnen of dubbel antwoorden verandert niets extra', () => {
  const w = wereld('po-g8');
  w.leerstof.leerstofPeilStart('k', { vak: 'rekenen' });
  const r = w.leerstof.leerstofPeilStart('k', { vak: 'taal' });
  assert.deepEqual(Object.keys(w.db.data.leerstofSessies), ['lid:k'], 'er loopt meer dan een check');
  assert.equal(w.leerstof.leerstofOefenAntwoord('k', { antwoord: 'x' }).status, 400, 'een check is geen oefensessie');
  assert.equal(w.leerstof.leerstofPeilAntwoord('k', { nr: r.nr, antwoord: '' }).ok, true);
  const voor = JSON.stringify(w.db.data);
  assert.equal(w.leerstof.leerstofPeilAntwoord('k', { nr: r.nr, antwoord: '' }).status, 409);
  assert.equal(JSON.stringify(w.db.data), voor);
});

test('zonder fase of met een vak dat niets te checken heeft, staat er waarom niet', () => {
  const db = { data: {} }, save = () => {}, onderwijs = maakOnderwijs({ db, save });
  const l = maakLeerstof({ db, save, onderwijs });
  assert.match(l.leerstofPeilStart('k', { vak: 'rekenen' }).error, /Kies eerst een fase/);
  onderwijs.inschrijf('k', { fase: 'po-g8' });
  assert.equal(l.leerstofPeilStart('k', { vak: 'verzonnen' }).status, 409);
  assert.equal(l.leerstofPeilAntwoord('k', { nr: 1, antwoord: 'x' }).status, 400);
  assert.ok(l.leerstofDag('k').peilen.includes('rekenen'));
});

test('beide deuren, over het netwerk', async () => {
  const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-startcheck-'));
  const { child, base } = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  try {
    const roep = (p, b, t) => fetch(base + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, t ? { Authorization: 'Bearer ' + t } : {}),
      body: JSON.stringify(b || {}) }).then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const u = Date.now().toString().slice(-8);
    const lid = (await roep('/api/auth/register', { name: 'Weer Begonnen', email: 'sc' + u + '@x.nl', phone: '06' + u, password: 'geheim123',
      geboortedatum: '1979-03-03', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' })).body.token;
    const g = (await roep('/api/foundation/gezin/maak', { gezinsnaam: 'Bos', naam: 'Ouder', pin: '1234', bevoegdGezin: true, privacyAkkoord: true })).body;
    const kind = (await roep('/api/foundation/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Mila', rol: 'kind', groep: 'kind', geboortedatum: '2016-05-05' })).body.profiel;
    const kt = (await roep('/api/foundation/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.id })).body.token;

    const deuren = [
      { fase: 'havo', inschrijf: '/api/onderwijs/inschrijf', start: '/api/leerstof/peiling', antwoord: '/api/leerstof/peiling-antwoord', dag: '/api/leerstof/dag', wie: {}, tok: lid },
      { fase: 'po-g6', inschrijf: '/api/rtf/leerling/inschrijf', start: '/api/rtf/leerling/peiling', antwoord: '/api/rtf/leerling/peiling-antwoord', dag: '/api/rtf/leerling/dag', wie: { code: g.code, token: kt } }
    ];
    for (const d of deuren) {
      const doe = (p, b) => roep(p, Object.assign({}, b, d.wie), d.tok);
      assert.ok([401, 403].includes((await roep(d.start, { vak: 'rekenen' })).status), d.start + ' staat open zonder sessie');
      assert.ok([401, 403].includes((await roep(d.antwoord, { nr: 1 })).status), d.antwoord + ' staat open zonder sessie');
      assert.equal((await doe(d.inschrijf, { fase: d.fase })).status, 200);
      let r = await doe(d.start, { vak: 'rekenen' });
      assert.equal(r.status, 200);
      const eerste = r.body.nr;
      while (!r.body.klaar) { r = await doe(d.antwoord, { nr: r.body.nr, antwoord: '' }); assert.equal(r.status, 200, JSON.stringify(r.body));
        if (!r.body.klaar) assert.equal((await doe(d.antwoord, { nr: eerste, antwoord: '' })).status, 409, 'een dubbele tik telde als antwoord'); }
      assert.ok(r.body.begin && !r.body.getoond.length);
      assert.ok((await doe(d.dag)).body.stukken.some(x => x.doel === r.body.begin.doel));
    }
  } finally { stop(child); fs.rmSync(TMP, { recursive: true, force: true }); }
});

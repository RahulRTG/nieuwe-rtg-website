/* ============================================================================
   DE DEELRIJENMOTOR (server/db/deelrijen.js, deelrijen-plan.js, kv-lezer.js
   en de gebonden kluis), DEEL 1: HET HART, NOG ZONDER BEDRADING

   Een geregistreerde collectie staat op schijf als een kopregel in kv plus een
   rij per lid in kv_deel. Wat hier bewezen wordt:
   1. DE CODEC. Op 10.000 collecties uit een generator met een vast zaad, met
      en zonder RTG_ENC_KEY: schrijven, teruglezen via kv-lezer en
      JSON.stringify(JSON.parse(tekst)) is letterlijk JSON.stringify(x), en de
      lengte uit het plan is de lengte van die tekst. In de generator: sleutels
      die een array-index zijn (en net niet), '__proto__' als eigen sleutel,
      unicode en losse surrogaten, -0 en 1e21, geneste en lege containers, en
      delen die ontbreken of het verkeerde type hebben.
   2. MUTATIEREEKSEN OP PLANNIVEAU. Toevoegen, wissen, opnieuw toevoegen,
      aanvullen, inkorten, vervangen, diep wijzigen en het skelet veranderen.
      Na elke commit stellen de rijen de levende tekst samen, en het aantal
      geschreven ledenrijen is het aantal gewijzigde leden. Een gewijzigd lid
      is hier: nieuw, met een andere tekst, of (een kaartsleutel die geen
      array-index is) niet meer na zijn voorganger uit de vorige commit, of
      achter zo'n lid of een nieuw lid; dat volgt uit de tekst van de vorige
      commit en niet uit het memo. Een tussendoor teruggedraaide transactie
      laat het memo staan.
   3. De gebonden kluis: een rij op een andere plek (sleutel, deel of id) of
      een verwisselde rij gaat niet open.
   4. De lader van server/db/sqlite.js:68-82 op 00471984 weigert een omgezette
      opslag (hij parseert de kopregel zonder vangnet).
   5. De trigger uit het geexporteerde schema weigert een hele blob op een
      omgezette sleutel, rechtstreeks met node:sqlite.
   En de gesloten kant van het samenstellen: elk ontbrekend of los stuk gooit.

   De reeksen komen uit een generator met een vast zaad: geen Math.random.
   Deze toets start geen server en laadt test/helper.js niet.

   Draai los: node --test test/deelrijen-opslag.test.js
   ========================================================================== */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const SLEUTEL = 'ab'.repeat(32);
const VERS = ['../server/kluis', '../server/db/deelrijen-plan', '../server/db/deelrijen', '../server/db/kv-lezer']
  .map(p => require.resolve(p));
const DELEN = {
  proefNest: { lijst: 'lijst', kaart: 'kaart', 'diep.kaart': 'kaart', 'diep.lijst': 'lijst' },
  proefKaart: { '': 'kaart' },
  proefLijst: { '': 'lijst' }
};

// De motor vers geladen, met of zonder sleutel: kluis leest RTG_ENC_KEY bij het laden.
function motor(sleutel) {
  const oud = process.env.RTG_ENC_KEY;
  if (sleutel) process.env.RTG_ENC_KEY = sleutel; else delete process.env.RTG_ENC_KEY;
  for (const p of VERS) delete require.cache[p];
  try {
    const m = { kluis: require('../server/kluis'), deelrijen: require('../server/db/deelrijen'),
      lezer: require('../server/db/kv-lezer'), codec: require('../server/db/deelrijen-plan') };
    for (const [naam, delen] of Object.entries(DELEN)) m.deelrijen.registreer(naam, delen);
    return m;
  } finally {
    if (oud === undefined) delete process.env.RTG_ENC_KEY; else process.env.RTG_ENC_KEY = oud;
  }
}

// Het kv-schema en de twee schrijvers letterlijk uit server/db/sqlite.js.
const KV = 'CREATE TABLE kv (key TEXT PRIMARY KEY, val TEXT, ver INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0)';
const UP = 'INSERT INTO kv(key,val,ver,deleted) VALUES(?,?,?,0) ON CONFLICT(key) DO UPDATE SET val=excluded.val, ver=excluded.ver, deleted=0';
const WEG = 'INSERT INTO kv(key,val,ver,deleted) VALUES(?,NULL,?,1) ON CONFLICT(key) DO UPDATE SET val=NULL, ver=excluded.ver, deleted=1';
function opslag(m, bestand = ':memory:') {
  const db = new DatabaseSync(bestand);
  db.exec(KV);
  for (const s of m.deelrijen.SCHEMA) db.exec(s);
  return { db, up: db.prepare(UP), weg: db.prepare(WEG), ver: 0 };
}
// Rijen eerst, dan de kopregel met een verse versie, in een transactie.
function commit(m, o, naam, p) {
  o.db.exec('BEGIN IMMEDIATE');
  try {
    const n = m.deelrijen.schrijf(o.db, p);
    o.up.run(naam, m.deelrijen.maakKop(++o.ver, p.delen), o.ver);
    o.db.exec('COMMIT');
    return n;
  } catch (e) { o.db.exec('ROLLBACK'); throw e; }
}
function bewaar(m, o, naam, x) {
  const p = m.deelrijen.plan(naam, x, null);
  commit(m, o, naam, p);
  return p;
}
const rijen = (o, naam) => o.db.prepare('SELECT deel, id, volg, val FROM kv_deel WHERE sleutel = ? ORDER BY deel, volg').all(naam);

/* ---------- de generator ---------- */
function zaad(s) {
  return () => {
    s = s + 0x6D2B79F5 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const kies = (r, lijst) => lijst[Math.floor(r() * lijst.length)];
const SLEUTELS = ['a', 'b', 'id', 'naam', '0', '1', '7', '10', '01', '-0', '1e3', '4294967294', '4294967295',
  '__proto__', 'constructor', 'toString', 'toJSON', 'é', '日本', '\ud83d\ude00', '\ud800', 'x\udfff', '\u0000', '', '#',
  'a.b', '"', '\\', '\u2028', 'RTGDEEL1:'];
const GETALLEN = [0, -0, 1, -1, 7, 1e21, 1e-7, 0.1, -1.5e300, 2 ** 53, 123456789, 5e-324, 4294967295];
const TEKSTEN = ['', 'x', 'é', '\ud800', '\udfff', 'a\ud83d\ude00b', '"', '\\', '\n', '\u2028', '\u0000', '</script>',
  'RTGDEEL1:{}', 'RTGENC1:x', '{"a":1}'];
// Ook '__proto__' als eigen, opsombare sleutel; een toewijzing zou het prototype zetten.
function zet(o, k, v) { Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); }
function waarde(r, diepte) {
  const x = r();
  if (diepte <= 0 || x < 0.5) {
    const y = r();
    return y < 0.4 ? kies(r, GETALLEN) : y < 0.8 ? kies(r, TEKSTEN) : y < 0.9 ? r() < 0.5 : null;
  }
  const n = Math.floor(r() * 4);
  if (x < 0.75) return Array.from({ length: n }, () => waarde(r, diepte - 1));
  const o = {};
  for (let i = 0; i < n; i++) zet(o, kies(r, SLEUTELS), waarde(r, diepte - 1));
  return o;
}
let teller = 0;
function nieuweSleutel(r) { return r() < 0.6 ? kies(r, SLEUTELS) : r() < 0.2 ? String(teller++ % 50) : 'k' + teller++; }
function maakLijst(r) { return Array.from({ length: Math.floor(r() * 7) }, () => waarde(r, 3)); }
function maakKaart(r) {
  const o = {};
  for (let i = Math.floor(r() * 7); i > 0; i--) zet(o, nieuweSleutel(r), waarde(r, 3));
  return o;
}
// Het juiste type, of (een op de vier) ontbrekend of verkeerd.
function container(r, soort) {
  const x = r();
  if (x < 0.12) return undefined;
  if (x < 0.25) return kies(r, [7, 'x', null, true, soort === 'lijst' ? {} : [], soort === 'lijst' ? { 0: 1 } : [1, 2]]);
  return soort === 'lijst' ? maakLijst(r) : maakKaart(r);
}
function zetMisschien(o, k, v) { if (v !== undefined) zet(o, k, v); }
function collectie(r) {
  const naam = kies(r, ['proefNest', 'proefNest', 'proefKaart', 'proefLijst']);
  if (naam === 'proefKaart') return [naam, r() < 0.1 ? maakLijst(r) : maakKaart(r)];
  if (naam === 'proefLijst') return [naam, r() < 0.1 ? maakKaart(r) : maakLijst(r)];
  const x = {};
  if (r() < 0.5) zet(x, kies(r, SLEUTELS), waarde(r, 2));
  zetMisschien(x, 'lijst', container(r, 'lijst'));
  zetMisschien(x, 'kaart', container(r, 'kaart'));
  const d = r();
  if (d < 0.1) zet(x, 'diep', kies(r, [[], 5, 'diep', null]));
  else if (d < 0.9) {
    const diep = {};
    if (r() < 0.5) zet(diep, 'ander', waarde(r, 2));
    zetMisschien(diep, 'kaart', container(r, 'kaart'));
    zetMisschien(diep, 'lijst', container(r, 'lijst'));
    zet(x, 'diep', diep);
  }
  if (r() < 0.5) zet(x, 'z', waarde(r, 2));
  return [naam, x];
}

/* ---------- het orakel voor de mutatiereeksen, los van het memo ---------- */
const isIndex = k => k === String(k >>> 0) && k !== '4294967295';
const gewoon = v => v !== null && typeof v === 'object' && !Array.isArray(v);
function leden(naam, x) {
  const uit = new Map();
  for (const [deel, soort] of Object.entries(DELEN[naam])) {
    let h = { '': x }, k = '';
    for (const s of deel === '' ? [] : deel.split('.')) {
      h = Object.hasOwn(h, k) && gewoon(h[k]) ? h[k] : null;
      if (!h) break;
      k = s;
    }
    const c = h && Object.hasOwn(h, k) ? h[k] : undefined;
    // een kaart met een sleutel die geen welgevormde UTF-16 is, blijft in het skelet
    if (soort === 'lijst' ? Array.isArray(c) : gewoon(c) && Object.keys(c).every(k => k.isWellFormed())) uit.set(deel, { soort, c });
  }
  return uit;
}
function telGewijzigd(naam, vorigeTekst, x) {
  const nu = leden(naam, x), toen = vorigeTekst === null ? new Map() : leden(naam, JSON.parse(vorigeTekst));
  let n = 0;
  for (const [deel, { soort, c }] of nu) {
    const t = toen.get(deel);
    if (soort === 'lijst') {
      for (let i = 0; i < c.length; i++) if (!t || i >= t.c.length || JSON.stringify(c[i]) !== JSON.stringify(t.c[i])) n++;
      continue;
    }
    const pos = new Map(t ? Object.keys(t.c).filter(k => !isIndex(k)).map((k, i) => [k, i]) : []);
    let laatst = -1, gebroken = false;
    for (const k of Object.keys(c)) {
      const bestond = !!t && Object.hasOwn(t.c, k), anders = !bestond || JSON.stringify(c[k]) !== JSON.stringify(t.c[k]);
      if (isIndex(k)) { if (anders) n++; continue; }
      if (!bestond || gebroken || pos.get(k) < laatst) { n++; gebroken = true; continue; }
      laatst = pos.get(k);
      if (anders) n++;
    }
  }
  return n;
}
const aantalLeden = (naam, x) => [...leden(naam, x).values()]
  .reduce((s, { soort, c }) => s + (soort === 'lijst' ? c.length : Object.keys(c).length), 0);

// Een wijziging binnen een lid. Op een array nooit een sleutel zetten: '4294967294'
// maakt er een van vier miljard plekken van.
function diepWijzig(r, lid) {
  if (Array.isArray(lid)) lid.push(waarde(r, 1));
  else zet(lid, kies(r, SLEUTELS), waarde(r, 1));
}
function muteerContainer(r, c, soort) {
  const ks = soort === 'lijst' ? null : Object.keys(c);
  const x = r();
  if (soort === 'lijst') {
    if (x < 0.3) c.push(waarde(r, 3));
    else if (x < 0.45) c.length = Math.floor(r() * c.length);
    else if (x < 0.6 && c.length) c[Math.floor(r() * c.length)] = r() < 0.3 ? c[0] : waarde(r, 3);
    else if (x < 0.7) c.unshift(waarde(r, 2));
    else if (c.length) {
      const lid = c[Math.floor(r() * c.length)];
      if (lid && typeof lid === 'object') diepWijzig(r, lid);
      else c.push(lid);
    }
    return;
  }
  if (x < 0.25 || !ks.length) zet(c, nieuweSleutel(r), waarde(r, 3));
  else if (x < 0.45) delete c[kies(r, ks)];
  else if (x < 0.65) {
    // gewist en opnieuw toegevoegd: dezelfde of een nieuwe waarde, nu achteraan
    const k = kies(r, ks), v = r() < 0.5 ? c[k] : waarde(r, 3);
    delete c[k];
    if (r() < 0.5) zet(c, nieuweSleutel(r), waarde(r, 1));
    zet(c, k, v);
  } else if (x < 0.85) c[kies(r, ks)] = r() < 0.3 ? c[kies(r, ks)] : waarde(r, 3);
  else {
    const lid = c[kies(r, ks)];
    if (lid && typeof lid === 'object') diepWijzig(r, lid);
    else zet(c, kies(r, ks), [lid]);
  }
}
function muteer(r, naam, x) {
  for (let i = 1 + Math.floor(r() * 3); i > 0; i--) {
    const nu = leden(naam, x), x0 = r();
    if (x0 < 0.12) {
      // het skelet: een gewoon veld, of een deel dat zijn type verliest of terugkrijgt
      if (naam !== 'proefNest') return r() < 0.5 ? (naam === 'proefKaart' ? maakLijst(r) : maakKaart(r))
        : (naam === 'proefKaart' ? maakKaart(r) : maakLijst(r));
      const [deel, soort] = kies(r, Object.entries(DELEN.proefNest));
      const houder = deel.startsWith('diep.') ? (gewoon(x.diep) ? x.diep : null) : x;
      const k = deel.split('.').pop();
      if (r() < 0.3) zet(x, 'z', waarde(r, 2));
      else if (r() < 0.2) zet(x, 'diep', r() < 0.5 ? {} : 5);
      else if (houder) { if (r() < 0.5) zet(houder, k, container(r, soort) ?? 1); else delete houder[k]; }
    } else if (nu.size) {
      const { soort, c } = kies(r, [...nu.values()]);
      muteerContainer(r, c, soort);
    }
  }
  return x;
}

/* ---------- 1. de codec ---------- */
for (const sleutel of [null, SLEUTEL]) {
  test('codec ' + (sleutel ? 'met' : 'zonder') + ' sleutel: 10.000 geseede collecties zijn bytegelijk na schrijven en lezen', () => {
    const m = motor(sleutel), o = opslag(m), r = zaad(sleutel ? 2 : 1);
    let verschillen = 0, eerste = null, gesplitst = 0, nietGesplitst = 0, ledenrijen = 0;
    for (let i = 0; i < 10000; i++) {
      const [naam, x] = collectie(r);
      const want = JSON.stringify(x), p = bewaar(m, o, naam, x);
      const tekst = m.lezer.leesKvTekst(o.db, naam);
      if (tekst !== want || JSON.stringify(JSON.parse(tekst)) !== want || p.lengte !== want.length) {
        verschillen++;
        eerste = eerste || { i, naam, want, tekst, lengte: p.lengte };
      }
      gesplitst += p.delen.length;
      nietGesplitst += Object.keys(DELEN[naam]).length - p.delen.length;
      ledenrijen += p.zet.length;
    }
    assert.equal(verschillen, 0, JSON.stringify(eerste));
    // de generator raakt werkelijk beide kanten: gesplitst en blijven staan
    assert.ok(gesplitst > 15000 && nietGesplitst > 6000 && ledenrijen > 40000, gesplitst + '/' + nietGesplitst + '/' + ledenrijen);
    const vals = o.db.prepare('SELECT val FROM kv_deel').all().map(x => x.val);
    assert.ok(vals.length > 0);
    // met een sleutel staat er geen lid in de klare; zonder sleutel is het platte tekst
    assert.equal(vals.filter(v => v.startsWith('RTGENC3:')).length, sleutel ? vals.length : 0);
  });
}

/* ---------- 2. mutatiereeksen ---------- */
test('mutatiereeksen: na elke commit stellen de rijen de levende tekst samen en upserts = gewijzigde leden', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m), r = zaad(sleutel ? 17 : 7);
    let commits = 0, upserts = 0, teruggedraaid = 0, nulUpserts = 0, verhuisd = 0, omslag = 0, gewist = 0;
    for (let reeks = 0; reeks < 250; reeks++) {
      let [naam, x] = collectie(r), memo = null, vorige = null;
      for (let stap = 0; stap < 16; stap++) {
        if (stap) x = muteer(r, naam, x);
        const want = JSON.stringify(x);
        let p = m.deelrijen.plan(naam, x, memo);
        if (stap && r() < 0.15) {
          // een teruggedraaide save: niets op schijf en niets in het memo verandert
          o.db.exec('BEGIN IMMEDIATE');
          m.deelrijen.schrijf(o.db, p);
          o.up.run(naam, m.deelrijen.maakKop(o.ver + 1, p.delen), o.ver + 1);
          o.db.exec('ROLLBACK');
          assert.equal(m.lezer.leesKvTekst(o.db, naam), vorige);
          teruggedraaid++;
          p = m.deelrijen.plan(naam, x, memo);
        }
        const verwacht = telGewijzigd(naam, vorige, x);
        verhuisd += p.zet.filter(([d, id, v]) => memo?.delen.get(d)?.rij.has(id) && memo.delen.get(d).rij.get(id).v !== v).length;
        omslag += p.wegDelen.length + (memo ? p.delen.filter(d => !memo.delen.has(d)).length : 0);
        gewist += p.weg.length;
        const n = commit(m, o, naam, p);
        memo = m.deelrijen.bevestig(memo, p);
        const plek = naam + ' reeks ' + reeks + ' stap ' + stap;
        assert.equal(m.lezer.leesKvTekst(o.db, naam), want, plek);
        assert.equal(p.lengte, want.length, plek);
        assert.equal(n, verwacht, plek + ': upserts');
        assert.equal(rijen(o, naam).length, 1 + aantalLeden(naam, x), plek + ': rijen');
        // het memo na de commit is wat samenstellen uit de rijen ook oplevert
        const terug = m.deelrijen.lees(o.db, naam).memo;
        assert.equal(terug.skelet, memo.skelet, plek);
        assert.deepEqual([...terug.delen.keys()].sort(), [...memo.delen.keys()].sort(), plek);
        for (const [d, { rij }] of terug.delen) assert.deepEqual(memo.delen.get(d).rij, rij, plek);
        vorige = want;
        commits++; upserts += n; if (stap && !n) nulUpserts++;
      }
    }
    // De reeksen raken werkelijk elke soort: terugdraaien, saves zonder ledenrij,
    // een nieuwe volg door een verplaatsing, een deel dat omslaat, wissen.
    const telling = [commits, teruggedraaid, upserts, nulUpserts, verhuisd, omslag, gewist];
    assert.ok(commits === 4000 && teruggedraaid > 400 && upserts > 4500 && nulUpserts > 1100 && verhuisd > 140 && omslag > 300 && gewist > 1100, telling.join('/'));
  }
});

test('plan: een herstart (memo uit de rijen) schrijft daarna alleen wat verandert', () => {
  const m = motor(SLEUTEL), o = opslag(m);
  const x = { kaart: { a: 1, b: { c: [1, 2] }, 5: 'vijf' }, lijst: [1, 2, 3], z: 'skelet' };
  commit(m, o, 'proefNest', m.deelrijen.plan('proefNest', x, null));
  const { memo } = m.deelrijen.lees(o.db, 'proefNest');
  const gelijk = m.deelrijen.plan('proefNest', x, memo);
  assert.deepEqual([gelijk.zet.length, gelijk.weg.length, gelijk.wegDelen.length, gelijk.skeletNieuw, gelijk.alles], [0, 0, 0, false, false]);
  x.kaart.b.c.push(3);
  delete x.kaart.a;
  x.lijst.length = 2;
  const p = m.deelrijen.plan('proefNest', x, memo);
  // volg: '5' (een index) kreeg 0, a 1 en b 2
  assert.deepEqual(p.zet.map(z => z.slice(0, 3)), [['kaart', 'b', 2]]);
  assert.deepEqual(p.weg, [['lijst', '2'], ['kaart', 'a']]);
  assert.equal(p.skeletNieuw, false);
  commit(m, o, 'proefNest', p);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), JSON.stringify(x));
  // een gesplitste maar lege kaart: na herladen krijgt het eerste lid volg 0
  const leeg = { kaart: {}, lijst: [] };
  commit(m, o, 'proefNest', m.deelrijen.plan('proefNest', leeg, null));
  const herladen = m.deelrijen.lees(o.db, 'proefNest').memo;
  assert.deepEqual(herladen.delen.get('kaart'), { rij: new Map(), max: -1 });
  leeg.kaart.x = 1;
  assert.deepEqual(m.deelrijen.plan('proefNest', leeg, herladen).zet.map(z => z.slice(0, 3)), [['kaart', 'x', 0]]);
  // een plan zonder memo wist alles op schijf; bevestig begint dan ook met een leeg memo
  const vers = m.deelrijen.plan('proefNest', { lijst: [7] }, null);
  const na = m.deelrijen.bevestig(memo, vers);
  assert.notEqual(na, memo);
  assert.deepEqual([...na.delen.keys()], ['lijst']);
  assert.deepEqual([...na.delen.get('lijst').rij], [['0', { t: '7', v: 0 }]]);
});

test('het formaat op schijf ligt vast: kopregel, het skelet met volg 0, leden met hun volg', () => {
  const m = motor(null), o = opslag(m), x = { b: 2, kaart: { z: 1, 3: [true] }, lijst: ['a', null] };
  bewaar(m, o, 'proefNest', x);
  assert.equal(o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val, 'RTGDEEL1:{"v":1,"delen":["lijst","kaart"]}');
  assert.deepEqual(rijen(o, 'proefNest').map(r => [r.deel, r.id, r.volg, r.val]), [
    ['#', '#', 0, '{"b":2,"kaart":{},"lijst":[]}'],
    ['kaart', '3', 0, '[true]'], ['kaart', 'z', 1, '1'],
    ['lijst', '0', 0, '"a"'], ['lijst', '1', 1, 'null']
  ]);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), JSON.stringify(x));
  // lees zelf: null zonder rij en bij een grafsteen, en een blob alleen ontsleuteld
  assert.equal(m.deelrijen.lees(o.db, 'nergens'), null);
  o.up.run('blob', '[1]', ++o.ver);
  assert.deepEqual(m.deelrijen.lees(o.db, 'blob'), { tekst: '[1]', memo: null });
  o.weg.run('proefNest', ++o.ver);
  assert.equal(m.deelrijen.lees(o.db, 'proefNest'), null);
});

test('de codec: index, vorm en plek', () => {
  const { isIndex, vormVan, plek, SKELET } = motor(null).codec;
  assert.equal(SKELET, '#');
  assert.deepEqual(['0', '7', '4294967294', '4294967295', '01', '-0', '1e3', '', ' 1'].map(isIndex),
    [true, true, true, false, false, false, false, false, false]);
  assert.deepEqual([[], {}, Object.create(null), 5, null, 'x', new Date(0), { toJSON() {} }, Object.create([])].map(vormVan),
    ['lijst', 'kaart', 'kaart', null, null, null, null, null, null]);
  const w = Object.create(null);
  w[''] = { a: { b: [1] }, c: 5 };
  assert.deepEqual(plek(w, ['a', 'b']), { h: w[''].a, k: 'b', c: [1] });
  assert.deepEqual(plek(w, []), { h: w, k: '', c: w[''] });
  assert.equal(plek(w, ['c', 'd']), null);
  assert.equal(plek(w, ['a', 'x']), null);
  assert.equal(plek(w, ['constructor', 'name']), null, 'alleen eigen sleutels');
});

test('bijzondere ids staan als eigen rij en komen letterlijk terug', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m), c = {};
    const ids = ['\u0000', '__proto__', '4294967294', '4294967295', '0', '01', '', '#', '日本', '\ud83d\ude00', 'a\u0000b', '"\\'];
    ids.forEach((k, i) => zet(c, k, i % 2 ? [i, -0, 1e21] : { [k]: '\ud800' }));
    const p = bewaar(m, o, 'proefKaart', c);
    assert.deepEqual(p.delen, ['']);
    assert.deepEqual(rijen(o, 'proefKaart').filter(r => r.deel === '').map(r => r.id).sort(), [...ids].sort());
    const tekst = m.lezer.leesKvTekst(o.db, 'proefKaart');
    assert.equal(tekst, JSON.stringify(c));
    assert.deepEqual(Object.keys(JSON.parse(tekst)), Object.keys(c));
    assert.equal(Object.getPrototypeOf(JSON.parse(tekst)), Object.prototype, '__proto__ bleef een eigen sleutel');
  }
});

test('plan: vreemde vormen blijven bytegelijk en worden niet gesplitst', () => {
  const m = motor(null), o = opslag(m);
  const proef = (naam, x, delen) => {
    const p = bewaar(m, o, naam, x);
    assert.deepEqual(p.delen, delen, naam);
    assert.equal(m.lezer.leesKvTekst(o.db, naam), JSON.stringify(x), naam);
    assert.equal(p.lengte, JSON.stringify(x).length, naam);
  };
  // een gedeelde houder komt twee keer in de tekst: dat deel blijft in het skelet
  const h = { kaart: { a: 1 }, lijst: [1] };
  proef('proefNest', { diep: h, ook: h, kaart: { b: 2 } }, ['kaart']);
  // dezelfde container op twee plekken is wel veilig: de houders verschillen
  const c = { a: 1 };
  proef('proefNest', { kaart: c, diep: { kaart: c } }, ['kaart', 'diep.kaart']);
  // undefined, een functie en een symbool vallen weg uit een kaart en worden null in een lijst
  proef('proefNest', { kaart: { a: undefined, b: 1, f() {}, s: Symbol('s') }, lijst: [undefined, () => 1, 2] }, ['lijst', 'kaart']);
  // een eigen toJSON, een niet-gewoon prototype of een Date: niet splitsen
  proef('proefNest', { kaart: { a: 1, toJSON() { return 'x'; } }, lijst: Object.assign(Object.create(Array.prototype), {}) }, []);
  proef('proefNest', { kaart: new Date(0), lijst: Object.create({ erf: 1 }) }, []);
  proef('proefKaart', Object.assign(Object.create(null), { a: 1, b: [2] }), ['']);
  proef('proefLijst', [1, , 3], ['']);
  // een toJSON op Object.prototype: geen enkel deel gesplitst, de tekst blijft exact
  Object.defineProperty(Object.prototype, 'toJSON', { value() { return { omgezet: Object.keys(this).length }; }, configurable: true, writable: true });
  try {
    proef('proefNest', { kaart: { a: 1, b: 2 }, lijst: [1] }, []);
    proef('proefKaart', { a: 1 }, []);
  } finally { delete Object.prototype.toJSON; }
});

/* ---------- 3. de gebonden kluis ---------- */
test('kluis: gebonden versleuteling opent alleen op dezelfde plek; zonder sleutel platte tekst', () => {
  const met = motor(SLEUTEL), zonder = motor(null), D = met.deelrijen;
  const plek = D.aad('s', 'd', '1');
  assert.equal(plek, 'kv_deel\u0000s\u0000d\u00001');
  const x = met.kluis.versleutelGebonden('{"a":1}', plek);
  assert.match(x, /^RTGENC3:/);
  assert.notEqual(met.kluis.versleutelGebonden('{"a":1}', plek), x, 'een verse iv per waarde');
  assert.equal(met.kluis.ontsleutelGebonden(x, plek), '{"a":1}');
  for (const ander of [D.aad('t', 'd', '1'), D.aad('s', 'e', '1'), D.aad('s', 'd', '2'), D.aad('s', 'd', '1 '), 'kv_deel']) {
    assert.throws(() => met.kluis.ontsleutelGebonden(x, ander), /auth|Unsupported state/i, JSON.stringify(ander));
  }
  // de oude, ongebonden vorm gaat op een gebonden plek niet door
  assert.throws(() => met.kluis.ontsleutelGebonden(met.kluis.versleutel('{"a":1}'), plek), /Ongebonden/);
  // ongebonden lezen laat hem als tekst staan, en die is geen JSON: hard, niet stil
  assert.equal(met.kluis.ontsleutel(x), x);
  assert.throws(() => JSON.parse(met.kluis.ontsleutel(x)), SyntaxError);
  assert.equal(met.kluis.ontsleutelGebonden('{"a":1}', plek), '{"a":1}');
  assert.equal(zonder.kluis.versleutelGebonden('{"a":1}', plek), '{"a":1}');
  assert.throws(() => zonder.kluis.ontsleutelGebonden(x, plek), /RTG_ENC_KEY/);
  // de bestaande vorm is onveranderd, en een kopregel gaat er ongemoeid doorheen
  assert.equal(met.kluis.ontsleutel(met.kluis.versleutel('t')), 't');
  assert.match(met.kluis.versleutel('t'), /^RTGENC1:/);
  assert.equal(zonder.kluis.versleutel('t'), 't');
  const kop = D.maakKop(3, ['kaart']);
  assert.equal(met.kluis.ontsleutel(kop), kop);
  assert.equal(D.maakKop(42, ['a', '"\u2028', '']), 'RTGDEEL1:' + JSON.stringify({ v: 42, delen: ['a', '"\u2028', ''] }));
  assert.deepEqual(D.leesKop(D.maakKop(7, [])), { v: 7, delen: [] });
});

test('rijen: een verplaatste of verwisselde rij gaat niet open', () => {
  const m = motor(SLEUTEL), o = opslag(m);
  bewaar(m, o, 'proefNest', { kaart: { a: 1, b: 2 }, lijst: [1, 2] });
  bewaar(m, o, 'proefKaart', { a: 1, b: 2 });
  const val = (s, d, id) => o.db.prepare('SELECT val FROM kv_deel WHERE sleutel=? AND deel=? AND id=?').get(s, d, id).val;
  const zetVal = (s, d, id, v) => o.db.prepare('UPDATE kv_deel SET val=? WHERE sleutel=? AND deel=? AND id=?').run(v, s, d, id);
  const goed = JSON.stringify({ kaart: { a: 1, b: 2 }, lijst: [1, 2] });
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  const gevallen = [
    ['kaart a <-> kaart b', ['proefNest', 'kaart', 'a'], ['proefNest', 'kaart', 'b']],
    ['lijst 0 <-> kaart a', ['proefNest', 'lijst', '0'], ['proefNest', 'kaart', 'a']],
    ['skelet <-> lid', ['proefNest', '#', '#'], ['proefNest', 'lijst', '1']],
    ['andere sleutel', ['proefNest', 'kaart', 'a'], ['proefKaart', '', 'a']]
  ];
  for (const [wat, a, b] of gevallen) {
    const va = val(...a), vb = val(...b);
    zetVal(...a, vb); zetVal(...b, va);
    assert.throws(() => m.lezer.leesKvTekst(o.db, 'proefNest'), /auth|Unsupported state/i, wat);
    zetVal(...a, va); zetVal(...b, vb);
    assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed, wat + ' teruggezet');
  }
});

/* ---------- 4. de oudere lader ---------- */
// server/db/sqlite.js:68-82 op 00471984 (git show 00471984:server/db/sqlite.js),
// zonder het auditdeel: elke rij ontsleutelen en zonder vangnet parsen.
function oudeLader(db, kluis) {
  const rows = db.prepare('SELECT key, val, ver, deleted FROM kv').all();
  const data = {};
  for (const r of rows) {
    if (r.deleted) continue;
    const j = kluis.ontsleutel(r.val); data[r.key] = JSON.parse(j);
  }
  return data;
}
test('de lader van 00471984 weigert een omgezette opslag, met en zonder sleutel', () => {
  for (const sleutel of [null, SLEUTEL]) {
    const m = motor(sleutel), o = opslag(m);
    o.up.run('gewoon', m.kluis.versleutel('{"a":1}'), ++o.ver);
    assert.deepEqual(oudeLader(o.db, m.kluis), { gewoon: { a: 1 } }, 'zonder omzetting laadt hij');
    bewaar(m, o, 'proefNest', { kaart: {}, lijst: [] });
    assert.throws(() => oudeLader(o.db, m.kluis), SyntaxError);
    assert.ok(m.deelrijen.isKop(o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val));
    // ook een collectie zonder gesplitst deel staat als kopregel: nooit stil leeg
    const o2 = opslag(m);
    const p = bewaar(m, o2, 'proefNest', { kaart: 5 });
    assert.deepEqual(p.delen, []);
    assert.throws(() => oudeLader(o2.db, m.kluis), SyntaxError);
    assert.equal(m.lezer.leesKvTekst(o2.db, 'proefNest'), '{"kaart":5}');
  }
});

/* ---------- 5. de trigger ---------- */
test('de trigger weigert een hele blob op een omgezette sleutel', () => {
  const m = motor(null), o = opslag(m), D = m.deelrijen;
  bewaar(m, o, 'proefNest', { kaart: { a: 1 }, lijst: [2] });
  // nog niet gemerkt: een blob mag (dit is de migratie, die merkt pas daarna)
  o.up.run('proefKaart', '{"a":1}', ++o.ver);
  const merk = o.db.prepare('INSERT INTO kv_deel_merk(sleutel) VALUES(?)');
  merk.run('proefNest');
  merk.run('proefLijst');
  const goed = JSON.stringify({ kaart: { a: 1 }, lijst: [2] });
  for (const blob of ['{"kaart":{}}', '[]', 'RTGENC1:abc', 'rtgdeel1:{"v":1,"delen":[]}', 'RTGDEEL1', ' RTGDEEL1:{}', '']) {
    assert.throws(() => o.up.run('proefNest', blob, 99), /hele blob op een omgezette collectie/, 'up ' + JSON.stringify(blob));
    assert.throws(() => o.db.prepare('UPDATE kv SET val=? WHERE key=?').run(blob, 'proefNest'), /hele blob/, 'update');
    assert.throws(() => o.db.prepare('INSERT INTO kv(key,val,ver) VALUES(?,?,?)').run('proefLijst', blob, 99), /hele blob/, 'insert');
  }
  // in een transactie valt de schrijver hard om; de opslag blijft wat hij was
  o.db.exec('BEGIN IMMEDIATE');
  assert.throws(() => o.up.run('proefNest', '{}', 100), /hele blob/);
  o.db.exec('ROLLBACK');
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  assert.equal(o.db.prepare("SELECT count(*) AS n FROM kv WHERE key='proefLijst'").get().n, 0);
  // wel: een kopregel, een grafsteen (val NULL), een ander veld, en een blob op een andere sleutel
  o.up.run('proefNest', D.maakKop(101, ['kaart', 'lijst']), 101);
  o.db.prepare('UPDATE kv SET ver=? WHERE key=?').run(102, 'proefNest');
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), goed);
  o.up.run('proefKaart', '{"b":2}', 103);
  o.weg.run('proefNest', 104);
  assert.equal(m.lezer.leesKvTekst(o.db, 'proefNest'), null);
  // de twee triggers staan in het schema, met precies deze namen
  const triggers = o.db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' ORDER BY name").all().map(t => t.name);
  assert.deepEqual(triggers, ['kv_deel_kop_bij', 'kv_deel_kop_in']);
});

/* ---------- samenstellen faalt gesloten ---------- */
test('samenstellen faalt gesloten op elk ontbrekend of los stuk', () => {
  const m = motor(null), D = m.deelrijen;
  const o = opslag(m);
  bewaar(m, o, 'proefNest', { kaart: { a: 1, b: 2 }, lijst: [1, 2], diep: { kaart: {} } });
  const kop = o.db.prepare("SELECT val FROM kv WHERE key='proefNest'").get().val;
  const basis = rijen(o, 'proefNest');
  const goed = D.samenstel('proefNest', kop, basis.map(r => ({ ...r })));
  assert.equal(goed.tekst, JSON.stringify({ kaart: { a: 1, b: 2 }, lijst: [1, 2], diep: { kaart: {} } }));
  const met = f => { const rs = basis.map(r => ({ ...r })); f(rs); return rs; };
  const zonder = (deel, id) => met(rs => rs.splice(rs.findIndex(r => r.deel === deel && r.id === id), 1));
  const r = (deel, id) => rs => rs.find(x => x.deel === deel && x.id === id);
  const gevallen = [
    ['geen skelet', kop, zonder('#', '#'), /geen skelet/],
    ['twee skeletten', kop, met(rs => rs.push({ deel: '#', id: '#2', volg: 0, val: '{}' })), /geen skelet/],
    ['los deel', kop, met(rs => rs.push({ deel: 'onbekend', id: 'x', volg: 0, val: '1' })), /buiten de kopregel/],
    ['rij van een niet gesplitst deel', D.maakKop(1, ['kaart']), basis, /buiten de kopregel/],
    ['gat in de lijst', kop, zonder('lijst', '0'), /kloppen niet/],
    ['lijst-volg is geen index', kop, met(rs => { r('lijst', '1')(rs).volg = 5; }), /kloppen niet/],
    ['dubbele volg in een kaart', kop, met(rs => { r('kaart', 'b')(rs).volg = r('kaart', 'a')(rs).volg; }), /kloppen niet/],
    ['niet-geheel volg', kop, met(rs => { r('kaart', 'b')(rs).volg = 1.5; }), /kloppen niet/],
    ['negatieve volg', kop, met(rs => { r('kaart', 'a')(rs).volg = -1; }), /kloppen niet/],
    ['dubbel id', kop, met(rs => rs.push({ ...r('kaart', 'a')(rs), volg: 9 })), /kloppen niet/],
    ['een rij die twee leden smokkelt', kop, met(rs => { r('kaart', 'a')(rs).val = '1,"x":3'; }), /geen lid/],
    ['een lijstrij die twee leden smokkelt', kop, met(rs => { r('lijst', '0')(rs).val = '1,7'; }), /geen lid/],
    ['kop noemt een onbekend deel', D.maakKop(1, ['kaart', 'lijst', 'diep.kaart', 'nergens']), basis, /past niet/],
    ['skeletcontainer niet leeg', kop, met(rs => { r('#', '#')(rs).val = '{"kaart":{"a":0},"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['skeletcontainer van het verkeerde type', kop, met(rs => { r('#', '#')(rs).val = '{"kaart":[],"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['skeletcontainer ontbreekt', kop, met(rs => { r('#', '#')(rs).val = '{"lijst":[],"diep":{"kaart":{}}}'; }), /past niet/],
    ['kopregel zonder versie', 'RTGDEEL1:{"delen":[]}', basis, /ongeldige kopregel/],
    ['kopregel met dubbel deel', D.maakKop(1, ['kaart', 'kaart']), basis, /ongeldige kopregel/],
    ['geen kopregel', '{"v":1,"delen":[]}', basis, /ongeldige kopregel/]
  ];
  for (const [wat, k, rs, fout] of gevallen) assert.throws(() => D.samenstel('proefNest', k, rs), fout, wat);
  assert.throws(() => D.samenstel('nietGeregistreerd', kop, basis), /niet geregistreerd/);
  assert.throws(() => D.plan('nietGeregistreerd', {}, null), /niet geregistreerd/);
  // de volgorde van binnenkomst doet er niet toe; de volg wel
  assert.equal(D.samenstel('proefNest', kop, basis.map(r => ({ ...r })).reverse()).tekst, goed.tekst);
});

test('kv-lezer: via een pad alleen-lezen, grafsteen en ontbrekende sleutel geven null, een blob wordt ontsleuteld', () => {
  const m = motor(SLEUTEL);
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'deelrijen-'));
  try {
    const bestand = path.join(map, 'store.db'), o = opslag(m, bestand);
    const x = { kaart: { '\ud800': [1e21, -0], __proto__: null }, lijst: [{}] };
    zet(x.kaart, '__proto__', { eigen: true });
    // de losse surrogaat als sleutel: die kaart blijft in het skelet, de lijst niet
    assert.deepEqual(bewaar(m, o, 'proefNest', x).delen, ['lijst']);
    o.up.run('blob', m.kluis.versleutel('{"b":1}'), ++o.ver);
    o.up.run('weg', m.kluis.versleutel('{}'), ++o.ver);
    o.weg.run('weg', ++o.ver);
    o.db.close();
    assert.equal(m.lezer.leesKvTekst(bestand, 'proefNest'), JSON.stringify(x));
    assert.ok(Object.hasOwn(JSON.parse(m.lezer.leesKvTekst(bestand, 'proefNest')).kaart, '__proto__'));
    assert.equal(m.lezer.leesKvTekst(bestand, 'blob'), '{"b":1}');
    assert.equal(m.lezer.leesKvTekst(bestand, 'weg'), null);
    assert.equal(m.lezer.leesKvTekst(bestand, 'nergens'), null);
    const elders = path.join(map, 'bestaat-niet.db');
    assert.throws(() => m.lezer.leesKvTekst(elders, 'proefNest'), /unable to open/);
    assert.equal(fs.existsSync(elders), false, 'alleen-lezen maakt geen bestand aan');
    const db = new DatabaseSync(bestand, { readOnly: true });
    try {
      const rij = db.prepare("SELECT val FROM kv WHERE key='proefNest'").get();
      assert.equal(m.lezer.kvTekst(db, 'proefNest', rij.val), JSON.stringify(x));
      assert.equal(m.lezer.kvTekst(db, 'blob', m.kluis.versleutel('[2]')), '[2]');
      assert.equal(m.lezer.kvTekst(db, 'proefNest', null), null);
    } finally { db.close(); }
  } finally { fs.rmSync(map, { recursive: true, force: true }); }
});

test('registreer: alleen een geldige, niet geneste indeling; dezelfde nog eens mag, een andere niet', () => {
  const D = motor(null).deelrijen;
  const fout = [
    ['', { a: 'kaart' }], ['x\u0000', { a: 'kaart' }], [5, { a: 'kaart' }], ['x', {}], ['x', null],
    ['x', { '#': 'kaart' }], ['x', { a: 'boom' }], ['x', { 'a..b': 'kaart' }], ['x', { 'a.__proto__': 'kaart' }],
    ['x', { 'a\u0000': 'lijst' }], ['x', { a: 'kaart', 'a.b': 'lijst' }], ['x', { '': 'kaart', b: 'lijst' }],
    ['proefNest', { kaart: 'kaart' }], ['x\ud800', { a: 'kaart' }], ['x', { 'a.\udfff': 'kaart' }]
  ];
  for (const [naam, delen] of fout) assert.throws(() => D.registreer(naam, delen), Error, JSON.stringify([naam, delen]));
  assert.equal(D.geregistreerd('x'), false);
  D.registreer('proefNest', DELEN.proefNest);
  D.registreer('ab', { a: 'kaart', 'b.a': 'lijst', 'ab.c': 'kaart' });
  assert.equal(D.geregistreerd('ab'), true);
  assert.deepEqual(D.namen(), ['proefNest', 'proefKaart', 'proefLijst', 'ab']);
});

'use strict';
/* DEELRIJEN: een geregistreerde top-level collectie als een kopregel plus een
   rij per lid, zodat een save alleen de leden schrijft die veranderden.

   Opslag (alleen SQLite):
   - De kv-rij houdt key, ver en deleted. Haar val wordt de platte kopregel
     'RTGDEEL1:' + JSON.stringify({ v, delen }): de versie van de commit en de
     delen die die commit splitste. Dat is nooit geldige JSON, dus elke oudere
     lader (de lus in sqlite.js die zonder vangnet JSON.parse doet) gooit, in
     plaats van stil een lege collectie te zien. kluis.ontsleutel laat de
     kopregel ongemoeid door, ook met een sleutel.
   - kv_deel(sleutel, deel, id, volg, val) draagt het skelet (deel en id '#')
     en een rij per lid, versleuteld en gebonden aan precies die plek.
   - kv_deel_merk noemt de omgezette collecties. Twee triggers weigeren op
     zo'n sleutel elke val die geen kopregel is: een vergeten schrijver van een
     hele blob valt dan hard om in zijn eigen transactie, in plaats van rijen en
     kop stil uit elkaar te laten lopen.

   Samenstellen geeft bytegelijk JSON.stringify van de waarde bij de laatste
   commit. Welke delen er zijn staat in code (registreer), nooit in
   configuratie. De codec zelf (plan, memo, samenstellen) staat in
   ./deelrijen-plan.js; hier het formaat, het register en de rijen op schijf.
   Zonder registratie slaapt deze motor; samenstellen van een omgezette maar
   niet geregistreerde collectie weigert, want zonder soort is er geen tekst. */
const kluis = require('../kluis');
const P = require('./deelrijen-plan');

const KOP = 'RTGDEEL1:';
const { SKELET } = P;
const register = new Map();

/* delen: { pad: 'lijst' | 'kaart' }, met het pad als 'a.b' of '' voor de
   collectie zelf. Geen deel binnen een ander: dan droegen twee rijen dezelfde
   bytes. Een nul-teken mag nergens in een naam, zodat de aad eenduidig is. */
function registreer(naam, delen) {
  if (typeof naam !== 'string' || !naam || naam.includes('\0') || !naam.isWellFormed()) throw new TypeError('deelrijen: ongeldige naam');
  const namen = Object.keys(Object(delen));
  if (!namen.length) throw new TypeError('deelrijen: ' + naam + ' noemt geen delen');
  const defs = namen.map(d => {
    const pad = d === '' ? [] : d.split('.');
    if (d === SKELET || !['lijst', 'kaart'].includes(delen[d]) ||
        pad.some(s => !s || s === '__proto__' || s.includes('\0') || !s.isWellFormed())) throw new TypeError('deelrijen: ongeldig deel ' + JSON.stringify(d));
    return Object.freeze({ naam: d, pad: Object.freeze(pad), soort: delen[d] });
  });
  for (const a of defs) for (const b of defs)
    if (a !== b && a.pad.every((s, i) => s === b.pad[i])) throw new TypeError('deelrijen: ' + JSON.stringify(b.naam) + ' ligt in ' + JSON.stringify(a.naam));
  const oud = register.get(naam);
  if (oud && JSON.stringify(oud) !== JSON.stringify(defs)) throw new Error('deelrijen: ' + naam + ' is al anders geregistreerd');
  register.set(naam, Object.freeze(defs));
}
function delenVan(naam) {
  const defs = register.get(naam);
  if (!defs) throw new Error('deelrijen: ' + naam + ': niet geregistreerd');
  return defs;
}

const aad = (sleutel, deel, id) => 'kv_deel\0' + sleutel + '\0' + deel + '\0' + id;
const isKop = v => typeof v === 'string' && v.startsWith(KOP);
// = KOP + JSON.stringify({ v, delen }), ook als iemand Object.prototype.toJSON zet
const maakKop = (v, delen) => KOP + '{"v":' + v + ',"delen":[' + delen.map(d => JSON.stringify(d)).join(',') + ']}';
function leesKop(t) {
  const k = isKop(t) ? JSON.parse(t.slice(KOP.length)) : null;
  if (!k || !Number.isSafeInteger(k.v) || !Array.isArray(k.delen) ||
      k.delen.some(d => typeof d !== 'string') || new Set(k.delen).size !== k.delen.length) throw new Error('deelrijen: ongeldige kopregel');
  return k;
}

// Het schema; sqlite.js voert het uit in zijn BEGIN IMMEDIATE-schemablok.
const WEIGER = ` ON kv FOR EACH ROW WHEN NEW.val IS NOT NULL AND substr(NEW.val, 1, ${KOP.length}) <> '${KOP}'` +
  " AND EXISTS (SELECT 1 FROM kv_deel_merk WHERE sleutel = NEW.key) BEGIN SELECT RAISE(ABORT, 'deelrijen: hele blob op een omgezette collectie'); END";
const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS kv_deel (sleutel TEXT NOT NULL, deel TEXT NOT NULL, id TEXT NOT NULL, volg INTEGER NOT NULL, ' +
    'val TEXT NOT NULL, PRIMARY KEY(sleutel, deel, id)) WITHOUT ROWID',
  'CREATE INDEX IF NOT EXISTS idx_kv_deel_volg ON kv_deel(sleutel, deel, volg)',
  'CREATE TABLE IF NOT EXISTS kv_deel_merk (sleutel TEXT PRIMARY KEY)',
  'CREATE TRIGGER IF NOT EXISTS kv_deel_kop_in BEFORE INSERT' + WEIGER,
  'CREATE TRIGGER IF NOT EXISTS kv_deel_kop_bij BEFORE UPDATE OF val' + WEIGER
];

// Kop en rijen in EEN statement, dus uit een momentopname: nooit de kop van
// de ene commit met de rijen van een andere. De kv-rij draagt deleted in volg.
const LEES = 'SELECT NULL AS deel, NULL AS id, deleted AS volg, val FROM kv WHERE key=?1 ' +
  'UNION ALL SELECT deel, id, volg, val FROM kv_deel WHERE sleutel=?1';
const vast = new WeakMap(); // verbinding -> voorbereide statements
function st(db) {
  let s = vast.get(db);
  if (!s) vast.set(db, s = {
    zet: db.prepare('INSERT INTO kv_deel(sleutel,deel,id,volg,val) VALUES(?,?,?,?,?) ' +
      'ON CONFLICT(sleutel,deel,id) DO UPDATE SET volg=excluded.volg, val=excluded.val'),
    wis: db.prepare('DELETE FROM kv_deel WHERE sleutel=? AND deel=? AND id=?'),
    wisDeel: db.prepare('DELETE FROM kv_deel WHERE sleutel=? AND deel=?'),
    wisAlles: db.prepare('DELETE FROM kv_deel WHERE sleutel=?'),
    merk: db.prepare('INSERT INTO kv_deel_merk(sleutel) VALUES(?) ON CONFLICT DO NOTHING'),
    rijen: db.prepare('SELECT deel, id, volg, val FROM kv_deel WHERE sleutel=?'),
    lees: db.prepare(LEES)
  });
  return s;
}

/* De rijen van een plan; de kopregel schrijft de aanroeper daarna zelf, in
   dezelfde transactie. Een plan zonder memo (`alles`) zet de collectie om:
   eerst elke oude rij weg, en de sleutel in kv_deel_merk, zodat vanaf deze
   commit de triggers elke hele blob op haar weigeren. */
function schrijf(db, p) {
  const s = st(db), k = p.sleutel;
  if (p.alles) { s.wisAlles.run(k); s.merk.run(k); }
  for (const d of p.wegDelen) s.wisDeel.run(k, d);
  for (const [d, id] of p.weg) s.wis.run(k, d, id);
  if (p.skeletNieuw) s.zet.run(k, SKELET, SKELET, 0, kluis.versleutelGebonden(p.skelet, aad(k, SKELET, SKELET)));
  for (const [d, id, v, t] of p.zet) s.zet.run(k, d, id, v, kluis.versleutelGebonden(t, aad(k, d, id)));
  return p.zet.length;
}

// Kopregel + rijen -> { tekst, memo }; zie ./deelrijen-plan.js.
const samenstel = (sleutel, kopTekst, rijen) => P.samenstel(sleutel, leesKop(kopTekst), delenVan(sleutel), rijen,
  (deel, id, val) => kluis.ontsleutelGebonden(val, aad(sleutel, deel, id)));

// De tekst van een memo: de basis van een samenvoeging na een externe wijziging.
function memoTekst(sleutel, m) {
  const rijen = [{ deel: SKELET, id: SKELET, val: m.skelet }];
  for (const [deel, { rij }] of m.delen) for (const [id, { t, v }] of rij) rijen.push({ deel, id, volg: v, val: t });
  return P.samenstel(sleutel, { delen: [...m.delen.keys()] }, delenVan(sleutel), rijen, (d, i, t) => t).tekst;
}

/* Het toetsorakel, alleen met RTG_DEELRIJEN_ORAKEL=1 (nooit op NODE_ENV): de
   lengte uit het plan is die van de bedoelde tekst, en na een commit stelt
   de schijf die tekst samen. `bedoeld` is lui: zonder orakel geen hele tekst. */
function orakel(db, sleutel, bedoeld, lengte) {
  if (process.env.RTG_DEELRIJEN_ORAKEL !== '1') return;
  const t = bedoeld();
  if (lengte !== t.length || (db && lees(db, sleutel)?.tekst !== t)) throw new Error('deelrijen-orakel: ' + sleutel + ' wijkt af');
}

// Moet dit plan schrijven? Ook een nieuw deel zonder leden telt.
const nodig = (p, m) => p.skeletNieuw || p.zet.length > 0 || p.weg.length > 0 || p.wegDelen.length > 0 || p.delen.some(d => !m.delen.has(d));

/* De leesbare tekst van een kv-sleutel uit een momentopname: samengesteld bij
   een kopregel, anders de ontsleutelde val. null bij geen rij of een grafsteen. */
function lees(db, sleutel) {
  const rijen = st(db).lees.all(sleutel), i = rijen.findIndex(r => r.deel === null);
  if (i < 0 || rijen[i].volg || rijen[i].val == null) return null;
  const [kv] = rijen.splice(i, 1);
  return isKop(kv.val) ? samenstel(sleutel, kv.val, rijen) : { tekst: kluis.ontsleutel(kv.val), memo: null };
}

module.exports = {
  KOP, SKELET, SCHEMA, LEES, registreer, geregistreerd: naam => register.has(naam), namen: () => [...register.keys()],
  isKop, maakKop, leesKop, aad, schrijf, samenstel, lees, memoTekst, orakel, bevestig: P.bevestig,
  // alle rijen van een sleutel: voor de terugleescontrole van de migratie, en weg bij een grafsteen
  rijen: (db, sleutel) => st(db).rijen.all(sleutel), wis: (db, sleutel) => { st(db).wisAlles.run(sleutel); },
  plan(sleutel, waarde, memo, ser) {
    const p = P.plan(sleutel, delenVan(sleutel), waarde, memo, ser);
    p.nodig = nodig(p, memo);
    return p;
  }
};

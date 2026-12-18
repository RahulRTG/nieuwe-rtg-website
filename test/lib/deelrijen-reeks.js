/* De seeded generator en het onafhankelijke orakel van de deelrijentoetsen
   (test/deelrijen-opslag.test.js op de codec, test/deelrijen-sqlite.test.js
   op de echte opslaglaag). Een plek, zodat beide toetsen dezelfde vormen
   raken en hetzelfde orakel gebruiken.

   DELEN is de synthetische registratie; de leden en het aantal gewijzigde
   leden komen uit de tekst en niet uit het memo van de motor. Geen
   Math.random: alles volgt uit het zaad. oudeLader is de lader van
   00471984, die een omgezette opslag moet weigeren.

   VREEMDE VORMEN (onderaan), voor de differentiele toets in
   test/deelrijen-sqlite.test.js: JSON.rawJSON (canoniek en niet), een toJSON
   (eigen en geerfd), en waarden die als trackerproxy in de ruwe target komen
   te staan. Die stappen werken op de levende collectie van een wereld en
   trekken uit hetzelfde zaad, zodat twee werelden met hetzelfde zaad dezelfde
   reeks lopen; zetTeller zet daarvoor de naamteller van de generator vast.
   Niet in de reeksen: een JSON.rawJSON met een rauwe losse surrogaat (zie
   de eigen toets daarvoor in test/deelrijen-sqlite.test.js). */
'use strict';

const DELEN = {
  proefNest: { lijst: 'lijst', kaart: 'kaart', 'diep.kaart': 'kaart', 'diep.lijst': 'lijst' },
  proefKaart: { '': 'kaart' },
  proefLijst: { '': 'lijst' }
};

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

/* ---------- de oudere lader ---------- */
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

/* ---------- vreemde vormen ---------- */
/* JSON.rawJSON zet zijn tekst letterlijk in de uitvoer. CANONIEK: de tekst komt
   na ontleden en opnieuw serialiseren letterlijk terug. ANDERS niet: '1.0'
   wordt 1, 1e400 wordt null (en na ontleden Infinity), -0 wordt 0, een escape
   wordt het teken, een groot geheel getal verliest cijfers. */
const RAUW_CANONIEK = ['1', '0', '-1', 'true', 'null', '"x"', '""', '"é"', '0.1', '1e+21', '123456789', '"\ud83d\ude00"'];
const RAUW_ANDERS = ['1.0', '1e400', '-1e400', '-0', '"\\u0041"', '1E2', '2.50', '1e21', '12345678901234567890',
  '9007199254740993', '-0.0', '"\\ud83d\\ude00"', '"\\/"', '100e-2'];
const rauw = (r, anders = r() < 0.6) => JSON.rawJSON(kies(r, anders ? RAUW_ANDERS : RAUW_CANONIEK));
// geerfd: van een klasse, en van een los prototype; beide lezen de sleutel die JSON.stringify meegeeft
class Stempel { constructor(n) { this.n = n; } toJSON(k) { return { n: this.n, onder: k }; } }
const ERF = { toJSON(k) { return { erf: k, n: this.n }; } };
// een eigen toJSON op een houder (kaart of lijst): de inhoud zonder de toJSON zelf
function houderToJSON() {
  if (Array.isArray(this)) return [...this];
  const { toJSON, ...rest } = this;
  return rest;
}
function vreemd(r) {
  const x = r(), n = Math.floor(r() * 9);
  if (x < 0.20) return rauw(r, true);
  if (x < 0.34) return rauw(r, false);
  if (x < 0.44) return { n, diep: [rauw(r)] };                                  // een rauwe tekst onder een lid
  if (x < 0.52) return new Stempel(n);
  if (x < 0.60) return { n, toJSON(k) { return { eigen: k, n: this.n }; } };     // eigen
  if (x < 0.66) return Object.assign(Object.create(ERF), { n });
  if (x < 0.71) return { toJSON() { return JSON.rawJSON('1.0'); } };             // een toJSON die een rauwe tekst geeft
  if (x < 0.75) return { toJSON() {} };                                          // valt weg in een kaart, null in een lijst
  if (x < 0.79) return { d: { r: rauw(r, false) }, toJSON() { return this.d; } }; // geeft een eigen deelobject terug
  if (x < 0.84) return new Date(n * 864e5);
  if (x < 0.89) return { in: { n, t: new Stempel(n), r: rauw(r) } };             // een toJSON en een rauwe tekst dieper
  return waarde(r, 2);                                                           // gewoon: zo verdwijnt een vreemde vorm weer
}
// Een kaart of lijst waar we in mogen schrijven: geen JSON.rawJSON (bevroren), geen klasse.
function open(v) {
  if (v === null || typeof v !== 'object' || Object.isFrozen(v)) return false;
  const p = Object.getPrototypeOf(v);
  return Array.isArray(v) || p === Object.prototype || p === null;
}
// Een willekeurige plek onder de wortel: [houder, sleutel]; sleutel null is "een nieuwe".
function plekIn(r, wortel) {
  let h = wortel;
  for (let d = 0; d < 4; d++) {
    const ks = Object.keys(h), dieper = ks.filter(k => open(h[k]));
    if (!dieper.length || r() < 0.4) return [h, ks.length && r() < 0.6 ? kies(r, ks) : null];
    h = h[kies(r, dieper)];
  }
  return [h, null];
}
function zetOp(r, h, k, v) {
  if (Array.isArray(h)) { if (k === null) h.push(v); else h[k] = v; }
  else zet(h, k === null ? kies(r, SLEUTELS) : k, v);
}
// Een vreemde vorm op een willekeurige diepte: als veld van het skelet, als deel, als lid of dieper.
function besmet(r, wortel) {
  const [h, k] = plekIn(r, wortel);
  if (r() < 0.12) zet(h, 'toJSON', houderToJSON);
  else zetOp(r, h, k, vreemd(r));
}
/* Gelezen verwijzingen opnieuw neergezet: via de tracker gelezen is een kaart of
   lijst een proxy, en in een vers objectletterlijk of een verse rij (filter,
   map, spread) blijft die proxy in de ruwe target staan. `d` is de bewaakte
   wortel van de wereld; de plek is de collectie zelf of een houder eronder. */
function herverpak(r, d, naam) {
  let h = d, k = naam;
  if (r() < 0.65 && open(d[naam])) {
    const [h2, k2] = plekIn(r, d[naam]);
    if (k2 !== null) { h = h2; k = k2; }
  }
  const v = h[k], x = r();
  if (Array.isArray(v)) {
    h[k] = x < 0.25 ? v.filter((_, i) => i % 3 !== 2) : x < 0.45 ? v.map(e => e) : x < 0.65 ? [...v, { in: v[0] }]
      : x < 0.8 ? v.slice().reverse() : x < 0.9 ? v.concat([{ n: 1 }]) : [v];
  } else if (v !== null && typeof v === 'object' && open(v)) {
    const ks = Object.keys(v);
    h[k] = x < 0.35 ? { ...v } : x < 0.55 ? Object.fromEntries(Object.entries(v)) : x < 0.75 ? { ...v, in: { diep: v[ks[0]] } }
      : x < 0.9 ? Object.fromEntries(ks.slice(0, 2).map(s => [s, v[s]])) : { a: v, b: 2 };
  } else if (open(h) && h !== d) zetOp(r, h, k, { was: v });
}
// Vreemde vormen weg: de hele collectie als gewone JSON, of een sleutel gewist.
function ontsmet(r, d, naam) {
  if (r() < 0.5) {
    const t = JSON.stringify(d[naam]), na = typeof t === 'string' ? JSON.parse(t) : null;
    if (na !== null && typeof na === 'object') d[naam] = na;
    return;
  }
  const [h, k] = plekIn(r, d[naam]);
  if (Array.isArray(h)) { if (h.length) h.pop(); } else if (k !== null) delete h[k];
  else delete h.toJSON;
}
/* Een stap van de differentiele toets op de levende collectie d[naam]. Een
   bevroren JSON.rawJSON of een lijst met een toJSON laat een gewone mutatie
   soms gooien; dat is dan in elke wereld dezelfde halve stap. `merk`: een nog
   niet gebruikte naam, voor een lid dat erbij komt en in de tekst staat (zetMerk). */
function vreemdeStap(r, d, naam, merk) {
  const x = r();
  let wat = x < 0.3 ? 'gewoon' : x < 0.58 ? 'besmet' : x < 0.82 ? 'herverpak' : 'ontsmet';
  try {
    if (wat === 'gewoon') { const nu = d[naam], na = muteer(r, naam, nu); if (na !== nu) d[naam] = na; }
    else if (wat === 'besmet') besmet(r, d[naam]);
    else if (wat === 'herverpak') herverpak(r, d, naam);
    else ontsmet(r, d, naam);
  } catch (e) {
    if (!(e instanceof TypeError)) throw e;
    wat += ' (gooide)';
  }
  if (merk !== undefined && zetMerk(d, naam, merk)) wat += ' (merk verlegd)';
  return wat;
}
/* Een lid dat erbij komt EN in de tekst staat: in de kaart van een nest als die er is, anders in de
   wortel. Houdt iets het uit de tekst, dan volgt de volgende plek, tot het er staat:
   - de kaart is zelf een vreemde vorm met een toJSON: het merk komt ook in de wortel;
   - de wortel draagt een eigen toJSON: die gaat weg;
   - de wortel erft een toJSON (merge3 zet een eigen sleutel '__proto__' als prototype neer, zie
     server/db/merge.js): de collectie wordt een verse met alleen het merk.
   Geeft true als de eerste plek niet genoeg was. De differentiele toets rekent op een save die schrijft.
   Is de tekst niet te maken (JSON.stringify gooit een TypeError, en de save dan ook), dan blijft het
   bij de eerste plek. */
function zetMerk(d, naam, merk) {
  const c = d[naam], k = open(c) && !Array.isArray(c) && open(c.kaart) && !Array.isArray(c.kaart) ? c.kaart : c;
  const zetIn = h => { if (Array.isArray(h)) h.push({ merk }); else zet(h, merk, { merk }); };
  const staatErin = () => {
    try { return String(JSON.stringify(d[naam])).includes('"merk":' + JSON.stringify(merk)); }
    catch (e) { if (e instanceof TypeError) return null; throw e; }
  };
  zetIn(k);
  if (staatErin() !== false) return false;
  if (k !== c) zetIn(c);
  if (staatErin() === false) delete c.toJSON;
  if (staatErin() === false) d[naam] = Array.isArray(c) ? [{ merk }] : { [merk]: { merk } };
  if (staatErin() === false) throw new Error('zetMerk: ' + merk + ' komt niet in de tekst van ' + naam);
  return true;
}

module.exports = { DELEN, zaad, kies, zet, waarde, collectie, muteer, leden, telGewijzigd, aantalLeden, isIndex, oudeLader,
  vreemd, besmet, herverpak, ontsmet, vreemdeStap, zetMerk, zetTeller: n => { teller = n; }, RAUW_CANONIEK, RAUW_ANDERS };

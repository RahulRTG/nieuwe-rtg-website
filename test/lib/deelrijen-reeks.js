/* De seeded generator en het onafhankelijke orakel van de deelrijentoetsen
   (test/deelrijen-opslag.test.js op de codec, test/deelrijen-sqlite.test.js
   op de echte opslaglaag). Een plek, zodat beide toetsen dezelfde vormen
   raken en hetzelfde orakel gebruiken.

   DELEN is de synthetische registratie; de leden en het aantal gewijzigde
   leden komen uit de tekst en niet uit het memo van de motor. Geen
   Math.random: alles volgt uit het zaad. oudeLader is de lader van
   00471984, die een omgezette opslag moet weigeren. */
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

module.exports = { DELEN, zaad, kies, zet, waarde, collectie, muteer, leden, telGewijzigd, aantalLeden, isIndex, oudeLader };

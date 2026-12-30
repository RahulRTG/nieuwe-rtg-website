/* School (deelmodule): van de tekencodes in een pdf naar leesbare letters. Hoort
   bij ./invoer-pdf.js.

   Een pdf bewaart geen tekst maar plaatjes van letters met een nummer. Meestal
   zegt het bestand welke letter erbij hoort. Doet het dat niet, dan geven wij het
   vervangteken en raden wij niet: een verkeerde letter in een som is erger dan
   een zichtbaar gat. */
'use strict';
const { Lezer, Naam, Tekst, Woord, EINDE } = require('./pdf-objecten');

const ONBEKEND = '\uFFFD', MAX_KAART = 70000;
const win = new TextDecoder('windows-1252'), mac = new TextDecoder('macintosh');
const rij = (d) => Array.from({ length: 256 }, (_, i) => i < 32 ? '' : d.decode(Uint8Array.of(i)));
const WIN = rij(win), MAC = rij(mac);
const STANDAARD = WIN.slice();
('39\u2019 96\u2018 161¡ 162¢ 163£ 164\u2044 165¥ 166\u0192 167§ 168¤ 169\' 170\u201C 171« 172\u2039 173\u203A 174\uFB01 175\uFB02 177\u2013 178\u2020 179\u2021 180· 182¶ 183\u2022 184\u201A 185\u201E 186\u201D 187» 188\u2026 189\u2030 191¿ 193` 194´ 195\u02C6 196\u02DC 197¯ 198\u02D8 199\u02D9 200¨ 202\u02DA 203¸ 205\u02DD 206\u02DB 207\u02C7 208\u2014 225Æ 227ª 232\u0141 233Ø 234\u0152 235º 241æ 245\u0131 248\u0142 249ø 250\u0153 251ß')
  .split(' ').forEach(x => { const m = /^(\d+)(.)$/u.exec(x); STANDAARD[Number(m[1])] = m[2]; });

/* Namen van letters. De samengestelde (eacute, Udieresis) worden gemaakt en
   niet opgesomd. */
const GLYF = Object.create(null);
('space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at')
  .split(' ').forEach((n, i) => { GLYF[n] = String.fromCharCode(32 + i); });
('bracketleft[ backslash\\ bracketright] asciicircum^ underscore_ grave` braceleft{ bar| braceright} asciitilde~ quoteleft\u2018 quoteright\u2019 quotedblleft\u201C quotedblright\u201D quotesinglbase\u201A quotedblbase\u201E guillemotleft« guillemotright» guilsinglleft\u2039 guilsinglright\u203A ' +
 'endash\u2013 emdash\u2014 minus\u2212 bullet\u2022 periodcentered· ellipsis\u2026 dagger\u2020 daggerdbl\u2021 section§ paragraph¶ degree° plusminus± multiply× divide÷ Euro\u20AC sterling£ yen¥ cent¢ copyright© registered® trademark\u2122 onehalf½ onequarter¼ threequarters¾ onesuperior¹ twosuperior² threesuperior³ ' +
 'exclamdown¡ questiondown¿ germandbls\u00DF ae\u00E6 AE\u00C6 oe\u0153 OE\u0152 oslash\u00F8 Oslash\u00D8 eth\u00F0 Eth\u00D0 thorn\u00FE Thorn\u00DE lslash\u0142 Lslash\u0141 dotlessi\u0131 ordfeminineª ordmasculineº mu\u00B5 fi\uFB01 fl\uFB02 ff\uFB00 ffi\uFB03 ffl\uFB04 fraction\u2044 perthousand\u2030 florin\u0192 ' +
 'lessequal\u2264 greaterequal\u2265 notequal\u2260 approxequal\u2248 infinity\u221E radical\u221A summation\u2211 integral\u222B partialdiff\u2202 Delta\u0394 Omega\u03A9 pi\u03C0 alpha\u03B1 beta\u03B2 gamma\u03B3 delta\u03B4 theta\u03B8 lambda\u03BB sigma\u03C3 omega\u03C9 arrowright\u2192 arrowleft\u2190 arrowup\u2191 arrowdown\u2193 arrowdblright\u21D2 element\u2208 ' +
 'nbspace\u00A0 sfthyphen\u00AD acute´ dieresis¨ macron¯ cedilla¸ brokenbar¦ currency¤ logicalnot¬ checkmark\u2713')
  .split(' ').forEach(x => { const m = /^([A-Za-z]+)(.)$/u.exec(x); if (m) GLYF[m[1]] = m[2]; });
const ACCENT = { acute: '\u0301', grave: '\u0300', circumflex: '\u0302', dieresis: '\u0308', tilde: '\u0303', ring: '\u030A', cedilla: '\u0327', caron: '\u030C', macron: '\u0304', breve: '\u0306', ogonek: '\u0328', dotaccent: '\u0307' };
function glyf(naam) {
  const n = naam.replace(/\.[a-z0-9]+$/i, '');
  if (/^[A-Za-z]$/.test(n)) return n;
  if (GLYF[n]) return GLYF[n];
  const u = /^(?:uni([0-9A-F]{4})|u([0-9A-F]{4,6}))$/i.exec(n);
  if (u) return punt(parseInt(u[1] || u[2], 16));
  const a = /^([A-Za-z])([a-z]+)$/.exec(n);
  return a && ACCENT[a[2]] ? (a[1] + ACCENT[a[2]]).normalize('NFC') : null;
}
function punt(n) { return n > 31 && n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : ''; }

const getal = (s) => { let n = 0; for (let i = 0; i < s.length && i < 4; i++) n = n * 256 + s.charCodeAt(i); return n; };
const alsUtf16 = (s) => Buffer.from(s, 'latin1').swap16().toString('utf16le').replace(/[\0-\x08\x0E-\x1F]/g, '');
const utf16 = (s) => s.length % 2 ? s : alsUtf16(s);

/* De omzettabel die een pdf bij een lettertype kan leveren. */
function kaartVan(b) {
  const l = new Lezer(b.toString('latin1'), 0, false), kaart = new Map(), lengtes = new Set();
  let stapel = [], stappen = 0;
  for (let v = l.waarde(); v !== EINDE && kaart.size < MAX_KAART; v = l.waarde()) {
    if (!(v instanceof Woord)) { stapel.push(v); continue; }
    const t = stapel; stapel = [];
    if (v.w === 'endcodespacerange') for (const x of t) { if (x instanceof Tekst) lengtes.add(x.s.length); }
    else if (v.w === 'endbfchar') { for (let i = 0; i + 1 < t.length; i += 2) if (t[i] instanceof Tekst && t[i + 1] instanceof Tekst) kaart.set(getal(t[i].s), utf16(t[i + 1].s)); }
    else if (v.w === 'endbfrange') for (let i = 0; i + 2 < t.length; i += 3) {
      if (!(t[i] instanceof Tekst) || !(t[i + 1] instanceof Tekst)) continue;
      const a = getal(t[i].s), z = Math.min(getal(t[i + 1].s), a + 65535), naar = t[i + 2];
      if ((stappen += Math.max(0, z - a)) > 1000000) break;
      if (Array.isArray(naar)) naar.forEach((x, j) => { if (x instanceof Tekst && a + j <= z) kaart.set(a + j, utf16(x.s)); });
      else if (naar instanceof Tekst && naar.s.length >= 2) {
        const kop = naar.s.slice(0, -2), eind = getal(naar.s.slice(-2));
        for (let c = a; c <= z && kaart.size < MAX_KAART; c++) { const e = eind + c - a; kaart.set(c, utf16(kop + String.fromCharCode((e >> 8) & 255, e & 255))); }
      } else if (naar instanceof Tekst) for (let c = a; c <= z; c++) kaart.set(c, naar.s);
    }
  }
  return { kaart, lengtes };
}

/* Een lettertype als functie: bytes -> [{ t, w, spatie }], met de breedte in
   duizendsten. */
function letters(doc, f) {
  const { haal, veld, inhoud } = doc, tu = veld(f, 'ToUnicode');
  const eigen = tu && tu.dict ? kaartVan(inhoud(tu) || Buffer.alloc(0)) : null;
  const naamVan = (v) => (v instanceof Naam ? v.n : '');
  const vet = /bold|black|heavy|demi/i.test(naamVan(veld(f, 'BaseFont')));

  if (naamVan(veld(f, 'Subtype')) === 'Type0') {
    const kind = haal((veld(f, 'DescendantFonts') || [])[0]), breed = new Map(), dw = veld(kind, 'DW');
    const w = veld(kind, 'W') || [];
    let ruimte = 1000000;
    for (let i = 0; i < w.length && ruimte > 0;) {
      const a = haal(w[i]), b = haal(w[i + 1]);
      if (Array.isArray(b)) { b.forEach((x, j) => breed.set(a + j, haal(x))); i += 2; }
      else { const c = haal(w[i + 2]); for (let k = a; k <= b && k - a < 65536 && ruimte-- > 0; k++) breed.set(k, c); i += 3; }
    }
    const enc = naamVan(veld(f, 'Encoding')), rechtop = /^Uni.*UTF16/.test(enc);
    const lees = (s) => {
      const uit = [];
      for (let i = 0; i + 1 < s.length; i += 2) {
        const c = getal(s.slice(i, i + 2)), t = eigen && eigen.kaart.has(c) ? eigen.kaart.get(c) : rechtop ? punt(c) : ONBEKEND;
        const b = breed.get(c);
        uit.push({ t, w: typeof b === 'number' ? b : typeof dw === 'number' ? dw : 1000, spatie: false });
      }
      return uit;
    };
    return { lees, vet };
  }

  const e = veld(f, 'Encoding'), basisNaam = naamVan(e) || naamVan(veld(e, 'BaseEncoding'));
  const symbool = ((veld(veld(f, 'FontDescriptor'), 'Flags') || 0) & 4) && !basisNaam;
  const tabel = (basisNaam === 'MacRomanEncoding' ? MAC : basisNaam === 'WinAnsiEncoding' ? WIN : naamVan(veld(f, 'Subtype')) === 'TrueType' ? WIN : STANDAARD).slice();
  const bekend = new Set();
  let code = 0;
  for (const x of veld(e, 'Differences') || []) {
    const v = haal(x);
    if (typeof v === 'number') code = v;
    else if (v instanceof Naam && code < 256) { const g = glyf(v.n); tabel[code] = g === null ? ONBEKEND : g; bekend.add(code); code++; }
  }
  const eerste = veld(f, 'FirstChar') || 0, breedtes = veld(f, 'Widths') || [], schaal = naamVan(veld(f, 'Subtype')) === 'Type3' ? ((veld(f, 'FontMatrix') || [0.001])[0] || 0.001) * 1000 : 1;
  const mist = veld(veld(f, 'FontDescriptor'), 'MissingWidth');
  const lees = (s) => Array.from(s, (_, i) => {
    const c = s.charCodeAt(i), b = haal(breedtes[c - eerste]);
    const t = eigen && eigen.kaart.has(c) ? eigen.kaart.get(c) : symbool && !bekend.has(c) ? ONBEKEND : tabel[c] || '';
    return { t, w: typeof b === 'number' ? b * schaal : typeof mist === 'number' && mist ? mist : 500, spatie: c === 32 };
  });
  return { lees, vet };
}

module.exports = { letters, glyf, kaartVan, ONBEKEND, alsUtf16 };

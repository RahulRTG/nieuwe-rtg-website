/* School (deelmodule): XML en HTML uit een ingevoerd bestand lezen. Hoort bij
   ./invoer-lezer.js.

   HET BESTAND KOMT VAN BUITEN. Er is geen parser die verwijzingen volgt of
   eigen entiteiten uitpakt: een DOCTYPE in XML wordt geweigerd. De lezer loopt
   alleen vooruit, met een grens op diepte, aantal en lengte van een tag, zodat
   een klein bestand de server niet lang bezig kan houden. */
'use strict';

const MAX_DIEP = 80, MAX_KNOPEN = 300000, MAX_TAG = 8000;
const NAAM = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', eacute: 'é', egrave: 'è', euml: 'ë', iuml: 'ï',
  ouml: 'ö', uuml: 'ü', aacute: 'á', oacute: 'ó', agrave: 'à', ccedil: 'ç', ndash: '\u2013', mdash: '\u2014', hellip: '…', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', bull: '•', middot: '·', times: '×', divide: '÷', deg: '°', plusmn: '±', le: '≤', ge: '≥', ne: '≠',
  minus: '−', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³', pi: 'π', radic: '√', copy: '©', shy: '' };

function fout(tekst) { const e = new Error(tekst); e.invoerFout = true; return e; }

const ontsnap = (t) => String(t).replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,8});/gi, (heel, e) => {
  if (e[0] !== '#') return Object.hasOwn(NAAM, e) ? NAAM[e] : heel;
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return n > 31 && n <= 0x10FFFF && !(n >= 0xD800 && n <= 0xDFFF) ? String.fromCodePoint(n) : ' ';
});

function alsTekst(buf) {
  if (buf.length > 1 && buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  if (buf.length > 1 && buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder('utf-16be').decode(buf);
  return new TextDecoder('utf-8').decode(buf); // haalt ook het merkteken vooraan weg
}

// waar deze tag ophoudt; een > tussen aanhalingstekens hoort bij de waarde
function eindeTag(s, a) {
  let q = '';
  for (let i = a + 1; i < s.length && i < a + MAX_TAG; i++) {
    const c = s[i];
    if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '>') return i;
  }
  return -1;
}
function attributen(kop) {
  const uit = Object.create(null);
  for (const m of kop.matchAll(/([A-Za-z_][\w:.-]{0,60})\s{0,9}=\s{0,9}(?:"([^"]*)"|'([^']*)')/g))
    uit[m[1].replace(/^.*:/, '').toLowerCase()] = ontsnap(m[2] === undefined ? m[3] : m[2]);
  return uit;
}
const naamVan = (kop) => ((/^\/?\s*([\w:.-]{1,80})/.exec(kop) || [])[1] || '').replace(/^.*:/, '');

/* Een boom van { naam, attr, kind }, waarin tekst een gewone string is. Namen
   staan zonder voorvoegsel: elk pakket kiest zijn eigen. */
function boom(xml) {
  const s = String(xml);
  if (/<!(DOCTYPE|ENTITY)/i.test(s)) throw fout('Dit bestand gebruikt een vorm van XML die wij om veiligheidsredenen niet lezen.');
  const wortel = { naam: '', attr: {}, kind: [] }, stapel = [wortel];
  let i = 0, n = 0;
  const kapot = () => fout('De inhoud van dit bestand is beschadigd.');
  while (i < s.length) {
    const a = s.indexOf('<', i), hier = stapel[stapel.length - 1];
    const t = s.slice(i, a < 0 ? s.length : a);
    if (t) hier.kind.push(ontsnap(t));
    if (a < 0) break;
    const speciaal = s.startsWith('<!--', a) ? '-->' : s.startsWith('<![CDATA[', a) ? ']]>' : s.startsWith('<?', a) ? '?>' : null;
    if (speciaal) {
      const b = s.indexOf(speciaal, a + 2);
      if (b < 0) throw kapot();
      if (speciaal === ']]>') hier.kind.push(s.slice(a + 9, b));
      i = b + speciaal.length; continue;
    }
    const b = eindeTag(s, a);
    if (b < 0) throw kapot();
    const kop = s.slice(a + 1, b);
    i = b + 1;
    if (kop[0] === '/') { if (stapel.length < 2 || stapel.pop().naam !== naamVan(kop)) throw kapot(); continue; }
    if (++n > MAX_KNOPEN || stapel.length > MAX_DIEP) throw fout('Dit bestand is te groot of te ingewikkeld om in te lezen.');
    const knoop = { naam: naamVan(kop), attr: attributen(kop), kind: [] };
    hier.kind.push(knoop);
    if (!kop.endsWith('/')) stapel.push(knoop);
  }
  if (stapel.length > 1) throw kapot();
  return wortel;
}
const kinderen = (k, naam) => (k ? k.kind : []).filter(x => x.naam === naam);
const eerste = (k, ...pad) => pad.reduce((x, naam) => x && kinderen(x, naam)[0], k) || null;
const tekstVan = (k) => !k ? '' : k.kind.map(x => typeof x === 'string' ? x : tekstVan(x)).join('');

const netjes = (t) => t.replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

/* HTML is zelden net XML, dus hier een aparte, vergevende lezer: alleen de
   leesbare tekst. Wat zonder opmaak iets ANDERS gaat betekenen, krijgt een
   teken (een macht) of een plek met een naam (een formule, een afbeelding). */
const OVER = ['script', 'style', 'head', 'template', 'noscript', 'svg', 'math', 'iframe', 'object', 'video', 'audio'];
const REGEL = /^(p|div|br|h[1-6]|li|ul|ol|tr|table|section|article|header|footer|blockquote|pre|dt|dd|hr|figure|figcaption)$/;
function htmlTekst(html) {
  const s = String(html), klein = s.toLowerCase(), mist = { afbeelding: 0, formule: 0, media: 0 };
  let uit = '', i = 0, open = 0, link = null;
  while (i < s.length) {
    const a = s.indexOf('<', i);
    uit += ontsnap(s.slice(i, a < 0 ? s.length : a)).replace(/\s+/g, ' ');
    if (a < 0) break;
    if (s.startsWith('<!--', a)) { const b = s.indexOf('-->', a + 4); if (b < 0) break; i = b + 3; continue; }
    if (!/[a-z/!?]/i.test(s[a + 1] || '')) { uit += '<'; i = a + 1; continue; } // een los teken, geen tag
    const b = eindeTag(s, a);
    /* Een tag zonder einde kost elke keer een zoektocht vooruit. Een paar mag;
       een pagina vol ervan hield de server negentien seconden bezig. */
    if (b < 0) { if (++open > 10) throw fout('Een pagina in dit bestand is beschadigd.'); i = a + 1; continue; }
    const kop = s.slice(a + 1, b), dicht = kop[0] === '/', naam = naamVan(kop).toLowerCase();
    i = b + 1;
    if (!dicht && OVER.includes(naam)) {
      if (naam === 'math') { mist.formule++; uit += ' [formule] '; }
      else if (['iframe', 'object', 'video', 'audio'].includes(naam)) { mist.media++; uit += ' [media] '; }
      if (kop.endsWith('/')) continue;
      const e = klein.indexOf('</' + naam, i);
      if (e < 0) break;
      const f = s.indexOf('>', e);
      if (f < 0) break;
      i = f + 1; continue;
    }
    if (naam === 'img' && !dicht) {
      const alt = (attributen(kop).alt || '').trim();
      mist.afbeelding++; uit += alt ? ' [afbeelding: ' + alt.slice(0, 200) + '] ' : ' [afbeelding] ';
    } else if (naam === 'sup' && !dicht) uit += '^';
    else if (naam === 'sub' && !dicht) uit += '_';
    else if (naam === 'td' || naam === 'th') { if (dicht) uit += ' | '; }
    else if (naam === 'a') {
      if (!dicht) link = attributen(kop).href || null;
      else { if (link && /^https:\/\//i.test(link)) uit += ' (' + link + ')'; link = null; }
    } else if (REGEL.test(naam)) uit += naam === 'li' && !dicht ? '\n• ' : '\n';
  }
  return { tekst: netjes(uit), mist };
}

module.exports = { fout, alsTekst, boom, kinderen, eerste, tekstVan, netjes, htmlTekst };

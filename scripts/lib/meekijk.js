'use strict';
/* MEEKIJKEN (CURE): wie werkt waar, en zit er iemand in hetzelfde werk?

   Dit bestand rekent alleen. Het krijgt per stuk werk de gewijzigde bestanden
   met hun patch en zegt per paar wat er samenvalt. Lezen van GitHub en van de
   werkbomen staat in codearchitect-meekijk.js. Er wordt niets bewaard.

   Zes uitkomsten, en ze worden niet opgeteld:
     gelijk      exact dezelfde wijziging in hetzelfde bestand: botst niet, maar
                 het werk staat dubbel of de ene tak bouwt op de andere;
     regels      dezelfde oude regels: dit botst bij het samenvoegen;
     bestand     hetzelfde bestand op andere plekken: samen nalezen;
     onbekend    hetzelfde bestand zonder leesbare patch: niet vast te stellen;
     afgeleid    een register met een generator: opnieuw afleiden, niet mengen;
     dubbel      VERMOEDEN van hetzelfde werk, ook in verschillende bestanden:
                 overgenomen regels of een nieuwe functie met dezelfde naam.
   Geen overlap bewijst niet dat twee stukken werk los van elkaar staan. */

const crypto = require('node:crypto');

const BRON = /\.(?:js|mjs|cjs|css|html|py|sh)$/;
const FUNCTIE = /^\s*(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)|^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^()]*\)\s*=>|[A-Za-z_$][\w$]*\s*=>)/;
/* Namen die in elk tweede script staan zeggen niets over dubbel werk. */
const ALLEDAAGS = new Set(['main', 'start', 'stop', 'lees', 'schrijf', 'meet', 'toon', 'laad', 'esc', 'api', 'el',
  'git', 'run', 'zet', 'open', 'sluit', 'teken', 'maak', 'init', 'render', 'load', 'save', 'get', 'set', 'post']);
const MIN_REGEL = 24, MIN_GEDEELD = 8, MIN_DEEL = 0.5, VERSIE_DEEL = 0.9;

/** Uit een patch: de oude regels die hij raakt, en wat hij toevoegt. */
function leesPatch(patch, { bron = true } = {}) {
  const regels = new Set(), nieuw = new Set(), functies = new Set(), weg = new Set();
  let oud = null;
  for (const r of String(patch || '').split('\n')) {
    const kop = /^@@ -(\d+)(?:,(\d+))? \+/.exec(r);
    /* Een hunk zonder oude regels ("-5,0") voegt in NA regel 5. */
    if (kop) { oud = Number(kop[1]) + (kop[2] === '0' ? 1 : 0); continue; }
    if (oud === null) continue;
    if (r[0] === '-') {
      regels.add(oud++);
      const f = FUNCTIE.exec(r.slice(1)); if (f) weg.add(f[1] || f[2]);
    } else if (r[0] === '+') {
      regels.add(oud);
      if (!bron) continue;
      const schoon = r.slice(1).trim().replace(/\s+/g, ' ');
      if (schoon.length >= MIN_REGEL && !/^(?:\/\/|\/\*|\*|#)/.test(schoon)) nieuw.add(schoon);
      const f = FUNCTIE.exec(r.slice(1)); if (f) functies.add(f[1] || f[2]);
    } else if (r[0] === ' ') oud++;
  }
  /* Een functie die op dezelfde plek alleen verandert, is geen nieuwe functie. */
  for (const naam of weg) functies.delete(naam);
  return { regels, nieuw, functies };
}

/** Een stuk werk: rijen { pad, patch } worden eenmaal gelezen. */
function stuk(werk, rijen, isAfgeleid = () => false) {
  const bestanden = new Map();
  for (const { pad, patch } of rijen) {
    const afgeleid = isAfgeleid(pad);
    bestanden.set(pad, { leesbaar: typeof patch === 'string' && patch !== '', afgeleid,
      merk: afgeleid || !patch ? null : crypto.createHash('sha256').update(String(patch).replace(/^@@.*$/gm, '@@')).digest('hex'),
      ...leesPatch(afgeleid ? '' : patch, { bron: BRON.test(pad) }) });
  }
  return { ...werk, bestanden };
}

const deel = (a, b) => [...a].filter((x) => b.has(x));
const samen = (w, veld) => new Set([...w.bestanden.values()].flatMap((b) => [...b[veld]]));

function dubbel(a, b) {
  const na = samen(a, 'nieuw'), nb = samen(b, 'nieuw'), gedeeld = deel(na, nb).length;
  const kleinste = Math.min(na.size, nb.size), aandeel = kleinste ? gedeeld / kleinste : 0;
  const functies = deel(samen(a, 'functies'), samen(b, 'functies')).filter((n) => n.length > 3 && !ALLEDAAGS.has(n)).sort();
  return { gedeeldeRegels: gedeeld, aandeel: Math.round(aandeel * 100) / 100, functies,
    /* Bijna alles van de een staat in de ander: een opvolger of momentopname, geen tweede ploeg. */
    versie: gedeeld >= MIN_GEDEELD && aandeel >= VERSIE_DEEL,
    vermoed: gedeeld >= MIN_GEDEELD && (aandeel >= MIN_DEEL || functies.length > 0) };
}

/* De een wijzigt een bestand dat gebruikt wat de ander wijzigt. Alleen bekend
   als die ander een vers werkmanifest in zijn PR heeft. */
const raakvlak = (a, b) => (a.opgave ? a.opgave.raakt : []).filter((p) => b.bestanden.has(p) && !b.bestanden.get(p).afgeleid);

/** Vergelijk twee stukken werk; null als er niets samenvalt. */
function vergelijk(a, b) {
  const uit = { a: a.naam, b: b.naam, gelijk: [], regels: [], bestand: [], onbekend: [], afgeleid: [], raakvlak: [...new Set([...raakvlak(a, b), ...raakvlak(b, a)])].sort(),
    dubbel: dubbel(a, b) };
  for (const [pad, x] of a.bestanden) {
    const y = b.bestanden.get(pad);
    if (!y) continue;
    if (x.afgeleid) uit.afgeleid.push(pad);
    else if (x.merk && x.merk === y.merk) uit.gelijk.push(pad);
    else if (!x.leesbaar || !y.leesbaar) uit.onbekend.push(pad);
    else (deel(x.regels, y.regels).length ? uit.regels : uit.bestand).push(pad);
  }
  const iets = uit.gelijk.length || uit.regels.length || uit.bestand.length || uit.onbekend.length || uit.afgeleid.length || uit.raakvlak.length || uit.dubbel.vermoed;
  return iets ? uit : null;
}

/** Takken met dezelfde kop zijn een stuk werk met meer namen. */
function bundel(stukken) {
  const perKop = new Map();
  for (const s of stukken) {
    const al = s.kop && perKop.get(s.kop);
    if (al) al.ookAls.push(s.naam); else perKop.set(s.kop || s.naam, { ...s, ookAls: [] });
  }
  return [...perKop.values()];
}

/** Alle paren, zwaarste eerst; met `mijn` alleen de paren van die tak. */
function paren(stukken, mijn = null) {
  const uit = [], van = (s) => !mijn || s.tak === mijn || s.ookAls && s.ookAls.includes(mijn);
  for (let i = 0; i < stukken.length; i++) for (let j = i + 1; j < stukken.length; j++) {
    if (!van(stukken[i]) && !van(stukken[j])) continue;
    /* Lokaal werk op een tak en de PR van die tak zijn hetzelfde werk. */
    if (stukken[i].tak && stukken[i].tak === stukken[j].tak) continue;
    const p = vergelijk(stukken[i], stukken[j]);
    if (p) uit.push(p);
  }
  return uit.sort((p, q) => q.regels.length - p.regels.length || q.dubbel.gedeeldeRegels - p.dubbel.gedeeldeRegels ||
    q.bestand.length - p.bestand.length || (p.a + p.b).localeCompare(q.a + q.b));
}

/** De momentopname die `codearchitect preflight --pr-snapshot` al verwacht. */
function snapshot(stukken, capturedAt) {
  return { capturedAt, pullRequests: stukken.filter((s) => s.pr).map((s) => ({ number: s.pr, branch: s.tak, head: s.kop,
    files: [...s.bestanden.keys()] })) };
}

module.exports = { leesPatch, stuk, vergelijk, bundel, paren, snapshot, MIN_GEDEELD, MIN_DEEL };

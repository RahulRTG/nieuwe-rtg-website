'use strict';
/* ============================================================================
   DE JOBGRAAF -- wie levert een download, en wat haalt die download op?

   HET GAT (stap 15). Een stap die na een download-artifact draait, kon hier
   nergens draaien: de lokale keten (scripts/lib/werkstroom.js) noemt hem
   `artefact` en laat hem staan, want de invoer komt van een andere job. Voor
   scripts/dekkingsvloer.js is die invoer de lcov van vier toetsscherven en zes
   ijkingen. De Slotsuite draait die benen al in de vorm van ci.yml; wat
   ontbrak, is de weg van hun werkruimte naar de map van de download. Deze
   module is die weg, en niets meer: een minimale artefactketen.

   TWEE VRAGEN, TWEE HELFTEN.
     makersVan   welke uploads kan een download in de keten ophalen, en is dat
                 elke keer dezelfde verzameling? Alleen als elke upload onder
                 het patroon van een job komt waar de downloadende job (via
                 needs, ook verder terug) op wacht, als die upload altijd
                 gebeurt wanneer zijn job slaagt, en als de downloadende job
                 alleen na het slagen van al die jobs draait. Anders hangt wat
                 er binnenkomt af van wie eerst klaar is, en dat speelt hier
                 niemand na: weigeren.
     ophalen     doe hier wat upload-artifact en download-artifact daar doen,
                 met de bestanden van een ronde: alles of niets. Een artefact
                 dat de keten niet zou maken (if-no-files-found: error zonder
                 bestanden), een bestand dat twee artefacten leveren, een map
                 die er al is of een bron buiten de ronde, en er wordt niets
                 geschreven.

   DE ACTIONS ALS TABEL (UPLOAD en DOWNLOAD hieronder). Per sleutel van `with`
   wat hij doet. Een sleutel die er niet in staat, of een waarde die er niet in
   staat, weigert: dan doet de action daar iets wat deze module niet weet.
   Gelezen uit upload-artifact v4 en later (findFilesToUpload) en
   download-artifact v4 en later, de versies die ci.yml vastpint:
     - de bestanden: per regel van `path` een zoekpad (het deel voor het eerste
       deel met * of ?) en daaronder wat past; een map neemt alles mee wat
       erin staat; `*` past ook op een naam met een punt vooraan;
     - verborgen: zonder include-hidden-files valt elk bestand of elke map met
       een punt vooraan weg, vanaf het zoekpad zelf (het laatste deel ervan)
       naar beneden; wat erboven ligt, kijkt de action niet na;
     - de wortel van het artefact: met meer dan een zoekpad (na het weglaten
       van dubbele en van zoekpaden onder een ander) hun gemeenschappelijke
       voorouder; met een zoekpad dat precies een bestand is en ook het enige
       gevonden bestand, zijn map; anders het zoekpad. Wat in het artefact
       staat, is het pad vanaf die wortel;
     - geen bestanden: met error zakt de stap, met warn of ignore slaagt hij
       en komt er GEEN artefact;
     - de download: elk artefact van deze run waarvan de naam op het patroon
       past; met merge-multiple alles in dezelfde map, anders elk in
       <path>/<naam>. Twee artefacten met hetzelfde bestand overschrijven
       elkaar in de keten in een volgorde die niemand vastlegt: hier weigert
       dat.

   WAT HIER NIET STAAT. Geen run-id, geen token, geen artefact van een andere
   run of commit: ophalen leest alleen uit de map van de ronde die het
   meekrijgt, en schrijft alleen in een nieuwe map daarbinnen.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const W = require('./werkstroom');

const UPLOAD = Object.freeze({
  name: { soort: 'naam' },
  path: { soort: 'paden' },
  /* Zonder bestanden komt er nooit een artefact; `zakt` zegt of de stap dan zakt. */
  'if-no-files-found': { soort: 'keuze', standaard: 'warn', waarden: { error: { zakt: true }, warn: { zakt: false }, ignore: { zakt: false } } },
  'include-hidden-files': { soort: 'vlag', standaard: false },
  'retention-days': { soort: 'geen invloed', waarom: 'hoe lang GitHub het artefact bewaart; binnen de run gelijk' },
  'compression-level': { soort: 'geen invloed', waarom: 'hoe hard de zip perst; de inhoud blijft gelijk' }
});
const DOWNLOAD = Object.freeze({
  pattern: { soort: 'patroon' },
  path: { soort: 'map' },
  'merge-multiple': { soort: 'vlag', standaard: false }
});

const vlag = v => v === undefined ? undefined : v === true || v === 'true' ? true : v === false || v === 'false' ? false : null;
const isActie = (stap, naam) => !!stap && typeof stap.uses === 'string' && new RegExp('^actions/' + naam + '@[0-9a-f]{40}$').test(stap.uses.trim());

/* Lees de `with` van een stap tegen een tabel. Geeft de waarden, met de
   standaard waar de YAML niets zet, of gooit met de sleutel die niet past. */
function leesMet(stap, tabel, wat) {
  const met = (stap && stap.with && typeof stap.with === 'object') ? stap.with : {};
  const uit = {};
  for (const [k, v] of Object.entries(met)) {
    if (k.startsWith('__')) continue;
    const regel = tabel[k];
    if (!regel) throw new Error(wat + ' zet ' + k + ', en die sleutel staat niet in de tabel (scripts/lib/jobgraaf.js)');
    if (regel.soort === 'vlag') {
      if (vlag(v) === null) throw new Error(wat + ' zet ' + k + ' op ' + JSON.stringify(v) + ', en dat is geen true of false');
      uit[k] = vlag(v);
    } else if (regel.soort === 'keuze') {
      if (!Object.hasOwn(regel.waarden, String(v))) throw new Error(wat + ' zet ' + k + ' op ' + JSON.stringify(v) + ', een waarde die niet in de tabel staat');
      uit[k] = String(v);
    } else uit[k] = typeof v === 'string' ? v : String(v);
  }
  for (const [k, regel] of Object.entries(tabel)) if (!(k in uit) && 'standaard' in regel) uit[k] = regel.standaard;
  return uit;
}

/* Een regel van `path`: relatief, binnen de werkruimte, en alleen * en ? binnen
   een deel. Geeft de delen. */
const VREEMD_PAD = /^\s*(?:!|\/|~)|\*\*|[[\]{}\\$`]/;
function padDelen(regel, wat) {
  const r = String(regel).trim();
  if (!r || VREEMD_PAD.test(r)) throw new Error(wat + ' noemt ' + JSON.stringify(r) + ': geen pad zonder raden (een uitsluiting, **, een klasse, een variabele of absoluut)');
  const delen = path.posix.normalize(r).replace(/\/+$/, '').split('/');
  if (delen.some(d => d === '..' || d === '.' || d === '')) throw new Error(wat + ' noemt ' + JSON.stringify(r) + ', buiten de werkruimte');
  return delen;
}

function uploadVan(stap, wat) {
  if (!isActie(stap, 'upload-artifact')) throw new Error(wat + ' is geen vastgepinde actions/upload-artifact');
  const met = leesMet(stap, UPLOAD, wat);
  const paden = String(met.path || '').split('\n').map(p => p.trim()).filter(Boolean);
  if (!paden.length) throw new Error(wat + ' noemt geen pad');
  for (const p of paden) padDelen(p, wat);
  return { naam: met.name === undefined ? 'artifact' : met.name, paden,
    geenBestanden: met['if-no-files-found'], verborgen: met['include-hidden-files'] };
}

/* Een patroon voor de naam van een artefact: letters, cijfers, . _ - en * of ?. */
function patroonVan(p, wat) {
  if (!/^[\w.*?-]+$/.test(String(p || ''))) throw new Error(wat + ' heeft geen patroon dat hier te lezen is: ' + JSON.stringify(p));
  return new RegExp('^' + String(p).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '[^/]*').replace(/\\\?/g, '[^/]') + '$');
}
function downloadVan(stap, wat) {
  if (!isActie(stap, 'download-artifact')) throw new Error(wat + ' is geen vastgepinde actions/download-artifact');
  const met = leesMet(stap, DOWNLOAD, wat);
  if (met.pattern === undefined) throw new Error(wat + ' haalt geen patroon op (een naam, een id of alles)');
  if (met.path === undefined) throw new Error(wat + ' zegt niet waar het neerkomt');
  const pad = padDelen(met.path, wat);
  if (pad.some(d => /[*?]/.test(d))) throw new Error(wat + ' heeft een doelmap met een patroon');
  return { pattern: met.pattern, patroon: patroonVan(met.pattern, wat), pad: pad.join('/'), samen: met['merge-multiple'] };
}

/* De jobs waar een job op wacht, ook verder terug. */
function voorgangers(jobs, jobId) {
  const uit = new Set();
  for (const stapel = [].concat((jobs[jobId] || {}).needs || []); stapel.length;) {
    const n = stapel.pop();
    if (!uit.has(n)) { uit.add(n); stapel.push(...[].concat((jobs[n] || {}).needs || [])); }
  }
  return uit;
}

/* De benen van een job, zoals GitHub de matrix uitvouwt: zonder matrix een. */
function benenVan(job, wat) {
  const m = W.matrixVan(job);
  if (!m) return [{}];
  if (m.fout) throw new Error(wat + ': ' + m.fout);
  let reeks = [{}];
  for (const [k, vs] of Object.entries(m.waarden)) reeks = reeks.flatMap(b => vs.map(v => Object.assign({}, b, { [k]: v })));
  return reeks;
}
const vulMatrix = (tekst, been) => String(tekst).replace(/\$\{\{\s*matrix\.([A-Za-z_][\w-]*)\s*\}\}/g, (x, n) => Object.hasOwn(been, n) ? been[n] : x);

/* Kan een naam (met expressies) onder het patroon vallen? Wat voor de eerste
   expressie staat, moet dan botsen met wat voor de eerste * of ? staat; zonder
   expressie is het gewoon passen. Dit vangt te veel en nooit te weinig. */
function kanPassen(naam, d) {
  if (!/\$\{\{/.test(naam)) return d.patroon.test(naam);
  const voor = naam.split('${{')[0];
  const vast = d.pattern.split(/[*?]/)[0];
  return voor.startsWith(vast) || vast.startsWith(voor);
}

const STATUS = /\b(?:always|failure|cancelled)\s*\(/;
const ALTIJD = new Set(['', 'always()', 'success()', '${{ always() }}', '${{ success() }}']);

/* WIE LEVERT DEZE DOWNLOAD? `doc` is de ontlede werkstroom, `consument` de job
   met de download, `stap` de download zelf. Geeft { download, makers }: per
   upload onder het patroon de job, de upload uit de tabel, en per been de naam
   van zijn artefact. Gooit waar de verzameling niet elke keer dezelfde is. */
function makersVan(doc, consument, stap) {
  const jobs = (doc && doc.jobs) || {};
  const job = jobs[consument];
  const wat = consument + ':' + ((stap && stap.__regel) || '?');
  if (!job) throw new Error('de job ' + consument + ' bestaat niet');
  const d = downloadVan(stap, 'de download ' + wat);
  if (STATUS.test(String(job.if || '')))
    throw new Error('de job ' + consument + ' draait ook als een job waar hij op wacht zakte (' + job.if + '), en dan is niet zeker wat er is geupload');
  const voor = voorgangers(jobs, consument);
  const makers = [];
  const namen = new Map();
  for (const [jobId, j] of Object.entries(jobs)) {
    for (const s of (j && Array.isArray(j.steps)) ? j.steps : []) {
      if (!s || typeof s.uses !== 'string' || !/^actions\/upload-artifact@/.test(s.uses.trim())) continue;
      const ruw = String((s.with || {}).name === undefined ? 'artifact' : s.with.name);
      if (!kanPassen(ruw, d)) continue;
      const waar = jobId + ':' + (s.__regel || '?');
      if (!voor.has(jobId))
        throw new Error('de upload ' + ruw + ' (' + waar + ') kan onder ' + d.pattern + ' vallen, en ' + consument + ' wacht niet op ' + jobId + ': dan hangt de download af van wie eerst klaar is');
      const up = uploadVan(s, 'de upload ' + waar);
      if (!ALTIJD.has(String(s.if === undefined ? '' : s.if).trim()))
        throw new Error('de upload ' + ruw + ' (' + waar + ') gebeurt niet altijd als zijn job slaagt (' + s.if + ')');
      if (j['continue-on-error'] !== undefined)
        throw new Error('de job ' + jobId + ' mag zakken (continue-on-error), en dan draait ' + consument + ' ook zonder zijn upload');
      const benen = [];
      for (const been of benenVan(j, 'de job ' + jobId)) {
        const naam = vulMatrix(ruw, been);
        if (/\$\{\{/.test(naam)) throw new Error('de upload ' + ruw + ' (' + waar + ') heeft een naam die hier niet uit te rekenen is');
        if (!d.patroon.test(naam)) continue;
        if (namen.has(naam)) throw new Error('twee benen uploaden ' + naam + ' (' + namen.get(naam) + ' en ' + waar + ')');
        namen.set(naam, waar);
        benen.push({ been, naam });
      }
      if (benen.length) makers.push({ job: jobId, stap: s, upload: up, benen });
    }
  }
  if (!makers.length) throw new Error('niets in deze werkstroom uploadt onder ' + d.pattern);
  return { download: d, makers };
}

/* ==========================================================================
   DE BESTANDEN VAN EEN UPLOAD, en de wortel van zijn artefact
   ========================================================================== */
const verborgenNaam = n => n.startsWith('.');
function bestandenVan(werkruimte, paden, verborgen) {
  const gevonden = new Set();
  const zoekpaden = [];
  const loop = (abs, rest) => {
    let st; try { st = fs.statSync(abs); } catch (e) { return; }
    if (!rest.length) {
      if (!st.isDirectory()) { gevonden.add(abs); return; }
      for (const n of fs.readdirSync(abs).sort()) if (verborgen || !verborgenNaam(n)) loop(path.join(abs, n), []);
      return;
    }
    if (!st.isDirectory()) return;
    const re = new RegExp('^' + rest[0].replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
    for (const n of fs.readdirSync(abs).sort()) if ((verborgen || !verborgenNaam(n)) && re.test(n)) loop(path.join(abs, n), rest.slice(1));
  };
  for (const regel of paden) {
    const delen = padDelen(regel, 'het pad');
    const g = delen.findIndex(x => /[*?]/.test(x));
    const vast = g < 0 ? delen : delen.slice(0, g);
    const zoek = path.join(werkruimte, ...vast);
    zoekpaden.push(zoek);
    if (!verborgen && vast.length && verborgenNaam(vast[vast.length - 1])) continue;
    loop(zoek, g < 0 ? [] : delen.slice(g));
  }
  /* Dubbele zoekpaden en zoekpaden onder een ander tellen niet (@actions/glob). */
  const uniek = [...new Set(zoekpaden)];
  const gebruikt = uniek.filter(z => !uniek.some(a => a !== z && z.startsWith(a + path.sep)));
  const bestanden = [...gevonden].sort();
  let wortel;
  if (gebruikt.length > 1) {
    const stukken = gebruikt.map(z => z.split(path.sep));
    let n = 0;
    while (stukken.every(s => n < s.length && s[n] === stukken[0][n])) n++;
    wortel = stukken[0].slice(0, n).join(path.sep) || path.sep;
  } else if (bestanden.length === 1 && gebruikt[0] === bestanden[0]) wortel = path.dirname(bestanden[0]);
  else wortel = gebruikt[0];
  return { wortel, bestanden: bestanden.map(b => ({ bron: b, pad: path.relative(wortel, b) })) };
}

/* ==========================================================================
   OPHALEN -- upload en download in een keer, alles of niets.

   `spec`: { ronde, doel, samen, artefacten: [{ naam, wortel, paden, verborgen,
   geenBestanden }] }. `wortel` is de werkruimte van het been dat uploadt.
   Geeft { ok, fout } of { ok, artefacten, bestanden }.
   ========================================================================== */
function binnen(ronde, p) {
  const r = path.relative(path.resolve(ronde), path.resolve(p));
  return !!r && !r.startsWith('..') && !path.isAbsolute(r);
}
function ophalen(spec) {
  const s = spec || {};
  const mis = fout => ({ ok: false, fout });
  if (typeof s.ronde !== 'string' || !path.isAbsolute(s.ronde)) return mis('de ronde is geen absoluut pad');
  if (typeof s.doel !== 'string' || !binnen(s.ronde, s.doel)) return mis('de map van de download ligt niet in de ronde ' + s.ronde);
  if (fs.existsSync(s.doel)) return mis(s.doel + ' bestaat al: wat erin staat, kwam niet uit deze ronde');
  const artefacten = Array.isArray(s.artefacten) ? s.artefacten : [];
  if (!artefacten.length) return mis('geen artefact om op te halen');
  const namen = new Set();
  const doelen = new Map();
  let gemaakt = 0;
  for (const a of artefacten) {
    if (!a || typeof a.naam !== 'string' || !/^[\w.-]+$/.test(a.naam)) return mis('een artefact zonder bruikbare naam');
    if (namen.has(a.naam)) return mis('twee artefacten heten ' + a.naam);
    namen.add(a.naam);
    if (typeof a.wortel !== 'string' || !binnen(s.ronde, a.wortel)) return mis(a.naam + ' komt niet uit deze ronde (' + a.wortel + ')');
    const keuze = UPLOAD['if-no-files-found'].waarden[a.geenBestanden];
    if (!keuze) return mis(a.naam + ': if-no-files-found ' + JSON.stringify(a.geenBestanden) + ' staat niet in de tabel');
    let b;
    try { b = bestandenVan(a.wortel, a.paden || [], a.verborgen === true); } catch (e) { return mis(a.naam + ': ' + e.message); }
    if (!b.bestanden.length) {
      if (keuze.zakt) return mis(a.naam + ': geen bestand voor ' + JSON.stringify((a.paden || []).join(', ')) + ', en dan zakt de upload in de keten');
      continue;
    }
    gemaakt++;
    for (const f of b.bestanden) {
      const naar = s.samen ? path.join(s.doel, f.pad) : path.join(s.doel, a.naam, f.pad);
      if (doelen.has(naar)) return mis(path.relative(s.doel, naar) + ' komt uit ' + doelen.get(naar).naam + ' en uit ' + a.naam +
        '; in de keten wint een van de twee, en welke legt niemand vast');
      doelen.set(naar, { naam: a.naam, bron: f.bron });
    }
  }
  for (const [naar, { bron }] of doelen) {
    fs.mkdirSync(path.dirname(naar), { recursive: true });
    fs.copyFileSync(bron, naar);
  }
  if (!doelen.size) fs.mkdirSync(s.doel, { recursive: true });
  return { ok: true, artefacten: gemaakt, bestanden: doelen.size };
}

/* Voor een stap van de Slotsuite: `node -e` met de spec als argument. */
function opdracht(json) {
  let r;
  try { r = ophalen(JSON.parse(json)); } catch (e) { r = { ok: false, fout: 'de spec is niet te lezen: ' + e.message }; }
  if (!r.ok) { console.error('ophalen zakt: ' + r.fout); process.exit(1); }
  console.log(r.artefacten + ' artefact(en), ' + r.bestanden + ' bestand(en) opgehaald');
}

module.exports = { UPLOAD, DOWNLOAD, leesMet, uploadVan, downloadVan, makersVan, voorgangers, benenVan, vulMatrix,
  bestandenVan, ophalen, opdracht };

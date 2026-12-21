'use strict';
/* ============================================================================
   WAT VAN NATURE ALLEEN IN DE KETEN KAN (eigenaarsbesluit D3, 21 december 2026)

   HET GAT. scripts/bewijsladder.js telde in `alleenKeten` alles wat hier niet
   draait, in een getal: een poort die hier niet draait omdat hij een artefact
   van een andere job leest (dat kan hier, als je die job ook draait), en een
   poort die een geheim van de keten nodig heeft of de live productie meet (dat
   kan hier nooit, en hier namaken is een ANDER experiment, BEWIJSMACHINE.md
   par. 6a). De ratel op dat getal vroeg zo het onmogelijke en verborg wat wel
   kan.

   HET BESLUIT. Splitsen. `alleenKeten` telt alleen nog wat hier KAN draaien maar
   het nog niet doet; `ketenEigen` telt wat van nature alleen in de keten kan.
   Hun som is het oude getal en staat er altijd naast, zodat de splitsing nooit
   als daling leest. Elk keten-eigen doel draagt een klasse uit de GESLOTEN
   verzameling hieronder, en die klasse moet uit zijn rijen te BEWIJZEN zijn.

   STRENG, EN ZO STAAT HET HIER:
     - een doel met een rij die hier draait (draait, gedekt, dubbel), of dat de
       Slotsuite hier in een andere vorm draait, kan hier draaien: geen klasse;
     - een doel zonder rij in de keten bewijst niets: geen klasse;
     - elke rij van het doel, ook een weggevallen tweeling, moet DEZELFDE klasse
       bewijzen. Een rij zonder klasse is lokaliseerbaar (een artefact uit
       dezelfde run, een voorziening, een tweede checkout, een andere vorm, de
       inrichting van een job, een runnerwaarde die D4 mag herleiden, een
       stapvoorwaarde, enzovoort), en dan blijft het doel in alleenKeten;
     - een besluit dat nog open staat, telt als lokaliseerbaar: codeql-verdict
       (D5) en de GITHUB_ACTIONS-grendel van mutationproof (D7) hebben hier geen
       klasse. Alleen macOS (D8) valt in `platform`, en dat zolang het profiel
       geen `platform:macos` kent.
   Wat een rij bewijst, staat er bij: een klasse zonder bewijs bestaat niet.

   DE RESTLIJST. Twee klassen staan niet in de rijen: dat een doel de live
   productie bevraagt, of de duur van de GitHub-runners meet. Die staan in
   RESTLIJST, per doel met een reden, met de vorm van de rij die het bewijs
   draagt, en met letterlijke code (zonder commentaar, scripts/lib/bron.js) die
   het bewijs IS. Verdwijnt die code, of krijgt het doel een rij in een andere
   vorm, dan bewijst de rij niets meer en valt het doel terug in alleenKeten;
   test/bewijsladder.test.js zakt dan op de dode regel. De lijst is klein en
   blijft dat: een nieuwe regel is een besluit, geen gemak.
   ========================================================================== */
const fs = require('fs');
const path = require('path');
const W = require('./werkstroom');
const W_RS = require('./runnersluiting');
const { zonderCommentaar } = require('./bron');

const WORTEL = path.join(__dirname, '..', '..');

/* DE GESLOTEN VERZAMELING, in deze volgorde: bewijzen de rijen er meer dan een,
   dan draagt het doel de eerste. */
const KLASSEN = Object.freeze({
  geheim: 'elke rij krijgt van de keten een geheim of het token, en gebruikt het: in de opdracht, of de code die de rij laadt leest de naam waarin het staat',
  'vorige-run': 'elke rij gebruikt een invoer die een andere run noemt (inputs.ci_run of inputs.previous_*), in de opdracht of in de code die hij laadt',
  platform: 'elke rij draait in een job op macos-* of windows-*, een platform dat niet in het profiel staat (D8 is niet besloten)',
  productie: 'het doel bevraagt de live productie van RTG (restlijst: de rij en de code dragen het bewijs)',
  runner: 'het doel meet de duur van de GitHub-runners van deze run (restlijst: de rij en de code dragen het bewijs)',
  'producent-keten': 'elke rij leest een bestand dat een eerdere stap van zijn job maakt, en elke opdracht van die stap die het pad noemt, is van een doel dat zelf keten-eigen is'
});

const LIVE = Object.freeze({ RTG_LIVE_URL: '${{ vars.RTG_LIVE_URL }}' });
const DUUR = Object.freeze({ pattern: 'toetsduur-*', path: 'duurmetingen' });
const RESTLIJST = Object.freeze({
  'scripts/publieke-tls-proef.js': Object.freeze({ klasse: 'productie',
    waarom: 'meet TLS, DNS en de release van de live productie van buitenaf; het adres is vars.RTG_LIVE_URL, en een lokale server is geen publieke domeinnaam',
    rij: { werkstroom: 'live-monitor.yml', opdracht: /^node scripts\/publieke-tls-proef\.js "\$RTG_LIVE_URL"(?:\s|$)/, env: LIVE },
    bron: [{ bestand: 'scripts/publieke-tls-proef.js', tekst: 'if (/^https?:\\/\\//.test(arg) && !uit.appUrl) uit.appUrl = arg;' },
      { bestand: 'scripts/lib/publieke-tls-proef.js', tekst: "if (net.isIP(url.hostname) || url.hostname === 'localhost' || !url.hostname.includes('.'))" }] }),
  'scripts/sonde.js': Object.freeze({ klasse: 'productie',
    waarom: 'meet de kritieke reizen van de live productie van buitenaf; het adres is vars.RTG_LIVE_URL, en zonder adres meet hij een andere server (127.0.0.1)',
    rij: { werkstroom: 'live-monitor.yml', opdracht: /^node scripts\/sonde\.js "\$RTG_LIVE_URL"(?:\s|$)/, env: LIVE },
    bron: [{ bestand: 'scripts/sonde.js', tekst: 'const BASIS = (args.find(a => /^https?:\\/\\//.test(a))' }] }),
  'scripts/toetsduur.js': Object.freeze({ klasse: 'runner',
    waarom: 'schrijft de duur die de toetsscherven op de runners van deze run maten, en de verdeler van de keten weegt daarop; een meting hier is een andere populatie',
    rij: { werkstroom: 'ci.yml', opdracht: /^node scripts\/toetsduur\.js \$gevonden(?:\s|$)/, stap: 'find duurmetingen -name .toetsduur', download: DUUR },
    bron: [{ bestand: 'scripts/toetsduur.js', tekst: "waar: process.env.GITHUB_ACTIONS ? 'ci' : 'lokaal'" },
      { bestand: 'scripts/lib/delen.js', tekst: "const REGISTER = path.join(__dirname, '..', '..', 'TOETSDUUR.json');" }] }),
  'scripts/gewichtdrift.js': Object.freeze({ klasse: 'runner',
    waarom: 'legt het duurregister naast de duur die de toetsscherven op de runners van deze run maten; een meting hier meet de afstand tussen deze machine en de runners',
    rij: { werkstroom: 'ci.yml', opdracht: /^node scripts\/gewichtdrift\.js \$gevonden(?:\s|$)/, stap: 'find duurmetingen -name .toetsduur', download: DUUR },
    bron: [{ bestand: 'scripts/gewichtdrift.js', tekst: "const REGISTER = path.join(WORTEL, 'TOETSDUUR.json');" },
      { bestand: 'scripts/gewichtdrift.js', tekst: "register = JSON.parse(fs.readFileSync(REGISTER, 'utf8'))" }] })
});

const HIER = ['draait', 'gedekt', 'dubbel'];
const plek = gat => gat.werkstroom + ':' + gat.regel;
const ANDERE_RUN = /(?<![\w.])inputs\s*\.\s*(?:ci_run|previous_[A-Za-z0-9_]+)\b/;
const expressies = tekst => [...String(tekst || '').matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map(m => m[1]);
/* `$NAAM` of `${NAAM}` in de opdracht: de shell geeft de waarde door. */
const noemtNaam = (opdracht, naam) => new RegExp('\\$(?:\\{' + naam + '\\}|' + naam + '(?![A-Za-z0-9_]))').test(String(opdracht || ''));

/* Welke omgevingsnamen de code leest die de rij laadt: zijn require-sluiting en
   wat een loper of starter daarin start (scripts/lib/runnersluiting.js), in code
   en niet in commentaar of tekst. */
const gelezen = new Map();
function leestNamen(gat, wortel) {
  const begin = W_RS.beginVan(gat, wortel);
  const sleutel = wortel + '\0' + begin.join('\n');
  if (gelezen.has(sleutel)) return gelezen.get(sleutel);
  const uit = new Set();
  for (const p of W_RS.metKinderen(wortel, begin)) {
    let bron = '';
    try { bron = fs.readFileSync(path.join(wortel, p), 'utf8'); } catch (e) { continue; }
    const c = W_RS.code(bron);
    for (const n of W.omgevingsNamen(c === null ? bron : c)) uit.add(n);
  }
  gelezen.set(sleutel, uit);
  return uit;
}
/* Gebruikt de rij een omgevingswaarde waarvan de expressie aan `past` voldoet?
   Dan zegt het terug welke naam en waar. */
function gebruiktWaarde(gat, wortel, past) {
  if (expressies(gat.opdracht).some(past)) return 'de opdracht zelf noemt hem';
  const namen = Object.entries(gat.env || {}).filter(([, v]) => typeof v === 'string' && expressies(v).some(past)).map(([k]) => k).sort();
  const inOpdracht = namen.find(n => noemtNaam(gat.opdracht, n));
  if (inOpdracht) return 'de opdracht geeft $' + inOpdracht + ' door';
  const leest = namen.length ? leestNamen(gat, wortel) : new Set();
  const inCode = namen.find(n => leest.has(n));
  return inCode ? 'de code die de rij laadt, leest ' + inCode : null;
}

const jobVan = (gat, werkstromen) => {
  const ws = (werkstromen || []).find(w => w.bestand === gat.werkstroom);
  return ws && ws.doc && ws.doc.jobs && gat.job ? ws.doc.jobs[gat.job] || null : null;
};
const stappenVan = job => (job && Array.isArray(job.steps) ? job.steps : []).filter(Boolean);

function platformVan(gat, ctx) {
  const job = jobVan(gat, ctx.werkstromen);
  const runsOn = job && job['runs-on'];
  const m = typeof runsOn === 'string' && /^(macos|windows)-[A-Za-z0-9.-]+$/i.exec(runsOn.trim());
  if (!m) return null;
  const os = m[1].toLowerCase();
  if ((ctx.profiel || []).includes('platform:' + os)) return null;
  return 'de job ' + gat.job + ' draait op runs-on ' + runsOn.trim() + ', en het profiel kent geen platform:' + os;
}

/* De code die het bewijs van een regel op de restlijst IS, zonder commentaar. */
function bronOntbreekt(regel, wortel) {
  for (const b of regel.bron || []) {
    let bron = null;
    try { bron = fs.readFileSync(path.join(wortel, b.bestand), 'utf8'); } catch (e) { /* weg: dan ontbreekt het bewijs */ }
    if (bron === null || !zonderCommentaar(bron).includes(b.tekst)) return b.bestand + ' bevat niet meer: ' + b.tekst;
  }
  return null;
}
function restRij(gat, regel, ctx) {
  const v = regel.rij;
  if (gat.werkstroom !== v.werkstroom || !v.opdracht.test(String(gat.opdracht || ''))) return null;
  for (const [naam, waarde] of Object.entries(v.env || {})) if ((gat.env || {})[naam] !== waarde) return null;
  const stappen = stappenVan(jobVan(gat, ctx.werkstromen));
  const i = stappen.findIndex(s => s.__regel === gat.regel && typeof s.run === 'string');
  if ((v.stap || v.download) && i < 0) return null;
  if (v.stap && !stappen[i].run.includes(v.stap)) return null;
  if (v.download && !stappen.slice(0, i).some(s => /download-artifact/.test(String(s.uses || '')) && s.with &&
    s.with.pattern === v.download.pattern && s.with.path === v.download.path)) return null;
  if (bronOntbreekt(regel, ctx.wortel || WORTEL)) return null;
  return regel.waarom;
}

/* Wat een rij op zichzelf bewijst: klasse naar bewijs. `producent-keten` hangt
   aan andere doelen en komt in deel(). */
function rijBewijs(r, ctx) {
  const gat = r.gat;
  const uit = new Map();
  const wortel = ctx.wortel || WORTEL;
  if (gat.geheim) {
    const g = gebruiktWaarde(gat, wortel, e => W.geheimIn('${{' + e + '}}'));
    if (g) uit.set('geheim', 'de keten geeft een geheim mee, en ' + g);
  }
  const a = gebruiktWaarde(gat, wortel, e => ANDERE_RUN.test(e));
  if (a) uit.set('vorige-run', 'een invoer noemt een andere run, en ' + a);
  const p = platformVan(gat, ctx);
  if (p) uit.set('platform', p);
  const regel = RESTLIJST[r.doel];
  const rest = regel ? restRij(gat, regel, ctx) : null;
  if (rest) uit.set(regel.klasse, rest);
  return uit;
}

/* Leest de rij een bestand dat alleen een keten-eigen doel maakt? Elke opdracht
   van de stap die het pad noemt, moet een rij zijn van een doel in `eigen`; een
   opdracht zonder rij (een cat, een echo) maakt het bewijs ongeldig. */
function producentKeten(r, ctx, eigen, alle) {
  const gat = r.gat;
  const stappen = stappenVan(jobVan(gat, ctx.werkstromen));
  for (const p of gat.producenten || []) {
    const stap = stappen.find(s => s.__regel === p.regel && typeof s.run === 'string');
    const vanStap = alle.filter(x => x.gat.werkstroom === gat.werkstroom && x.gat.job === gat.job && x.gat.regel === p.regel);
    if (!stap || !vanStap.length) continue;
    /* Het pad staat vanaf de wortel van de checkout; de stap noemt het vanaf
       zijn werkmap. */
    const pad = path.posix.relative(vanStap[0].gat.werkplaats && vanStap[0].gat.werkplaats.pad || '', p.pad);
    const noemt = new RegExp('(?:^|[\\s=\'"])(?:\\./)?' + pad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\s\'"])');
    const noemers = W.opdrachtenUit(stap.run).map(o => o.opdracht).filter(o => noemt.test(o));
    const doelen = noemers.map(o => (vanStap.find(x => x.gat.opdracht === o) || {}).doel);
    if (doelen.length && doelen.every(d => d && eigen.has(d)))
      return 'leest ' + p.pad + ', dat ' + gat.werkstroom + ':' + p.regel + ' maakt met ' + [...new Set(doelen)].join(' en ') +
        ', en dat is keten-eigen';
  }
  return null;
}

/* DE SPLITSING. `doelen` zijn de mechanismen die hier niet draaien, elk met zijn
   rijen uit het plan (ook de weggevallen), en of de Slotsuite hem hier in een
   andere vorm draait. Geeft per doel de klasse met het bewijs per rij, of null
   met de reden waarom het lokaliseerbaar is. */
function deel(doelen, ctx) {
  const c = Object.assign({ wortel: WORTEL, werkstromen: [], profiel: [] }, ctx || {});
  const uit = new Map();
  const kandidaat = [];
  for (const d of doelen) {
    const rijen = d.rijen || [];
    const hier = rijen.find(r => HIER.includes(r.stand));
    if (d.lokaal || hier) uit.set(d.doel, { klasse: null, waarom: hier ? plek(hier.gat) + ' draait hier' : 'het doel draait hier' });
    else if (d.slotsuite) uit.set(d.doel, { klasse: null, waarom: 'de Slotsuite draait het doel hier, in een andere vorm dan de keten' });
    else if (!rijen.length) uit.set(d.doel, { klasse: null, waarom: 'geen rij in de keten om een klasse uit te bewijzen' });
    else kandidaat.push({ doel: d.doel, rijen: rijen.map(r => ({ r, bewijs: rijBewijs(r, c) })) });
  }
  const alle = kandidaat.flatMap(k => k.rijen.map(x => x.r));
  const eigen = new Map();
  const gemeen = k => Object.keys(KLASSEN).find(kl => k.rijen.every(x => x.bewijs.has(kl)));
  /* Tot een vast punt: een doel komt erbij als zijn rijen het bewijzen, ook via
     een producent die net keten-eigen werd. Er gaat nooit iets af, dus de lus
     stopt; een kring zonder ander bewijs komt er nooit in. */
  for (let veranderd = true; veranderd;) {
    veranderd = false;
    for (const k of kandidaat) {
      if (eigen.has(k.doel)) continue;
      for (const x of k.rijen) {
        if (x.bewijs.has('producent-keten')) continue;
        const b = producentKeten(x.r, c, eigen, alle);
        if (b) x.bewijs.set('producent-keten', b);
      }
      const kl = gemeen(k);
      if (kl) { eigen.set(k.doel, kl); veranderd = true; }
    }
  }
  for (const k of kandidaat) {
    const kl = eigen.get(k.doel);
    if (kl) {
      const regel = RESTLIJST[k.doel];
      uit.set(k.doel, Object.assign({ klasse: kl }, regel && regel.klasse === kl ? { waarom: regel.waarom } : {},
        { rijen: [...new Map(k.rijen.map(x => [plek(x.r.gat) + ' ' + x.r.gat.opdracht,
          { rij: plek(x.r.gat), opdracht: x.r.gat.opdracht, bewijs: x.bewijs.get(kl) }])).values()] }));
      continue;
    }
    /* De reden noemt bij voorkeur een rij die hier niet draait om iets wat
       lokaal te maken is; een rij met een geheim dat hij niet zichtbaar leest,
       pas als er geen andere is. */
    /* Een weggevallen tweeling draagt geen oordeel van het plan: dan zijn eigen. */
    const soortVan = x => x.r.stand === 'voorziening' ? 'voorziening' : x.r.soortReden || (x.r.oordeel || W.oordeel(x.r.gat)).soortReden || x.r.stand;
    const los = k.rijen.filter(x => !x.bewijs.size).sort((a, b) => (a.r.gat.geheim ? 1 : 0) - (b.r.gat.geheim ? 1 : 0))[0];
    uit.set(k.doel, { klasse: null, waarom: !los ? 'de rijen bewijzen elk een klasse, maar niet dezelfde'
      : los.r.gat.geheim ? plek(los.r.gat) + ' krijgt een geheim, maar de opdracht en de code die hij laadt lezen het niet zichtbaar: geen bewijs'
        : plek(los.r.gat) + ' bewijst geen klasse (' + soortVan(los) + '): lokaliseerbaar' });
  }
  return uit;
}

module.exports = { KLASSEN, RESTLIJST, deel, rijBewijs, bronOntbreekt };

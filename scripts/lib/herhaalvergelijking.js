'use strict';

// Worktrees isoleren Git-staat, geen vijandige code. Voorstel is geen goedkeuring.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const { boom, bronBinding } = require('./ci-beleidsgrens');
const hash = x => createHash('sha256').update(x).digest('hex');
// CommonJS bewaart geladen code; een latere schijfversie is niet die uitvoerder.
const uitvoerderHash = hash(fs.readFileSync(__filename));
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const naam = x => typeof x === 'string' && /^[a-z][a-z0-9-]{0,63}$/.test(x);
const bestand = x => typeof x === 'string' && x.length > 0 && !/[\0\\\r\n]/.test(x) &&
  !path.posix.isAbsolute(x) && x.split('/').every(p => p && p !== '.' && p !== '..');
const regulier = x => x && x.type === 'blob' && ['100644', '100755'].includes(x.mode);
const git = (root, args, encoding = 'utf8') => {
  const uit = cp.execFileSync('git', ['-c', 'core.hooksPath=' + os.devNull, '--no-replace-objects', ...args], {
  cwd: root, encoding, timeout: encoding === null ? 10000 : 30000, maxBuffer: (encoding === null ? 1 : 8) * 1024 * 1024,
  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  stdio: ['ignore', 'pipe', 'pipe']
});
  return encoding === null ? uit : uit.trim();
};
const zelfde = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function budgetControle(b) {
  if (!b || !Number.isInteger(b.perProefMs) || b.perProefMs < 10 || b.perProefMs > 60000 ||
      !Number.isInteger(b.totaalMs) || b.totaalMs < b.perProefMs || b.totaalMs > 300000)
    throw new Error('Ongeldig uitvoeringsbudget.');
  return { ...b };
}

function planControle(root, plan, basis, instrument) {
  if (!plan || plan.formaat !== 'rtg-herhaalvergelijking-v1' || !sha(basis) ||
      !sha(instrument) || plan.basis !== basis || plan.instrument?.commit !== instrument)
    throw new Error('Basis en instrument vereisen afzonderlijk aangeleverde volledige commits.');
  if (plan.omgeving?.node !== process.version || plan.omgeving?.platform !== process.platform ||
      plan.omgeving?.arch !== process.arch) throw new Error('Uitvoeringsomgeving is niet gekwalificeerd.');
  const lijst = (xs, toets, max) => Array.isArray(xs) && xs.length > 0 && xs.length <= max &&
    xs.every(toets) && new Set(xs).size === xs.length;
  if (!lijst(plan.scope, bestand, 100) || !lijst(plan.garanties, naam, 32) ||
      !lijst(plan.maten, naam, 16)) throw new Error('Scope, garanties en maten moeten begrensd en uniek zijn.');
  if (!Array.isArray(plan.kandidaten) || !plan.kandidaten.length || plan.kandidaten.length > 3 ||
      plan.kandidaten.some(k => !k || !naam(k.id) || k.id === 'basis' || !sha(k.commit) || k.commit === basis) ||
      new Set(plan.kandidaten.map(k => k.id)).size !== plan.kandidaten.length ||
      new Set(plan.kandidaten.map(k => k.commit)).size !== plan.kandidaten.length)
    throw new Error('Vereist 1 tot 3 verschillende kandidaatcommits.');
  budgetControle(plan.budget);
  const bron = boom(root, basis), meter = boom(root, instrument);
  const bomen = new Map([['basis', bron]]);
  const p = plan.instrument.pad;
  if (!bestand(p) || !/\.c?js$/.test(p) || !regulier(meter.get(p)) || meter.get(p).sha !== plan.instrument.blob)
    throw new Error('Het vastgelegde meetinstrument ontbreekt of is gewijzigd.');
  for (const k of plan.kandidaten) {
    git(root, ['merge-base', '--is-ancestor', basis, k.commit]);
    const doel = boom(root, k.commit);
    bomen.set(k.id, doel);
    for (const n of new Set([...bron.keys(), ...doel.keys()])) {
      if (zelfde(bron.get(n), doel.get(n))) continue;
      if (!plan.scope.includes(n) || [bron.get(n), doel.get(n)].some(x => x && !regulier(x)))
        throw new Error('Wijziging buiten gekwalificeerde scope: ' + n);
    }
  }
  const inhoud = git(root, ['show', instrument + ':' + p], null);
  return { inhoud, hash: hash(inhoud), oorzaakproef: oorzaakOpzet(plan, bomen) };
}

// Vier bronbeelden: dezelfde ingreep, met en zonder een disjuncte contextwijziging.
function oorzaakOpzet(plan, bomen) {
  const p = plan.oorzaakproef;
  if (p === undefined) return null;
  const rollen = { basis: 'basis', ingreep: p?.ingreep, context: p?.context, combinatie: p?.combinatie };
  if (!p || typeof p.hypothese !== 'string' || !p.hypothese.trim() || p.hypothese.length > 500 ||
      new Set(Object.values(rollen)).size !== 4 || Object.values(rollen).some(id => !bomen.has(id)) ||
      !Array.isArray(p.garanties) || !p.garanties.length || new Set(p.garanties).size !== p.garanties.length ||
      [...p.garanties].some(g => !plan.garanties.includes(g)))
    throw new Error('Oorzaakproef vereist een hypothese, drie afzonderlijke rollen en geplande garanties.');
  const [basis, ingreep, context, combinatie] = Object.values(rollen).map(id => bomen.get(id));
  const paden = [...new Set([basis, ingreep, context, combinatie].flatMap(b => [...b.keys()]))].sort();
  const ingreepPaden = paden.filter(pad => !zelfde(basis.get(pad), ingreep.get(pad)));
  const contextPaden = paden.filter(pad => !zelfde(basis.get(pad), context.get(pad)));
  if (!ingreepPaden.length || !contextPaden.length || ingreepPaden.some(pad => contextPaden.includes(pad)))
    throw new Error('Oorzaakproef vereist twee niet-lege, disjuncte bronwijzigingen.');
  for (const pad of paden) {
    const verwacht = ingreepPaden.includes(pad) ? ingreep.get(pad) : context.get(pad);
    if (!zelfde(combinatie.get(pad), verwacht))
      throw new Error('Oorzaakproef bevat geen exacte combinatie: ' + pad);
  }
  return { hypothese: p.hypothese, garanties: p.garanties, rollen, ingreepPaden, contextPaden };
}

function oorzaakUitslag(opzet, kolommen, geldig) {
  if (!opzet) return null;
  const waarnemingen = Object.entries(opzet.rollen).map(([rol, id]) => {
    const k = kolommen.find(k => k.id === id);
    return { rol, commit: k?.commit ?? null, garanties: k?.uitslag?.garanties ?? null };
  });
  const volledig = geldig && kolommen.length === 4 && kolommen.every(bekend);
  const ondersteund = volledig && waarnemingen.every(w => opzet.garanties.every(g =>
    w.garanties[g] === (['ingreep', 'combinatie'].includes(w.rol) ? 'PASS' : 'FAIL')));
  return { ...opzet, waarnemingen,
    stand: !volledig ? 'ONVOLDOENDE_BEWIJS' : ondersteund ? 'ONDERSTEUND_BINNEN_PROEF' : 'WEERLEGD',
    causaleConclusie: false,
    grens: 'Alleen dit gecontroleerde broncontrast en deze garanties; geen algemene oorzaak of onafhankelijke goedkeuring.' };
}

// Onbekend is geen nul; garanties en maten worden nooit gesaldeerd.
function leesUitslag(tekst, plan) {
  const u = JSON.parse(tekst);
  const keys = (value, wanted) => value && typeof value === 'object' && !Array.isArray(value) &&
    zelfde(Object.keys(value).sort(), [...wanted].sort());
  if (!u || u.versie !== 1 || !keys(u.garanties, plan.garanties) || !keys(u.maten, plan.maten) ||
      Object.values(u.garanties).some(v => !['PASS', 'FAIL', 'UNKNOWN'].includes(v)) ||
      Object.values(u.maten).some(v => !Number.isFinite(v) || v < 0))
    throw new Error('Onvolledige of onbekende proefuitslag.');
  return u;
}

const bekend = k => k.stand === 'GEMETEN' && !Object.values(k.uitslag.garanties).includes('UNKNOWN');
function keuze(kolommen) {
  const basis = kolommen[0];
  if (!kolommen.every(bekend)) return { stand: 'ONVOLDOENDE_BEWIJS', voorstel: null };
  const geschikt = kolommen.slice(1).filter(k => Object.values(k.uitslag.garanties).every(v => v === 'PASS'));
  const beter = (a, b) => Object.keys(a.maten).every(k => a.maten[k] <= b.maten[k]) &&
    (Object.keys(a.maten).some(k => a.maten[k] < b.maten[k]) ||
      Object.keys(a.garanties).some(k => b.garanties[k] === 'FAIL' && a.garanties[k] === 'PASS'));
  const winst = geschikt.filter(k => beter(k.uitslag, basis.uitslag));
  if (!winst.length) return { stand: 'NIET_WIJZIGEN', voorstel: null };
  const beste = winst.filter(k => geschikt.every(andere => andere === k || beter(k.uitslag, andere.uitslag)));
  return beste.length === 1 ? { stand: 'VOORSTEL', voorstel: beste[0].id }
    : { stand: 'REVIEW_NODIG', voorstel: null };
}

// Gezamenlijk veranderen is een onderzoekssignaal, geen gemeenschappelijke oorzaak.
function oorzaakSignalen(kolommen) {
  if (kolommen.length < 2 || !kolommen.every(bekend)) return [];
  const groepen = new Map();
  for (const garantie of Object.keys(kolommen[0].uitslag.garanties).sort()) {
    const patroon = kolommen.map(k => k.uitslag.garanties[garantie]);
    if (!patroon.includes('PASS') || !patroon.includes('FAIL')) continue;
    const sleutel = JSON.stringify(patroon);
    if (!groepen.has(sleutel)) groepen.set(sleutel, { garanties: [],
      waarnemingen: kolommen.map((k, i) => ({ commit: k.commit, stand: patroon[i] })),
      verband: 'GELIJK_MEETPATROON', causaleConclusie: false });
    groepen.get(sleutel).garanties.push(garantie);
  }
  return [...groepen.values()].filter(g => g.garanties.length > 1);
}

// Herkwalificatie vereist een goede basis; geen onafhankelijke goedkeuring.
function behoud(kolommen) {
  if (!kolommen.every(bekend) ||
      Object.values(kolommen[0].uitslag.garanties).some(v => v !== 'PASS')) return 'ONVOLDOENDE_BEWIJS';
  return kolommen.slice(1).every(k => Object.values(k.uitslag.garanties).every(v => v === 'PASS') &&
    Object.keys(k.uitslag.maten).every(m => k.uitslag.maten[m] <= kolommen[0].uitslag.maten[m]))
    ? 'BEHOUDEN' : 'REGRESSIE';
}

function proef(script, worktree, tijdelijk, timeout) {
  return new Promise(resolve => {
    const start = performance.now();
    const kind = cp.spawn(process.execPath, [script, worktree], { cwd: tijdelijk, detached: process.platform !== 'win32',
      env: { PATH: process.env.PATH || '/usr/bin:/bin', HOME: tijdelijk, TMPDIR: tijdelijk, LANG: 'C.UTF-8' },
      stdio: ['ignore', 'pipe', 'pipe'] });
    let uit = '', fout = '', bytes = 0, reden = null;
    const stop = waarom => {
      reden = waarom;
      try { if (process.platform !== 'win32') process.kill(-kind.pid, 'SIGKILL'); else kind.kill('SIGKILL'); }
      catch (e) { if (e.code !== 'ESRCH') reden = e.message; }
    };
    const timer = setTimeout(() => stop('tijdslimiet'), timeout);
    for (const [stream, stdout] of [[kind.stdout, true], [kind.stderr, false]]) {
      stream.on('data', data => {
        bytes += data.length;
        if (bytes > 1024 * 1024) { stop('uitvoerlimiet'); return; }
        if (stdout) uit += data; else fout += data;
      });
    }
    kind.on('error', e => { reden = e.message; });
    kind.on('close', (code, signaal) => {
      clearTimeout(timer);
      resolve({ code, signaal, reden, uit, stderrHash: hash(fout), duurMs: performance.now() - start });
    });
  });
}

async function vergelijk({ root, plan, basis, instrument }) {
  const start = performance.now();
  // De aanroeper mag zijn plan wijzigen zonder deze uitvoering te veranderen.
  plan = structuredClone(plan);
  if (hash(fs.readFileSync(__filename)) !== uitvoerderHash || !bronBinding().geldig)
    throw new Error('Geladen meetbron gewijzigd; start een nieuw proces.');
  const meter = planControle(root, plan, basis, instrument);
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-herhaalvergelijking-'));
  const script = path.join(temp, 'instrument.cjs');
  const waarnemingen = [];
  fs.writeFileSync(script, meter.inhoud, { mode: 0o400 });
  try {
    for (const k of [{ id: 'basis', commit: basis }, ...plan.kandidaten].flatMap(k => [k, k])) {
      const worktree = path.join(temp, k.id), kolom = { ...k, stand: 'ONBEPAALD' };
      let gemaakt = false;
      try {
        if (performance.now() - start >= plan.budget.totaalMs) throw new Error('totaalbudget uitgeput');
        git(root, ['worktree', 'add', '--detach', worktree, k.commit]); gemaakt = true;
        const resterend = plan.budget.totaalMs - (performance.now() - start);
        if (resterend <= 0) throw new Error('totaalbudget uitgeput');
        const r = await proef(script, worktree, temp, Math.min(plan.budget.perProefMs, resterend));
        kolom.proces = { code: r.code, signaal: r.signaal, reden: r.reden, duurMs: r.duurMs,
          stdoutHash: hash(r.uit), stderrHash: r.stderrHash };
        if (r.reden || r.signaal || r.code !== 0) throw new Error('proefproces niet geslaagd');
        if (hash(fs.readFileSync(script)) !== meter.hash || git(worktree, ['rev-parse', 'HEAD']) !== k.commit ||
            git(worktree, ['status', '--porcelain', '--untracked-files=all'])) throw new Error('proefbron of instrument gewijzigd');
        kolom.uitslag = leesUitslag(r.uit, plan); kolom.stand = 'GEMETEN';
      } catch (e) { kolom.reden = e.message; }
      finally {
        if (gemaakt) {
          try { git(root, ['worktree', 'remove', '--force', worktree]); }
          catch (e) { kolom.stand = 'ONBEPAALD'; kolom.reden = 'worktreeherstel mislukt: ' + e.message; }
        }
      }
      waarnemingen.push(kolom);
      // Een gewijzigd instrument mag nooit bij de volgende proef worden gebruikt.
      if (hash(fs.readFileSync(script)) !== meter.hash) break;
    }
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  // Twee verse worktrees/processen per commit. Geen meerderheid, gemiddelde of
  // retry: iedere onbekende of afwijkende uitslag blokkeert de vergelijking.
  const kolommen = waarnemingen.filter((_, i) => i % 2 === 0).map((a, i) => {
    const b = waarnemingen[i * 2 + 1];
    const stabiel = b && [a, b].every(bekend) && ['garanties', 'maten'].every(soort =>
      Object.keys(a.uitslag[soort]).every(k => a.uitslag[soort][k] === b.uitslag[soort][k]));
    return stabiel ? a : { ...a, stand: 'ONBEPAALD', reden: 'herhaling ontbreekt, is onbekend of wijkt af' };
  });
  const bronLezer = bronBinding();
  const bronGeldig = hash(fs.readFileSync(__filename)) === uitvoerderHash && bronLezer.geldig;
  const duurMs = performance.now() - start, budget = { ...plan.budget,
    proevenMs: waarnemingen.reduce((s, k) => s + (k.proces?.duurMs || 0), 0), uitgeput: duurMs >= plan.budget.totaalMs };
  const geldig = !budget.uitgeput && bronGeldig &&
    waarnemingen.length === 2 * (plan.kandidaten.length + 1);
  const oordeel = geldig ? keuze(kolommen)
    : { stand: 'ONVOLDOENDE_BEWIJS', voorstel: null };
  return { formaat: plan.formaat, uitvoerderHash, bronLezer, basis, instrument: plan.instrument, planHash: hash(JSON.stringify(plan)),
    omgeving: plan.omgeving, node: process.version, duurMs, budget, waarnemingen, kolommen, oordeel,
    oorzaakSignalen: geldig ? oorzaakSignalen(kolommen) : [],
    oorzaakproef: oorzaakUitslag(meter.oorzaakproef, kolommen, geldig),
    behoud: geldig ? behoud(kolommen) : 'ONVOLDOENDE_BEWIJS', onafhankelijkeGoedkeuring: false };
}

module.exports = { budgetControle, planControle, leesUitslag, keuze, oorzaakSignalen, vergelijk };

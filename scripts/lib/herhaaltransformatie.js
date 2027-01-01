'use strict';

// Uitvoerbare reparatierecepten bij het herhaalpakket. Alleen in een tijdelijke
// worktree; het resultaat blijft een voorstel, ook wanneer alle proeven slagen.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const { boom, bronBinding } = require('./ci-beleidsgrens');
const { vergelijk, budgetControle } = require('./herhaalvergelijking');
const hash = x => createHash('sha256').update(x).digest('hex');
// CommonJS bewaart geladen code; een latere schijfversie is niet die uitvoerder.
const uitvoerderHash = hash(fs.readFileSync(__filename));
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const tekst = x => typeof x === 'string' && x.trim().length > 0;
const regulier = x => !x || (x.type === 'blob' && ['100644', '100755'].includes(x.mode));
const gelijk = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);
const git = (root, args, input, encoding = 'utf8') => {
  const uit = cp.execFileSync('git', ['-c', 'core.hooksPath=' + os.devNull, '--no-replace-objects', ...args], {
  cwd: root, encoding, input, timeout: 30000, maxBuffer: 8 * 1024 * 1024,
  env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  stdio: ['pipe', 'pipe', 'pipe']
  });
  return encoding === null ? uit : uit.trim();
};

// Deze koppeling vraagt bewijs op vijf gebieden; de inhoudelijke dekking van
// het gepinde instrument blijft een afzonderlijke reviewverantwoordelijkheid.
function retirement(regel, voor, na) {
  const paden = regel.paden.filter(p => voor.has(p) && !na.has(p));
  const eisen = ['dynamischeAanroepen', 'historischeGegevens', 'beveiliging', 'compatibiliteit', 'herstel'];
  const regels = regel.retirement ?? [];
  if (!Array.isArray(regels) || regels.length !== paden.length ||
      new Set(regels.map(r => r?.pad)).size !== paden.length)
    throw new Error('Retirement vereist behoudsbewijs per verwijderd bestand.');
  const garanties = [];
  for (const r of regels) {
    if (!paden.includes(r?.pad) || !r.garanties ||
        Object.keys(r.garanties).length !== eisen.length || eisen.some(e =>
          !Object.hasOwn(r.garanties, e) || !tekst(r.garanties[e]) ||
          !regel.proef?.garanties?.includes(r.garanties[e])) ||
        new Set(Object.values(r.garanties)).size !== eisen.length)
      throw new Error('Retirement vereist vijf afzonderlijke, geplande behoudsgaranties.');
    garanties.push(...Object.values(r.garanties));
  }
  return { paden, garanties: [...new Set(garanties)] };
}

function controleer(root, regel, basis) {
  if (!regel || regel.formaat !== 'rtg-herhaaltransformatie-v1' || !sha(basis) ||
      !sha(regel.voor) || !sha(regel.na) || regel.voor === regel.na ||
      !tekst(regel.oorzaak) || !tekst(regel.herstel) || !tekst(regel.uitzonderingen))
    throw new Error('Onvolledig reparatierecept.');
  if (!Array.isArray(regel.paden) || !regel.paden.length || regel.paden.length > 100 ||
      new Set(regel.paden).size !== regel.paden.length || regel.paden.some(p =>
        !tekst(p) || /[\0\\\r\n]/.test(p) || path.posix.isAbsolute(p) || p.split('/').some(s => !s || s === '.' || s === '..')))
    throw new Error('Ongeldige transformatiescope.');
  const voor = boom(root, regel.voor), na = boom(root, regel.na), huidig = boom(root, basis);
  git(root, ['merge-base', '--is-ancestor', regel.voor, regel.na]);
  if (!Array.isArray(regel.voorwaarden) || !regel.voorwaarden.length || regel.voorwaarden.length > 200 ||
      new Set(regel.voorwaarden.map(v => v?.pad)).size !== regel.voorwaarden.length)
    throw new Error('Expliciete, unieke bronvoorwaarden vereist.');
  for (const v of regel.voorwaarden) {
    if (!v || !tekst(v.pad) || !Object.hasOwn(v, 'object') || !regulier(voor.get(v.pad)) ||
        !gelijk(v.object, voor.get(v.pad)) || !gelijk(huidig.get(v.pad), voor.get(v.pad)))
      throw new Error('Bronvoorwaarde ontbreekt of is vervallen: ' + v?.pad);
  }
  for (const p of regel.paden) {
    if (!regel.voorwaarden.some(v => v.pad === p) || !regulier(na.get(p)) ||
        gelijk(voor.get(p), na.get(p))) throw new Error('Geen begrensde transformatie voor ' + p);
  }
  const behoud = retirement(regel, voor, na);
  // Letterlijke Git-paden, geen pathspecs of vrij aangeleverde shell/patchcode.
  const patch = git(root, ['diff', '--no-ext-diff', '--no-textconv',
    '--binary', '--full-index', regel.voor, regel.na, '--', ...regel.paden.map(p => ':(literal)' + p)],
  undefined, null);
  return { patch, na, huidig, behoud };
}

// Geen aangeleverd rapport vertrouwen: hetzelfde contrast opnieuw uitvoeren.
async function beproefOorzaak(root, regel, instrument, budget) {
  const p = regel.oorzaakproef;
  const lijstGelijk = (a, b) => Array.isArray(a) && Array.isArray(b) && gelijk([...a].sort(), [...b].sort());
  if (!p || p.basis !== regel.voor || !p.oorzaakproef ||
      p.oorzaakproef.hypothese !== regel.oorzaak || !Array.isArray(p.kandidaten) ||
      p.kandidaten.find(k => k?.id === p.oorzaakproef.ingreep)?.commit !== regel.na ||
      ['commit', 'pad', 'blob'].some(k => p.instrument?.[k] !== regel.proef.instrument?.[k]) ||
      !lijstGelijk(p.garanties, regel.proef.garanties) || !lijstGelijk(p.maten, regel.proef.maten))
    throw new Error('Oorzaakproef moet dezelfde voor/na-bron, hypothese, meter, garanties en maten gebruiken.');
  const bewijs = await vergelijk({ root, plan: { ...p, budget }, basis: regel.voor, instrument });
  if (!lijstGelijk(bewijs.oorzaakproef.ingreepPaden, regel.paden))
    throw new Error('Oorzaakproef moet de volledige reparatie-ingreep afdekken.');
  return bewijs;
}

async function voerUit({ root, regel, basis, instrument }) {
  const start = performance.now();
  // Recept en geneste proef blijven dezelfde opdracht gedurende alle fasen.
  regel = structuredClone(regel);
  const budget = budgetControle(regel?.proef?.budget);
  if (hash(fs.readFileSync(__filename)) !== uitvoerderHash || !bronBinding().geldig)
    throw new Error('Geladen meetbron gewijzigd; start een nieuw proces.');
  const rest = () => {
    const ms = Math.floor(budget.totaalMs - (performance.now() - start));
    if (ms < 10) throw new Error('receptbudget uitgeput');
    return ms;
  };
  const { patch, na, huidig, behoud } = controleer(root, regel, basis);
  if (!sha(instrument) || regel.proef?.instrument?.commit !== instrument)
    throw new Error('Meetinstrument moet afzonderlijk zijn vastgezet.');
  const oorzaakbudget = rest();
  const oorzaakbewijs = regel.oorzaakproef === undefined ? null : await beproefOorzaak(root, regel, instrument,
    { ...budget, perProefMs: Math.min(budget.perProefMs, oorzaakbudget), totaalMs: oorzaakbudget });
  if (oorzaakbewijs && oorzaakbewijs.oorzaakproef.stand !== 'ONDERSTEUND_BINNEN_PROEF') {
    const duurMs = performance.now() - start;
    return { formaat: regel.formaat, uitvoerderHash, bronLezer: bronBinding(), regelHash: hash(JSON.stringify(regel)),
      basis, kandidaat: null, bewijs: null, oorzaakbewijs, duurMs,
      budget: { ...budget, uitgeput: duurMs >= budget.totaalMs }, stand: 'NIET_TOEPASSEN',
      reden: 'De opnieuw uitgevoerde oorzaakproef ondersteunt dit recept niet.', onafhankelijkeGoedkeuring: false,
      herstel: 'Geen reparatiekandidaat gebouwd; oorzaakproeven gebruiken opgeruimde tijdelijke worktrees.' };
  }
  rest();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-herhaaltransformatie-'));
  let gemaakt = false, kandidaat;
  try {
    git(root, ['worktree', 'add', '--detach', temp, basis]); gemaakt = true;
    rest();
    git(temp, ['apply', '--check', '--index', '-'], patch);
    rest();
    git(temp, ['apply', '--index', '-'], patch);
    rest();
    const tree = git(temp, ['write-tree']);
    rest();
    kandidaat = git(temp, ['-c', 'user.name=RTG reparatieproef', '-c', 'user.email=proef@invalid',
      'commit-tree', tree, '-p', basis, '-m', 'Geisoleerde herhaaltransformatie; geen goedkeuring']);
    rest();
    const uit = boom(root, kandidaat);
    for (const p of new Set([...huidig.keys(), ...uit.keys(), ...regel.paden])) {
      const verwacht = regel.paden.includes(p) ? na.get(p) : huidig.get(p);
      if (!gelijk(uit.get(p), verwacht)) throw new Error('Transformatie wijzigde een onverwacht object: ' + p);
    }
  } finally {
    try { if (gemaakt) git(root, ['worktree', 'remove', '--force', temp]); }
    finally { fs.rmSync(temp, { recursive: true, force: true }); }
  }
  const resterend = rest();
  const plan = { ...regel.proef, budget: { ...budget,
    perProefMs: Math.min(budget.perProefMs, resterend), totaalMs: resterend },
    formaat: 'rtg-herhaalvergelijking-v1', basis, scope: regel.paden,
    kandidaten: [{ id: 'reparatie', commit: kandidaat }] };
  const bewijs = await vergelijk({ root, plan, basis, instrument });
  const bronLezer = bronBinding();
  const bronGeldig = hash(fs.readFileSync(__filename)) === uitvoerderHash && bronLezer.geldig;
  const duurMs = performance.now() - start, uitgeput = duurMs >= budget.totaalMs;
  const behouden = !uitgeput && (!behoud.paden.length || (bewijs.oordeel.stand !== 'ONVOLDOENDE_BEWIJS' && bewijs.kolommen.length === 2 &&
    bewijs.kolommen.every(k => k.stand === 'GEMETEN' && behoud.garanties.every(g => k.uitslag?.garanties?.[g] === 'PASS'))));
  return { formaat: regel.formaat, uitvoerderHash, bronLezer, regelHash: hash(JSON.stringify(regel)), patchHash: hash(patch),
    basis, kandidaat, bewijs, oorzaakbewijs, duurMs, budget: { ...budget, uitgeput }, retirement: { ...behoud, stand: !behoud.paden.length
      ? 'NIET_VAN_TOEPASSING' : behouden ? 'BEHOUDEN' : 'ONVOLDOENDE_BEWIJS' },
    stand: behouden && bronGeldig && bewijs.oordeel.stand === 'VOORSTEL'
      ? 'VOORSTEL' : 'NIET_TOEPASSEN',
    onafhankelijkeGoedkeuring: false,
    herstel: 'De werkboom en branch van de aanroeper zijn niet gewijzigd; tijdelijke worktrees zijn verwijderd.' };
}

module.exports = { controleer, voerUit };

'use strict';

// Historische waarnemingen via dezelfde vergelijker, geen bewijs van oorzaak.
const fs = require('node:fs');
const cp = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const { vergelijk, budgetControle, oorzaakSignalen } = require('./herhaalvergelijking');
const hash = x => createHash('sha256').update(x).digest('hex');
// CommonJS bewaart geladen code; een latere schijfversie is niet die uitvoerder.
const uitvoerderHash = hash(fs.readFileSync(__filename));
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const zelfdeUitslag = (a, b) => ['garanties', 'maten'].every(soort =>
  Object.keys(a[soort]).every(k => a[soort][k] === b[soort][k]));

function leesAfstamming(root, plan, basis, einde) {
  if (!plan || plan.formaat !== 'rtg-herhaalhistorie-v1' || !sha(basis) || !sha(einde) ||
      basis === einde || plan.basis !== basis || plan.einde !== einde)
    throw new Error('Historie vereist afzonderlijk vastgezette basis en einde.');
  const modus = plan.afstamming === undefined ? 'lineair' : plan.afstamming;
  if (!['lineair', 'alle-ouders'].includes(modus)) throw new Error('Onbekende afstamming.');
  const git = args => cp.execFileSync('git', ['--no-replace-objects', ...args], { cwd: root,
    encoding: 'utf8', timeout: 10000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'],
    env: Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))) }).trim();
  git(['merge-base', '--is-ancestor', basis, einde]);
  const regels = git(['rev-list', '--parents', '--topo-order', '--reverse', '--ancestry-path', '--max-count=25', basis + '..' + einde]).split('\n');
  if (!regels.length || regels.length > 24) throw new Error('Historie vereist 1 tot 24 opvolgende commits.');
  const commits = [basis], oudersPerCommit = [], gezien = new Set(commits);
  let lineair = true;
  for (const regel of regels) {
    const [commit, ...ouders] = regel.split(' ');
    if (!sha(commit) || gezien.has(commit) || !ouders.length || new Set(ouders).size !== ouders.length ||
        ouders.some(ouder => !sha(ouder)))
      throw new Error('Onvolledige Git-afstamming.');
    if (modus === 'lineair' && (ouders.length !== 1 || ouders[0] !== commits.at(-1)))
      throw new Error('Onvolledige of niet-lineaire historie; merges vereisen afzonderlijk onderzoek.');
    // --ancestry-path kan een zijouder vóór/buiten de basis weglaten. Die
    // ouder is dan niet gemeten: nooit stil een gedeeltelijke merge aanvaarden.
    if (ouders.some(ouder => !gezien.has(ouder)))
      throw new Error('Mergeouder buiten de vastgezette afstamming.');
    if (ouders.length !== 1 || ouders[0] !== commits.at(-1)) lineair = false;
    oudersPerCommit.push({ commit, ouders });
    commits.push(commit);
    gezien.add(commit);
  }
  if (commits.at(-1) !== einde) throw new Error('Historie bereikt het vastgezette einde niet.');
  return { commits, ouders: oudersPerCommit, lineair, modus };
}

function reeks(root, plan, basis, einde) {
  return leesAfstamming(root, plan, basis, einde).commits;
}

function overgangen(kolommen, ouders) {
  const perCommit = new Map(kolommen.map(k => [k.commit, k]));
  const uit = [];
  for (const rij of ouders) for (const ouder of rij.ouders) {
    const voor = perCommit.get(ouder), na = perCommit.get(rij.commit);
    const garanties = Object.keys(voor.uitslag.garanties).filter(g =>
      voor.uitslag.garanties[g] !== na.uitslag.garanties[g]).map(g => ({ garantie: g,
      van: voor.uitslag.garanties[g], naar: na.uitslag.garanties[g] }));
    const maten = Object.keys(voor.uitslag.maten).filter(m =>
      voor.uitslag.maten[m] !== na.uitslag.maten[m]).map(m => ({ maat: m,
      van: voor.uitslag.maten[m], naar: na.uitslag.maten[m] }));
    if (garanties.length || maten.length) uit.push({ voor: voor.commit, na: na.commit, garanties, maten });
  }
  return uit;
}

// Alleen volledig opnieuw gemeten kolommen: geen kalenderduur, oorzaak of
// voorspelde betrouwbaarheid. Een herhaalde basis uit een batch telt niet mee.
function herstelverloop(kolommen) {
  return Object.keys(kolommen[0].uitslag.garanties).map(garantie => {
    const stand = k => k.uitslag.garanties[garantie];
    const herstellingen = [];
    let actief = null;
    for (let i = 1; i < kolommen.length; i++) {
      const k = kolommen[i];
      if (stand(kolommen[i - 1]) === 'FAIL' && stand(k) === 'PASS') {
        actief = { hersteldOp: k.commit, laatstBehoudenOp: k.commit,
          behoudWaarnemingen: 0, teruggekeerdOp: null };
        herstellingen.push(actief);
      }
      if (!actief) continue;
      if (stand(k) === 'PASS') {
        actief.laatstBehoudenOp = k.commit;
        actief.behoudWaarnemingen++;
      } else {
        actief.teruggekeerdOp = k.commit;
        actief = null;
      }
    }
    return { garantie, basisStand: stand(kolommen[0]), eindStand: stand(kolommen.at(-1)),
      eersteFoutOp: kolommen.find(k => stand(k) === 'FAIL')?.commit ?? null,
      herstellingen, terugkeerAantal: herstellingen.filter(h => h.teruggekeerdOp !== null).length };
  });
}

// Volg uitsluitend PASS-paden vanaf iedere echte FAIL→PASS-ouderkant.
// Een merge kan behoud én nieuw herstel tonen; die oorsprongen salderen niet.
function herstelpaden(kolommen, ouders) {
  const perCommit = new Map(kolommen.map(k => [k.commit, k.uitslag.garanties]));
  const kanten = ouders.flatMap(rij => rij.ouders.map(voor => ({ voor, na: rij.commit })));
  return Object.keys(kolommen[0].uitslag.garanties).map(garantie => {
    const stand = commit => perCommit.get(commit)[garantie];
    const herstellingen = kanten.filter(k => stand(k.voor) === 'FAIL' && stand(k.na) === 'PASS').map(k => {
      const bereikbaar = new Set([k.na]), behoudKanten = [], terugkeerKanten = [];
      for (const kant of kanten) {
        if (!bereikbaar.has(kant.voor)) continue;
        if (stand(kant.na) === 'PASS') {
          bereikbaar.add(kant.na);
          behoudKanten.push(kant);
        } else terugkeerKanten.push(kant);
      }
      return { hersteldVan: k.voor, hersteldOp: k.na, behoudKanten, terugkeerKanten };
    });
    return { garantie, herstellingen };
  });
}

async function onderzoek({ root, plan, basis, einde, instrument }) {
  const start = performance.now();
  // De aanroeper mag zijn plan wijzigen zonder deze uitvoering te veranderen.
  plan = structuredClone(plan);
  if (hash(fs.readFileSync(__filename)) !== uitvoerderHash)
    throw new Error('Geladen meetbron gewijzigd; start een nieuw proces.');
  const { commits, ouders, lineair, modus } = leesAfstamming(root, plan, basis, einde);
  const metingen = [], kolommen = [];
  const b = budgetControle(plan.budget);
  let reden = null;
  for (let i = 1; i < commits.length; i += 3) {
    const rest = Math.floor(b.totaalMs - (performance.now() - start));
    if (rest < 10) { reden = 'totaalbudget uitgeput'; break; }
    const batch = { ...plan, formaat: 'rtg-herhaalvergelijking-v1',
      kandidaten: commits.slice(i, i + 3).map((commit, n) => ({ id: 'commit-' + (i + n), commit })),
      budget: { perProefMs: Math.min(b.perProefMs, rest), totaalMs: rest } };
    const r = await vergelijk({ root, plan: batch, basis, instrument });
    metingen.push(r);
    if (r.oordeel.stand === 'ONVOLDOENDE_BEWIJS' || r.kolommen.length !== batch.kandidaten.length + 1) {
      reden = 'onvolledige meting'; break;
    }
    // De herhaalde basis is een stabiliteitscontrole, geen goedkoop oud bewijs.
    if (i > 1 && (!zelfdeUitslag(r.kolommen[0].uitslag, kolommen[0].uitslag) ||
        r.uitvoerderHash !== metingen[0].uitvoerderHash)) {
      reden = 'basis of vergelijker niet stabiel'; break;
    }
    kolommen.push(...r.kolommen.slice(i === 1 ? 0 : 1));
  }
  const bronGeldig = hash(fs.readFileSync(__filename)) === uitvoerderHash;
  const duurMs = performance.now() - start;
  if (!bronGeldig) reden = 'historie-instrument gewijzigd';
  if (duurMs >= b.totaalMs) reden = 'totaalbudget uitgeput';
  const volledig = !reden && kolommen.length === commits.length;
  return { formaat: plan.formaat, uitvoerderHash, planHash: hash(JSON.stringify(plan)), basis, einde,
    instrument: plan.instrument, omgeving: plan.omgeving, afstamming: modus, ouders, commits, metingen, duurMs,
    stand: volledig ? 'GEMETEN' : 'ONVOLDOENDE_BEWIJS', reden,
    overgangen: volledig ? overgangen(kolommen, ouders) : [],
    oorzaakSignalen: volledig ? oorzaakSignalen(kolommen) : [],
    herstelpaden: volledig ? herstelpaden(kolommen, ouders) : [],
    herstelverloop: volledig && lineair ? herstelverloop(kolommen) : [],
    herstelverloopGrens: lineair ? null : 'Niet berekend: niet-lineaire afstamming is geen enkele behoudsreeks.',
    causaleConclusie: false, onafhankelijkeGoedkeuring: false,
    grens: 'Alleen waargenomen ouderovergangen binnen deze begrensde afstamming en scope; geen bewezen oorzaak.' };
}

module.exports = { reeks, onderzoek };

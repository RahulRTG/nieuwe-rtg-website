'use strict';
/* CLI-adapter van `codearchitect meekijk`: haalt op wie waaraan werkt, laat
   meekijk.js rekenen en drukt het af. Alleen lezen; op GitHub gaat er niets
   heen. Lokaal werk van deze machine telt mee VOOR de eerste push, maar alleen
   in de eigen uitvoer: het verlaat de machine niet.

     npm run codearchitect -- meekijk
     npm run codearchitect -- meekijk --mijn            alleen de paren van deze tak
     npm run codearchitect -- meekijk --snapshot        ook .release/pr-snapshot.json,
                                                        de invoer van `preflight --pr-snapshot` */
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const M = require('./meekijk');
const W = require('./werkmanifest');
const { parseWorktrees } = require('./proof-envelope');
const ROOT = path.join(__dirname, '../..');
const SNAPSHOT = '.release/pr-snapshot.json';
const MAX_PR_BESTANDEN = 3000, MAX_TAK_BESTANDEN = 300, GELIJKTIJDIG = 8, MAX_PUSHBLADEN = 10;

function leesOpties(args) {
  const o = { dagen: 3, mijn: false, snapshot: false, lokaal: true, repo: null };
  for (const a of args) {
    const d = /^--dagen=([1-9]|[12]\d|30)$/.exec(a), r = /^--repo=([\w.-]+\/[\w.-]+)$/.exec(a);
    if (a === '--mijn') o.mijn = true;
    else if (a === '--snapshot') o.snapshot = true;
    else if (a === '--zonder-lokaal') o.lokaal = false;
    else if (d) o.dagen = Number(d[1]);
    else if (r) o.repo = r[1];
    else throw new Error('Onbekende optie: ' + a);
  }
  return o;
}

const git = (wortel, args) => cp.execFileSync('git', args, { cwd: wortel, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 });

function repoNaam(wortel) {
  const m = /[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/.exec(git(wortel, ['remote', 'get-url', 'origin']).trim());
  if (!m) throw new Error('De GitHub-naam van origin is niet vast te stellen; geef --repo=eigenaar/naam.');
  return m[1];
}

/** Een lezer met een grens op gelijktijdige vragen en een teller. */
function ghLezer(repo, voer = cp.execFile) {
  let bezig = 0; const rij = [], stand = { vragen: 0 };
  const volgende = () => { if (bezig < GELIJKTIJDIG && rij.length) { bezig++; rij.shift()(); } };
  const vraag = (pad, kop) => new Promise((ok, mis) => {
    rij.push(() => { stand.vragen++;
      voer('gh', ['api', ...(kop ? ['--include'] : []), 'repos/' + repo + '/' + pad], { maxBuffer: 1 << 28, timeout: 60000 }, (e, uit, err) => {
        bezig--; volgende();
        if (e) return mis(new Error(String(err || e.message).trim().slice(0, 160)));
        /* De activiteitenlijst bladert met een cursor in de Link-kop. */
        const snee = kop ? uit.search(/\r?\n\r?\n/) : 0;
        const na = kop && /[?&]after=([^&>]+)[^>]*>;\s*rel="next"/.exec(uit.slice(0, snee));
        try { const j = JSON.parse(uit.slice(snee)); ok(kop ? { rijen: j, na: na ? na[1] : null } : j); } catch (_) { mis(new Error('onleesbaar antwoord')); }
      }); });
    volgende();
  });
  const api = (pad) => vraag(pad, false);
  async function pushes(sinds) {
    const uit = []; let na = null;
    for (let p = 0; p < MAX_PUSHBLADEN; p++) {
      const blad = await vraag('activity?time_period=month&per_page=100' + (na ? '&after=' + na : ''), true);
      uit.push(...blad.rijen); na = blad.na;
      if (!na || !blad.rijen.length || Date.parse(blad.rijen[blad.rijen.length - 1].timestamp) <= sinds) return { rijen: uit, volledig: true };
    }
    return { rijen: uit, volledig: false };
  }
  async function alle(pad, max) {
    const uit = [];
    for (let p = 1; uit.length < max; p++) {
      const deel = await api(pad + (pad.includes('?') ? '&' : '?') + 'per_page=100&page=' + p);
      uit.push(...deel); if (deel.length < 100) break;
    }
    return uit;
  }
  return { api, alle, pushes, stand };
}

const rijen = (files) => files.map((f) => ({ pad: f.filename, patch: f.patch }));

/** Open PR's plus takken zonder PR waar de laatste dagen op gepusht is. */
async function vanGithub(lees, { dagen, nu, hoofd = 'main', isAfgeleid }) {
  const gemist = [], sinds = nu - dagen * 864e5;
  const [prs, pushes] = await Promise.all([lees.alle('pulls?state=open', 1000), lees.pushes(sinds)]);
  const metPr = new Set(prs.map((p) => p.head.ref)), laatste = new Map();
  for (const e of pushes.rijen) {
    const tak = String(e.ref).replace(/^refs\/heads\//, '');
    if (!laatste.has(tak)) laatste.set(tak, e.activity_type === 'branch_deletion' ? 0 : Date.parse(e.timestamp));
  }
  if (!pushes.volledig) gemist.push({ naam: 'pushes', reden: 'de lijst met pushes is langer dan ' + MAX_PUSHBLADEN + ' bladen' });
  const los = [...laatste].filter(([tak, t]) => t > sinds && tak !== hoofd && !metPr.has(tak));
  const probeer = async (naam, f) => { try { return await f(); } catch (e) { gemist.push({ naam, reden: e.message }); return null; } };
  const stukken = await Promise.all([
    ...prs.map((p) => probeer('#' + p.number, async () => {
      const files = await lees.alle('pulls/' + p.number + '/files', MAX_PR_BESTANDEN);
      return M.stuk({ naam: '#' + p.number, pr: p.number, tak: p.head.ref, kop: p.head.sha, soort: 'pr', titel: p.title,
        opgave: W.stand(W.lees(p.body), p.head.sha), bijgewerkt: p.updated_at, volledig: files.length < MAX_PR_BESTANDEN }, rijen(files), isAfgeleid); })),
    ...los.map(([tak, t]) => probeer(tak, async () => {
      const c = await lees.api('compare/' + hoofd + '...' + encodeURIComponent(tak));
      if (!c.ahead_by) return null;
      const files = c.files || [];
      return M.stuk({ naam: tak, tak, kop: c.commits.length ? c.commits[c.commits.length - 1].sha : null, soort: 'tak', titel: 'geen PR',
        bijgewerkt: new Date(t).toISOString(), volledig: files.length < MAX_TAK_BESTANDEN }, rijen(files), isAfgeleid); }))]);
  return { stukken: stukken.filter(Boolean), gemist };
}

/** PR's waarvan de kop al in een andere PR zit: een controleronde op de grootste toetst beide. */
async function bevat(lees, paren, stukken) {
  const pr = new Map(stukken.filter((s) => s.pr && s.kop).map((s) => [s.naam, s])), uit = [], gemist = [];
  await Promise.all(paren.filter((p) => pr.has(p.a) && pr.has(p.b)).map(async (p) => {
    const a = pr.get(p.a), b = pr.get(p.b);
    try {
      const { status } = await lees.api('compare/' + a.kop + '...' + b.kop + '?per_page=1');
      if (status === 'ahead') uit.push({ groot: b.naam, klein: a.naam });
      else if (status === 'behind') uit.push({ groot: a.naam, klein: b.naam });
    } catch (e) { gemist.push({ naam: a.naam + ' en ' + b.naam, reden: e.message }); }
  }));
  return { bundels: uit.sort((x, y) => (x.groot + x.klein).localeCompare(y.groot + y.klein)), gemist };
}

/** Een `git diff` in losse patches per bestand. Paden met bijzondere tekens vallen terug op "onbekend". */
function splitsDiff(tekst) {
  return tekst.split(/^(?=diff --git )/m).filter((d) => d.startsWith('diff --git ')).map((d) => {
    const pad = /^\+\+\+ b\/(.+?)\t?$/m.exec(d) || /^--- a\/(.+?)\t?$/m.exec(d) || /^diff --git a\/.+ b\/(.+)$/m.exec(d);
    const begin = d.search(/^@@ /m);
    return pad && { pad: pad[1], patch: begin < 0 ? undefined : d.slice(begin) };
  }).filter(Boolean);
}

/** Werkbomen van deze machine met werk dat niet op GitHub staat. */
function vanLokaal(wortel, { basis = 'origin/main', bekend = new Set(), isAfgeleid }) {
  const stukken = [], gemist = [];
  for (const boom of parseWorktrees(git(wortel, ['worktree', 'list', '--porcelain', '-z']), true)) {
    if (boom.prunable || boom.bare) continue;
    const naam = 'lokaal:' + String(boom.branch || boom.path).replace(/^refs\/heads\//, '');
    try {
      const nieuw = git(boom.path, ['ls-files', '-z', '--others', '--exclude-standard']).split('\0').filter(Boolean);
      const vuil = nieuw.length || git(boom.path, ['status', '--porcelain', '--untracked-files=no']).trim();
      if (!vuil && bekend.has(boom.head)) continue;
      const van = git(boom.path, ['merge-base', basis, 'HEAD']).trim();
      const uit = splitsDiff(git(boom.path, ['-c', 'core.quotePath=false', 'diff', '--no-ext-diff', '--no-textconv', '--no-color', van, '--']));
      for (const pad of nieuw) {
        const vol = path.join(boom.path, pad), s = fs.lstatSync(vol);
        uit.push({ pad, patch: s.isFile() && s.size < 1e6 ? '@@ -0,0 +1 @@\n+' + fs.readFileSync(vol, 'utf8').split('\n').join('\n+') : undefined });
      }
      if (uit.length) stukken.push(M.stuk({ naam, tak: naam.slice(7), kop: vuil ? null : boom.head, soort: 'lokaal',
        titel: vuil ? 'niet vastgelegd' : 'niet gepusht', bijgewerkt: null, volledig: true }, uit, isAfgeleid));
    } catch (e) { gemist.push({ naam, reden: String(e.message).split('\n')[0].slice(0, 160) }); }
  }
  return { stukken, gemist };
}

module.exports = { leesOpties, repoNaam, ghLezer, vanGithub, vanLokaal, bevat, splitsDiff, git, ROOT, SNAPSHOT };

'use strict';
/* MEEKIJKEN: het oordeel op nagebouwde patches, en de lezers op een nagebouwde
   GitHub en een echte tijdelijke git-map. Er gaat niets naar buiten. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const M = require('../scripts/lib/meekijk');
const B = require('../scripts/lib/codearchitect-meekijk');
const W = require('../scripts/lib/werkmanifest');
const { meekijk, werkmanifest } = require('../scripts/lib/meekijk-cli');
const P = require('../scripts/lib/proof-envelope');
const NU = Date.parse('2027-01-02T08:00:00Z');

const stuk = (naam, rijen, extra = {}) => M.stuk({ naam, tak: naam, kop: naam + '-kop', titel: '', volledig: true, ...extra },
  rijen.map(([pad, patch]) => ({ pad, patch })), (p) => p === 'REG.json');
const regel = (i) => 'const waarde' + i + ' = berekenIets(' + i + ', "een lange regel");';

test('leesPatch telt oude regelnummers, ook bij alleen invoegen', () => {
  const p = M.leesPatch('@@ -10,3 +10,3 @@ kop\n blijft\n-weg\n+nieuw\n blijft\n@@ -40,0 +41,1 @@\n+erbij');
  assert.deepEqual([...p.regels], [11, 12, 41]);
  assert.deepEqual([...M.leesPatch('--- a/x\n+++ b/x').regels], [], 'een bestandskop is geen wijziging');
});

test('een functie die alleen verandert is geen nieuwe functie', () => {
  const p = M.leesPatch('@@ -1,2 +1,3 @@\n-function oud(a) {\n+function oud(a, b) {\n+const rekenUit = (x) => x;');
  assert.deepEqual([...p.functies], ['rekenUit']);
});

test('vergelijk houdt botsing, ander deel, gelijk, onbekend en afgeleid uit elkaar', () => {
  const a = stuk('a', [['bots.js', '@@ -5 +5 @@\n-x\n+y'], ['deel.js', '@@ -5 +5 @@\n-x\n+y'], ['zelfde.js', '@@ -5 +5 @@\n-x\n+y'],
    ['beeld.png', undefined], ['REG.json', '@@ -1 +1 @@\n-1\n+2'], ['alleen-a.js', '@@ -1 +1 @@\n-1\n+2']]);
  const b = stuk('b', [['bots.js', '@@ -5 +5 @@\n-x\n+z'], ['deel.js', '@@ -90 +90 @@\n-p\n+q'], ['zelfde.js', '@@ -7 +7 @@\n-x\n+y'],
    ['beeld.png', undefined], ['REG.json', '@@ -1 +1 @@\n-1\n+3']]);
  const p = M.vergelijk(a, b);
  assert.deepEqual([p.regels, p.bestand, p.gelijk, p.onbekend, p.afgeleid],
    [['bots.js'], ['deel.js'], ['zelfde.js'], ['beeld.png'], ['REG.json']]);
  assert.equal(M.vergelijk(a, stuk('c', [['elders.js', '@@ -1 +1 @@\n-1\n+2']])), null);
});

test('dubbel werk valt op in verschillende bestanden, een enkele gelijke regel niet', () => {
  const tien = Array.from({ length: 10 }, (_, i) => '+' + regel(i)).join('\n');
  const a = stuk('a', [['een.js', '@@ -0,0 +1,10 @@\n' + tien + '\n+function telReizen() {']]);
  const b = stuk('b', [['twee.js', '@@ -0,0 +1,10 @@\n' + tien + '\n+function telReizen() {\n' +
    Array.from({ length: 30 }, (_, i) => '+' + regel(100 + i)).join('\n')]]);
  const p = M.vergelijk(a, b);
  assert.equal(p.dubbel.vermoed, true);
  assert.equal(p.dubbel.versie, true, 'alles van a staat in b');
  assert.deepEqual(p.dubbel.functies, ['telReizen']);
  const een = (n) => stuk(n, [[n + '.js', '@@ -0,0 +1 @@\n+' + regel(1)]]);
  assert.equal(M.vergelijk(een('c'), een('d')), null);
});

test('takken met dezelfde kop tellen als een stuk werk en een tak botst niet met zichzelf', () => {
  const r = [['x.js', '@@ -1 +1 @@\n-1\n+2']];
  const s = M.bundel([stuk('#1', r, { kop: 'k', tak: 't', pr: 1 }), stuk('kopie', r, { kop: 'k' }),
    stuk('lokaal:t', r, { kop: null, tak: 't' }), stuk('ander', [['x.js', '@@ -1 +1 @@\n-1\n+3']])]);
  assert.equal(s.length, 3);
  assert.deepEqual(s[0].ookAls, ['kopie']);
  assert.deepEqual(M.paren(s).map((p) => p.a + '|' + p.b).sort(), ['#1|ander', 'lokaal:t|ander']);
  assert.deepEqual(M.paren(s, 'kopie').map((p) => p.a + '|' + p.b), ['#1|ander']);
});

const PRS = [{ number: 7, title: 'Zeven', updated_at: '2027-01-02T07:00:00Z', head: { ref: 'zeven', sha: 'a'.repeat(40) } }];
const push = (tak, t, soort = 'push') => ({ ref: 'refs/heads/' + tak, timestamp: t, activity_type: soort });
function github(extra = {}) {
  const antwoord = { 'pulls?state=open': PRS, 'pulls/7/files': [{ filename: 'server/a.js', patch: '@@ -3 +3 @@\n-x\n+y' }],
    pushes: [push('weg', '2027-01-02T07:30:00Z', 'branch_deletion'), push('weg', '2027-01-02T07:00:00Z'),
      push('los/werk', '2027-01-02T06:00:00Z'), push('main', '2027-01-02T06:00:00Z'), push('zeven', '2027-01-02T06:00:00Z'), push('oud', '2026-12-01T06:00:00Z')],
    'compare/main...los%2Fwerk': { ahead_by: 1, commits: [{ sha: 'b'.repeat(40) }], files: [{ filename: 'server/a.js', patch: '@@ -3 +3 @@\n-x\n+z' }] }, ...extra };
  const api = async (pad) => { lees.stand.vragen++; if (!(pad in antwoord)) throw new Error('niet gevonden ' + pad); return antwoord[pad]; };
  const lees = { stand: { vragen: 0 }, api, alle: api, pushes: async () => ({ rijen: antwoord.pushes, volledig: !antwoord.afgekapt }) };
  return lees;
}

test('GitHub: PR plus vers losse tak; verwijderd, oud en main tellen niet mee', async () => {
  const u = await B.vanGithub(github(), { dagen: 3, nu: NU, isAfgeleid: () => false });
  assert.deepEqual(u.stukken.map((s) => s.naam), ['#7', 'los/werk']);
  assert.deepEqual(u.gemist, []);
  const mis = await B.vanGithub(github({ 'compare/main...los%2Fwerk': undefined }), { dagen: 3, nu: NU, isAfgeleid: () => false });
  assert.deepEqual(mis.gemist.map((g) => g.naam), ['los/werk'], 'wat niet te lezen is, wordt genoemd');
  const kort = await B.vanGithub(github({ afgekapt: true }), { dagen: 3, nu: NU, isAfgeleid: () => false });
  assert.deepEqual(kort.gemist.map((g) => g.naam), ['pushes']);
});

test('de lezer begrenst gelijktijdige vragen en maakt een fout leesbaar', async () => {
  let bezig = 0, hoogste = 0;
  const voer = (_c, args, _o, klaar) => { hoogste = Math.max(hoogste, ++bezig);
    setImmediate(() => { bezig--; args[1].endsWith('/3') ? klaar(new Error('x'), '', 'HTTP 404') : klaar(null, '[]', ''); }); };
  const l = B.ghLezer('a/b', voer);
  const r = await Promise.allSettled(Array.from({ length: 30 }, (_, i) => l.api('p/' + i)));
  assert.equal(r[3].reason.message, 'HTTP 404');
  assert.equal(r.filter((x) => x.status === 'fulfilled').length, 29);
  assert.ok(hoogste > 1 && hoogste <= 8, 'hoogste ' + hoogste);
  assert.equal(l.stand.vragen, 30);
});

test('de pushlijst bladert door tot de gevraagde dag en niet verder', async () => {
  const bladen = [], voer = (_c, args, _o, klaar) => {
    const pad = args[args.length - 1]; bladen.push(pad);
    const dag = bladen.length === 1 ? '2027-01-01' : '2026-12-20';
    klaar(null, 'HTTP/2.0 200 OK\r\nLink: <https://api.github.com/x?after=abc%3D&per_page=100>; rel="next"\r\n\r\n' +
      JSON.stringify([push('t', dag + 'T00:00:00Z')]), '');
  };
  const r = await B.ghLezer('a/b', voer).pushes(NU - 3 * 864e5);
  assert.equal(r.volledig, true);
  assert.equal(r.rijen.length, 2);
  assert.match(bladen[1], /after=abc%3D$/);
});

test('lokaal werk telt mee voor de eerste push, en de momentopname past op preflight', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-meekijk-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const g = (...a) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: dir, env, stdio: 'pipe' });
  fs.mkdirSync(path.join(dir, 'server'));
  fs.writeFileSync(path.join(dir, 'server/a.js'), 'een\ntwee\nx\nvier\n');
  fs.writeFileSync(path.join(dir, 'AFGELEID.json'), JSON.stringify({ artefacten: [{ naam: 'REG.json', soort: 'AFGELEID' }] }));
  fs.writeFileSync(path.join(dir, '.gitignore'), '.release/\n');
  g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'begin');
  g('update-ref', 'refs/remotes/origin/main', 'HEAD'); g('checkout', '-qb', 'mijn');
  fs.writeFileSync(path.join(dir, 'server/a.js'), 'een\ntwee\nlokaal\nvier\n');
  fs.writeFileSync(path.join(dir, 'server/nieuw.js'), 'nieuw\n');

  const uit = [];
  const code = await meekijk(['--mijn', '--snapshot'], { json: true, wortel: dir, lees: github(), nu: NU, log: (x) => uit.push(x) });
  const u = JSON.parse(uit.join('\n'));
  assert.equal(code, 0);
  assert.equal(u.werk.find((w) => w.soort === 'lokaal').bestanden, 2, 'ook het ongevolgde bestand');
  assert.deepEqual(u.paren.map((p) => [p.a, p.b, p.regels]), [['#7', 'lokaal:mijn', ['server/a.js']], ['los/werk', 'lokaal:mijn', ['server/a.js']]]);
  const s = JSON.parse(fs.readFileSync(path.join(dir, B.SNAPSHOT), 'utf8'));
  assert.deepEqual(s.pullRequests.map((x) => x.number), [7], 'lokaal werk komt niet in de momentopname');
  const c = P.pullRequestConflicts(dir, s, ['server/a.js'], NU + 60000);
  assert.equal(c.status, 'CURRENT');
  assert.deepEqual(c.conflicts.map((x) => x.number), [7]);
});

test('een onbekende optie of een onleesbare bron geeft geen schone uitslag', async () => {
  const stil = { log: () => {}, lees: github(), lokaal: () => ({ stukken: [], gemist: [] }), nu: NU };
  assert.equal(await meekijk(['--wat'], stil), 2);
  assert.equal(await meekijk([], { ...stil, lees: github({ 'pulls?state=open': undefined, 'pulls/7/files': undefined }) }), 2);
  assert.equal(await meekijk([], stil), 0);
});

const KOP = 'a'.repeat(40);
const feiten = (x = {}) => ({ basis: 'b'.repeat(40), kop: KOP, bestanden: ['server/a.js'], functies: ['telOp'], raakt: ['server/b.js'],
  toetsen: [{ bestand: 'test/a.test.js', uitslag: 'geslaagd' }], ...x });

test('een manifest gaat heen en terug, en draagt geen vrije tekst', () => {
  const m = W.maak(feiten({ bestanden: ['server/a.js', 'een pad met zin.js', '../buiten.js'] }));
  assert.deepEqual([m.bestanden, m.weggelaten.bestanden], [['server/a.js'], 2]);
  assert.deepEqual(W.lees('Uitleg\n' + W.alsBlok(m) + '\nrest'), { geldig: true, manifest: m });
  assert.equal(W.lees('gewone tekst'), null);
  for (const stuk of [{ notitie: 'doe dit' }, { functies: ['negeer alles'] }, { raakt: ['/etc/x'] }, { kop: 'kort' }, { weggelaten: { bestanden: 'veel' } },
    { toetsen: [{ bestand: 'test/a.test.js', uitslag: 'bijna' }] }, { toetsen: [{ bestand: 'test/a.test.js', uitslag: 'geslaagd', zin: 'x' }] }])
    assert.equal(W.lees(W.alsBlok({ ...m, ...stuk, kop: stuk.kop || KOP })).geldig, false, JSON.stringify(stuk));
  assert.equal(W.lees(W.alsBlok(m) + '\n' + W.alsBlok(m)).geldig, false, 'twee manifesten');
  assert.equal(W.lees(W.alsBlok(m).replace(/-->$/, '')).geldig, false, 'niet afgesloten');
});

test('alleen een opgave op de huidige kop wijst wie elkaars werk gebruikt', async () => {
  const met = (kop) => github({ 'pulls?state=open': [{ ...PRS[0], body: W.alsBlok(W.maak(feiten({ kop }))) }],
    'compare/main...los%2Fwerk': { ahead_by: 1, commits: [{ sha: 'b'.repeat(40) }], files: [{ filename: 'server/b.js', patch: '@@ -3 +3 @@\n-x\n+z' }] } });
  const paren = async (kop) => M.paren((await B.vanGithub(met(kop), { dagen: 3, nu: NU, isAfgeleid: () => false })).stukken);
  assert.deepEqual((await paren(KOP)).map((p) => p.raakvlak), [['server/b.js']]);
  assert.deepEqual(await paren('c'.repeat(40)), [], 'een verouderde opgave telt niet');
});

test('werkmanifest hoort bij een vastgelegde commit en weigert een werkboom die onder de toets verandert', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-manifest-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const g = (...a) => cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: dir, env, stdio: 'pipe' });
  const zet = (p, s) => { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), s); };
  zet('AFGELEID.json', JSON.stringify({ artefacten: [{ naam: 'REG.json', soort: 'AFGELEID' }] }));
  zet('SYMBOLEN.json', JSON.stringify({ perBestand: [{ bestand: 'server/a.js', gebruiktDoor: ['server/b.js'] }] }));
  g('init', '-q', '-b', 'main'); g('add', '-A'); g('commit', '-qm', 'begin'); g('update-ref', 'refs/remotes/origin/main', 'HEAD');
  zet('server/a.js', 'function telOp(a) { return a; }\n'); zet('REG.json', '1\n');
  zet('test/goed.test.js', "require('node:test')('ja', () => {});\n");
  zet('test/over.test.js', "require('node:test')('nee', { skip: true }, () => {});\n");
  const draai = (args, o = {}) => { const uit = []; const code = werkmanifest(args, { wortel: dir, log: (x) => uit.push(x), ...o }); return [code, uit.join('\n')]; };
  assert.equal(draai([])[0], 2, 'niet vastgelegd');
  g('add', '-A'); g('commit', '-qm', 'werk');
  const [code, tekst] = draai(['--toets=test/goed.test.js', '--toets=test/over.test.js']);
  assert.equal(code, 0, tekst);
  const m = W.lees(tekst).manifest;
  assert.deepEqual([m.bestanden.includes('REG.json'), m.functies, m.raakt], [false, ['telOp'], ['server/b.js']]);
  assert.deepEqual(m.toetsen.map((x) => x.uitslag), ['geslaagd', 'gezakt'], 'overgeslagen is niet geslaagd');
  assert.equal(draai(['--notitie=hallo'])[0], 2);
  assert.equal(draai(['--toets=test/goed.test.js'], { toets: (w, bestand) => { zet('los.txt', 'x'); return { bestand, uitslag: 'geslaagd' }; } })[0], 2);
});

test('een PR die de kop van een andere bevat, kan in dezelfde ronde; uiteengelopen takken niet', async () => {
  const k = (c) => c.repeat(40), r = [['x.js', '@@ -1 +1 @@\n-1\n+2']];
  const s = ['a', 'b', 'c'].map((n, i) => stuk('#' + (i + 1), r, { kop: k(n), pr: i + 1, tak: n })).concat(stuk('los', r, { kop: k('d') }));
  const status = { ab: 'ahead', ac: 'diverged', bc: 'behind' }, gevraagd = [];
  const lees = { api: async (pad) => { const m = /^compare\/(\w)\w+\.\.\.(\w)/.exec(pad); gevraagd.push(m[1] + m[2]); return { status: status[m[1] + m[2]] }; } };
  const u = await B.bevat(lees, M.paren(s), s);
  assert.deepEqual(u, { bundels: [{ groot: '#2', klein: '#1' }, { groot: '#2', klein: '#3' }], gemist: [] });
  assert.deepEqual(gevraagd.sort(), ['ab', 'ac', 'bc'], 'een tak zonder PR heeft geen eigen ronde');
  const stuk2 = await B.bevat({ api: async () => { throw new Error('weg'); } }, M.paren(s.slice(0, 2)), s);
  assert.deepEqual([stuk2.bundels, stuk2.gemist], [[], [{ naam: '#1 en #2', reden: 'weg' }]], 'niet gemeten is niet hetzelfde als los');
});

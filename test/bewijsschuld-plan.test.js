'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const { createHash } = require('node:crypto');
const hash = s => createHash('sha256').update(s).digest('hex');
const root = path.join(__dirname, '..');
const { plan } = require('../scripts/lib/bewijsschuld-plan');
function fixture() {
  const bron = JSON.stringify({ posten: [
    { id: 'geld', soort: 'meetwerk', aantal: 2 },
    { id: 'veiligheid', soort: 'instrument', aantal: 3 },
    { id: 'onderhoud', soort: 'meetwerk', aantal: 4 },
    { id: 'onbekend', soort: 'meetwerk', aantal: null },
    { id: 'methode', soort: 'grens', aantal: 5 },
    { id: 'klaar', soort: 'meetwerk', aantal: 0 }
  ] });
  const taak = (id, post, prioriteit, vereist = []) => ({ id, posten: [post], prioriteit,
    vereist, paden: ['scripts/' + id + '.js'], reden: 'Verklaarde onderzoeksvolgorde, niet causaal bewezen.' });
  return { bron, invoer: { formaat: 'rtg-schuldplan-v1', registerSha256: hash(bron), taken: [
    taak('cosmetisch', 'onderhoud', 'vereenvoudiging'),
    taak('geldreparatie', 'geld', 'geld-data', ['voorwaarde']),
    taak('veiligheidsproef', 'veiligheid', 'veiligheid-privacy'),
    taak('voorwaarde', 'onderhoud', 'onderhoudbaarheid')
  ] } };
}
function tmp(t) { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-schuldplan-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; }
function cli(args) { return cp.spawnSync(process.execPath, ['scripts/bewijsschuld.js', ...args], { cwd: root, encoding: 'utf8', timeout: 10000 }); }

test('vereiste van geldreparatie gaat voor los onderhoud en veiligheid; geen saldering', () => {
  const { bron, invoer } = fixture(), r = plan(bron, invoer);
  assert.deepEqual(r.volgorde, ['voorwaarde', 'geldreparatie', 'veiligheidsproef', 'cosmetisch'], 'Voorwaarden erven de hoogste afhankelijke prioriteit');
  assert.equal(r.taken.find(t => t.id === 'voorwaarde').effectievePrioriteit, 'geld-data');
  assert.equal(r.uitvoeringToegestaan, false); assert.equal(r.onafhankelijkeGoedkeuring, false);
  assert.equal(r.registerVersheid, 'NIET_BEOORDEELD'); assert.equal(r.causaleConclusie, false);
  assert.equal(r.registerSha256, hash(bron));
});
test('niet-geplande posten, onbekende tellingen en methodegrenzen blijven zichtbaar', () => {
  const { bron, invoer } = fixture(), r = plan(bron, invoer);
  assert.deepEqual(r.restposten.map(p => p.id), ['klaar', 'methode', 'onbekend']);
  assert.equal(r.restposten.find(p => p.id === 'onbekend').aantal, null);
  assert.equal(r.restposten.find(p => p.id === 'methode').soort, 'grens');
  assert.equal(r.voorraad.length, 6);
  assert.equal(r.voorraad.filter(p => p.id === 'onderhoud').length, 1);
});
test('gedeelde posten en exacte paden geven conflicten, nooit parallelle toestemming', () => {
  const { bron, invoer } = fixture(); invoer.taken[0].paden = [...invoer.taken[2].paden];
  const r = plan(bron, invoer);
  assert.ok(r.overlap.some(x => x.gedeeldePaden === 1));
  assert.ok(r.overlap.some(x => x.gedeeldePosten === 1));
  assert.equal(r.parallelleUitvoeringBewezen, false);
});
test('dezelfde declaraties leveren een stabiele volgorde bij andere invoervolgorde', () => {
  const { bron, invoer } = fixture(), a = plan(bron, invoer);
  invoer.taken.reverse(); const b = plan(bron, invoer);
  assert.deepEqual(a.volgorde, b.volgorde); assert.deepEqual(a.overlap, b.overlap);
});
test('onbekende geselecteerde schuld en afhankelijke taken krijgen geen uitvoervolgorde', () => {
  const { bron, invoer } = fixture(); invoer.taken[3].posten = ['onbekend'];
  const r = plan(bron, invoer);
  assert.equal(r.staat, 'ONVOLDOENDE_CONTEXT'); assert.deepEqual(r.volgorde, []);
  assert.deepEqual(r.geblokkeerdeTaken, ['geldreparatie', 'voorwaarde']);
});
for (const [naam, wijzig] of [
  ['verouderde registerbinding', p => p.registerSha256 = '0'.repeat(64)],
  ['onbekende post', p => p.taken[0].posten = ['verzonnen']],
  ['methodegrens als aflosbare schuld', p => p.taken[0].posten = ['methode']],
  ['nulvoorraad als aflosbare schuld', p => p.taken[0].posten = ['klaar']],
  ['cyclus', p => p.taken[3].vereist = ['geldreparatie']],
  ['zelfafhankelijkheid', p => p.taken[0].vereist = ['cosmetisch']],
  ['ongemeten vereiste', p => p.taken[0].vereist = ['ontbreekt']],
  ['dubbele taak', p => p.taken.push(structuredClone(p.taken[0]))],
  ['dubbele postreferentie', p => p.taken[0].posten.push('onderhoud')],
  ['dubbele vereiste', p => p.taken[1].vereist.push('voorwaarde')],
  ['onbekende prioriteit', p => p.taken[0].prioriteit = 'score-100'],
  ['lege reden', p => p.taken[0].reden = ' '],
  ['pad buiten scope', p => p.taken[0].paden = ['../secret']],
  ['dubbel pad', p => p.taken[0].paden.push(p.taken[0].paden[0])],
  ['lege portefeuille', p => p.taken = []],
  ['onbekend formaat', p => p.formaat = 'v2'],
  ['ongevraagde goedkeuring', p => p.goedgekeurd = true],
  ['te grote portefeuille', p => p.taken = Array.from({ length: 101 }, (_, i) => ({ ...p.taken[0], id: 't-' + i }))]
]) test('weigert ' + naam, () => { const { bron, invoer } = fixture(); wijzig(invoer); assert.throws(() => plan(bron, invoer)); });
test('dubbele of ongeldige schuldposten worden ook buiten de planselectie geweigerd', () => {
  for (const wijzig of [r => r.posten.push(r.posten[0]), r => r.posten[5].aantal = -1, r => r.posten[5].soort = 'verdwenen']) {
    const { bron, invoer } = fixture(), r = JSON.parse(bron); wijzig(r); const b = JSON.stringify(r); invoer.registerSha256 = hash(b);
    assert.throws(() => plan(b, invoer));
  }
});
test('uitvoer en invoer delen geen veranderlijke objecten', () => {
  const { bron, invoer } = fixture(), voor = structuredClone(invoer), r = plan(bron, invoer);
  r.taken[0].paden.push('anders'); assert.deepEqual(invoer, voor);
});
test('gewijzigde geladen uitvoerder wordt niet als dezelfde planner gebruikt', t => {
  const d = tmp(t), p = path.join(d, 'planner.js'); fs.copyFileSync(path.join(root, 'scripts/lib/bewijsschuld-plan.js'), p);
  const m = require(p); fs.appendFileSync(p, '\n// veranderd\n'); const { bron, invoer } = fixture();
  assert.throws(() => m.plan(bron, invoer), /uitvoerder/);
});
test('CLI plant tegen de echte voorraad en verandert het register niet', t => {
  const d = tmp(t), p = path.join(d, 'plan.json'), register = path.join(root, 'BEWIJSSCHULD.json');
  const bron = fs.readFileSync(register), post = JSON.parse(bron).posten.find(p => p.soort !== 'grens' && p.aantal > 0);
  fs.writeFileSync(p, JSON.stringify({ formaat: 'rtg-schuldplan-v1', registerSha256: hash(bron), taken: [
    { id: 'onderzoek', posten: [post.id], prioriteit: 'bewijs', vereist: [], paden: ['scripts/bewijsschuld.js'], reden: 'Alleen de bestaande voorraad onderzoeken.' }
  ] }));
  const r = cli(['--plan=' + p]); assert.equal(r.status, 0, r.stderr); assert.equal(JSON.parse(r.stdout).uitvoeringToegestaan, false);
  const fout = cli(['--plan=' + p, '--vastleggen']); assert.equal(fout.status, 2);
  assert.deepEqual(fs.readFileSync(register), bron);
});
test('CLI weigert ontbrekende, te grote, ongeldige en niet-reguliere planbestanden', t => {
  const d = tmp(t), p = path.join(d, 'plan.json');
  for (const text of ['{}', '{', ' '.repeat(1024 * 1024 + 1)]) { fs.writeFileSync(p, text); assert.equal(cli(['--plan=' + p]).status, 2); }
  assert.equal(cli(['--plan=' + path.join(d, 'ontbreekt')]).status, 2);
  assert.equal(cli(['--plan=' + d]).status, 2);
  const link = path.join(d, 'link'); fs.symlinkSync(p, link); assert.equal(cli(['--plan=' + link]).status, 2);
  const fifo = path.join(d, 'fifo'); assert.equal(cp.spawnSync('mkfifo', [fifo]).status, 0);
  assert.equal(cli(['--plan=' + fifo]).status, 2);
});
test('bronwijziging tijdens de invoersnapshot trekt het voorstel in', t => {
  const d = tmp(t), p = path.join(d, 'planner.js'); fs.copyFileSync(path.join(root, 'scripts/lib/bewijsschuld-plan.js'), p);
  const m = require(p), { bron, invoer } = fixture();
  const taken = invoer.taken;
  Object.defineProperty(invoer, 'taken', { enumerable: true, get() { fs.appendFileSync(p, '\n// gewijzigd tijdens opname\n'); return taken; } });
  assert.throws(() => m.plan(bron, invoer), /uitvoerder/);
});
test('prioriteit loopt door meerdere voorwaarden, zonder tussenliggende taken te verliezen', () => {
  const { bron, invoer } = fixture(); invoer.taken[3].vereist = ['cosmetisch'];
  const r = plan(bron, invoer);
  assert.deepEqual(r.volgorde, ['cosmetisch', 'voorwaarde', 'geldreparatie', 'veiligheidsproef']);
  assert.equal(r.taken.find(t => t.id === 'cosmetisch').effectievePrioriteit, 'geld-data');
});
test('alle zeven prioriteiten blijven afzonderlijk en volgen de opgegeven voorkeursvolgorde', () => {
  const { bron, invoer } = fixture();
  const prioriteiten = ['geld-data', 'veiligheid-privacy', 'bewijs', 'herstelbaarheid', 'architectuur', 'onderhoudbaarheid', 'vereenvoudiging'];
  invoer.taken = prioriteiten.map((prioriteit, i) => ({ ...invoer.taken[0], id: 't-' + i, prioriteit }));
  assert.deepEqual(plan(bron, invoer).volgorde, prioriteiten.map((_, i) => 't-' + i));
});
test('letterlijke paden met nieuwe regels en backslashes blijven onderscheiden', () => {
  const { bron, invoer } = fixture(); invoer.taken[0].paden = ['scripts/a\nb.js']; invoer.taken[2].paden = ['scripts/a\\nb.js'];
  const r = plan(bron, invoer); assert.ok(r.taken.some(t => t.paden.includes('scripts/a\nb.js')));
  assert.ok(!r.overlap.some(x => x.gedeeldePaden));
});
test('te grote invoer en ongeldige UTF-8 kunnen geen herleidbare planbron worden', t => {
  const { bron, invoer } = fixture(); invoer.taken[0].reden = 'x'.repeat(1024 * 1024);
  assert.throws(() => plan(bron, invoer), /groter dan 1 MiB/);
  const d = tmp(t), p = path.join(d, 'plan.json'); fs.writeFileSync(p, Buffer.from([0xff]));
  assert.equal(cli(['--plan=' + p]).status, 2);
});

const middelen = n => ({ rekenMs: n, tokens: n, reviewMs: n, ciMs: n });
function budgetFixture() {
  const f = fixture(); f.invoer.formaat = 'rtg-schuldplan-v2';
  f.invoer.middelen = { budget: middelen(100), verbruikt: middelen(20) };
  f.invoer.taken.forEach(t => t.reservering = middelen(20)); return f;
}
test('v1 claimt geen budgetbeoordeling; v2 past exact inclusief alle voorwaarden', () => {
  const oud = fixture(); assert.equal(plan(oud.bron, oud.invoer).middelen.staat, 'NIET_BEOORDEELD');
  const { bron, invoer } = budgetFixture(), r = plan(bron, invoer);
  assert.equal(r.staat, 'VOORSTEL'); assert.equal(r.middelen.staat, 'BINNEN_DECLARATIE');
  assert.equal(r.middelen.basis, 'VERKLAARD'); assert.equal(r.middelen.verbruikGemeten, false);
  assert.equal(r.uitvoeringToegestaan, false);
  assert.deepEqual(r.volgorde, ['voorwaarde', 'geldreparatie', 'veiligheidsproef', 'cosmetisch']);
  for (const as of Object.keys(middelen(0))) assert.deepEqual(r.middelen.assen[as],
    { budget: 100, bekendeOndergrens: 100, totaal: 100, onbekend: [], staat: 'BINNEN_DECLARATIE' });
});
for (const as of Object.keys(middelen(0))) test('gezamenlijk budget blokkeert afzonderlijk: ' + as, () => {
  const { bron, invoer } = budgetFixture(); invoer.taken[3].reservering[as] = 21;
  const r = plan(bron, invoer);
  assert.equal(r.staat, 'BUDGET_OVERSCHREDEN', 'Gezamenlijke overschrijding moet blokkeren');
  assert.deepEqual(r.volgorde, []); assert.equal(r.taken.length, 4); assert.equal(r.voorraad.length, 6);
  assert.equal(r.middelen.assen[as].totaal, 101);
});
for (const plek of ['budget', 'verbruikt', 'reservering']) test('onbekende ' + plek + ' wordt geen nul', () => {
  const { bron, invoer } = budgetFixture();
  (plek === 'reservering' ? invoer.taken[3].reservering : invoer.middelen[plek]).tokens = null;
  const r = plan(bron, invoer);
  assert.equal(r.staat, 'ONVOLDOENDE_CONTEXT'); assert.deepEqual(r.volgorde, []);
  assert.ok(r.middelen.assen.tokens.onbekend.length > 0);
  if (plek !== 'budget') assert.equal(r.middelen.assen.tokens.totaal, null);
});
test('bekende overschrijding blijft zichtbaar ondanks onbekende andere reservering', () => {
  const { bron, invoer } = budgetFixture(); invoer.taken[0].reservering.tokens = null;
  invoer.middelen.verbruikt.tokens = 101;
  const r = plan(bron, invoer);
  assert.equal(r.staat, 'BUDGET_OVERSCHREDEN'); assert.equal(r.middelen.assen.tokens.totaal, null);
  assert.equal(r.middelen.assen.tokens.bekendeOndergrens, 161); assert.deepEqual(r.volgorde, []);
});
test('nul is een harde grens en geen onbeperkt budget', () => {
  const { bron, invoer } = budgetFixture(); invoer.middelen = { budget: middelen(0), verbruikt: middelen(0) };
  invoer.taken.forEach(t => t.reservering = middelen(0)); assert.equal(plan(bron, invoer).staat, 'VOORSTEL');
  invoer.taken[0].reservering.rekenMs = 1; assert.equal(plan(bron, invoer).staat, 'BUDGET_OVERSCHREDEN');
});
test('onbekende schuld blijft blokkeren bij passend budget; volgorde en middelen zijn invoeronafhankelijk', () => {
  const { bron, invoer } = budgetFixture(), a = plan(bron, invoer); invoer.taken.reverse();
  assert.deepEqual(plan(bron, invoer).middelen, a.middelen);
  invoer.taken[0].posten = ['onbekend']; const r = plan(bron, invoer);
  assert.equal(r.staat, 'ONVOLDOENDE_CONTEXT'); assert.deepEqual(r.volgorde, []);
});
for (const value of [-1, 0.1, '1', true, undefined, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  test('weigert ongeldige middelenwaarde ' + String(value), () => {
    for (const plek of ['budget', 'verbruikt', 'reservering']) {
      const { bron, invoer } = budgetFixture();
      (plek === 'reservering' ? invoer.taken[0].reservering : invoer.middelen[plek]).ciMs = value;
      assert.throws(() => plan(bron, invoer), /Ongeldige middelen/);
    }
  });
}
test('weigert ontbrekende of extra middelenvelden en veilige getallen met onveilige som', () => {
  for (const wijzig of [p => delete p.middelen, p => delete p.middelen.verbruikt,
    p => p.middelen.extra = 0, p => delete p.middelen.budget.tokens,
    p => p.middelen.verbruikt.extra = 0, p => delete p.taken[0].reservering,
    p => p.taken[0].reservering.extra = 0]) {
    const { bron, invoer } = budgetFixture(); wijzig(invoer); assert.throws(() => plan(bron, invoer));
  }
  const { bron, invoer } = budgetFixture(); invoer.middelen.verbruikt.tokens = Number.MAX_SAFE_INTEGER;
  assert.throws(() => plan(bron, invoer), /Middelensom buiten veilig bereik/);
});
test('echte CLI weigert budgetoverschrijding en onbekenden zonder voorraad te muteren', t => {
  const d = tmp(t), bestand = path.join(d, 'plan.json'), register = path.join(root, 'BEWIJSSCHULD.json');
  const bron = fs.readFileSync(register), post = JSON.parse(bron).posten.find(p => p.soort !== 'grens' && p.aantal > 0);
  const { invoer } = budgetFixture(); invoer.registerSha256 = hash(bron);
  invoer.taken.forEach(t => t.posten = [post.id]);
  for (const [value, staat, exit] of [[20, 'VOORSTEL', 0], [21, 'BUDGET_OVERSCHREDEN', 2], [null, 'ONVOLDOENDE_CONTEXT', 2]]) {
    invoer.taken[3].reservering.tokens = value; fs.writeFileSync(bestand, JSON.stringify(invoer));
    const r = cli(['--plan=' + bestand]); assert.equal(r.status, exit, r.stderr);
    assert.equal(JSON.parse(r.stdout).staat, staat);
  }
  assert.deepEqual(fs.readFileSync(register), bron);
});

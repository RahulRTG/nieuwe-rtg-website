/* RTG School leest een tekst uit LibraryOS in een les.

   Wat hier hard wordt gemaakt:
   - zonder toestemming van elke rechthebbende komt er geen vrijgave, en een
     recht voor een Academy telt niet voor een school;
   - een vrijgave geldt voor een school, een andere ziet hem niet;
   - School bewaart de verwijzing en niet de tekst;
   - na terugtrekken, een ingetrokken recht of een ingetrokken editie is de
     tekst meteen dicht, en de les blijft verder bruikbaar;
   - er wordt niet bijgehouden wie las.
   Draai los: node --test test/schoollestekst.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { fixture, driver, grant } = require('./lib/library-fixture');
const { startServer, stop } = require('./helper');

async function werk() {
  const f = fixture(), d = driver(f.raw, f.query), basis = await d.setup(), editie = await d.edition();
  await d.consent(d.A, editie); await d.consent(d.B, editie); await d.release(editie);
  const recht = (wie, school) => d.command(wie, 'rights.grant', grant(basis.workId, wie, d.A, { scope: { type: 'edition-nodes', id: editie, nodeIds: [basis.nodeId] },
    actions: ['education'], purpose: school, conditions: { attributionRequired: true } }));
  const vrij = { editionId: editie, nodeIds: [basis.nodeId], schoolCode: 'linde1', citation: 'Editie 1.', attribution: 'Auteur A en Illustrator B' };
  return { f, d, basis, editie, recht, vrij, school: f.library.education.school };
}

test('LibraryOS: elke rechthebbende geeft zelf toestemming, en een ander doel telt niet', async () => {
  const x = await werk();
  await x.recht(x.d.A, 'education.school:LINDE1');
  await x.recht(x.d.B, 'education.internal:LINDE1:les');
  const nee = await x.f.raw(x.d.A, 'education.release-school', await x.d.input('education.release-school', x.vrij));
  assert.equal(nee.code, 'EDUCATION_RIGHTS_MISSING');
  const recht = (await x.recht(x.d.B, 'education.school:LINDE1')).result.id;
  assert.equal((await x.f.raw(x.d.B, 'education.release-school', await x.d.input('education.release-school', x.vrij))).code, 'PUBLISH_DENIED');
  const id = (await x.d.command(x.d.A, 'education.release-school', x.vrij)).result.id;

  const t = x.school.lees(id, 'LINDE1');
  assert.deepEqual([t.ok, t.titel, t.delen[0].titel, t.delen[0].tekst], [true, 'Geschiedenis van IJmuiden', 'De haven', 'De herinnering zoals opgetekend.']);
  assert.match(t.bron, /Auteur A en Illustrator B/);
  assert.equal(x.school.lees(id, 'ANDER1').ok, false);
  assert.deepEqual(x.school.lijst('ANDER1').teksten, []);
  assert.deepEqual(x.school.lijst(undefined).teksten, []);
  assert.equal(x.school.lijst('LINDE1').teksten.length, 1);
  const ref = (await x.d.work()).educationReleases[id];
  for (const wie of [{}, { academyOrganization: 'LINDE1', academyContext: 'les' }])
    assert.equal(x.f.library.education.resolve({ releaseRef: { domain: 'library', type: 'education-release', id, version: ref.currentVersion }, ...wie }).code, 'RELEASE_AUDIENCE_DENIED');

  await x.d.command(x.d.B, 'rights.revoke', { grantId: recht, reason: 'Toch niet.' });
  assert.match(x.school.lees(id, 'LINDE1').error, /ingetrokken/);
  assert.deepEqual(x.school.lijst('LINDE1').teksten, []);
});

test('LibraryOS: teruggetrokken vrijgave en ingetrokken editie zijn dicht', async () => {
  for (const [actie, data] of [['education.withdraw', id => ({ releaseId: id, reason: 'Stop.' })], ['edition.withdraw', (id, e) => ({ editionId: e, reason: 'Stop.' })]]) {
    const x = await werk();
    for (const wie of [x.d.A, x.d.B]) await x.recht(wie, 'education.school:LINDE1');
    const id = (await x.d.command(x.d.A, 'education.release-school', x.vrij)).result.id;
    assert.equal(x.school.lees(id, 'LINDE1').ok, true);
    await x.d.command(x.d.A, actie, data(id, x.editie));
    assert.equal(x.school.lees(id, 'LINDE1').ok, false, actie);
  }
});

test('van maker naar leerling: lezen met bron, en na terugtrekken is de tekst weg', async () => {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-lestekst-'));
  const srv = await startServer({ env: { RTG_STORE: 'sqlite', RTG_DATA_DIR: map, SMTP_URL: '', RTG_AI_UIT: '1' } });
  try {
    const post = (pad, body, tok) => fetch(srv.base + pad, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body || {}) })
      .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
    const f = async (pad, body) => (await post('/api/foundation' + pad, body)).body;
    const kantoor = (await post('/api/office/login', { code: 'RTG-OFFICE' })).body.token;
    const maakSchool = async (naam) => {
      const s = await f('/school/school/maak', { naam, plaats: 'Zwolle' });
      await post('/api/office/school/decide', { code: s.schoolCode, action: 'goedkeuren' }, kantoor);
      const juf = await f('/school/personeel/aanmeld', { schoolCode: s.schoolCode, naam: 'Juf ' + naam, rol: 'leraar' });
      await f('/school/personeel/besluit', { schoolCode: s.schoolCode, beheerToken: s.beheerToken, personeelId: juf.personeelId, akkoord: true });
      const klas = await f('/school/leraar/klas/maak', { schoolCode: s.schoolCode, personeelToken: juf.personeelToken, naam: '3A', trap: 'po', fase: 'po-g3' });
      return { code: s.schoolCode, als: { klasCode: klas.code, personeelToken: juf.personeelToken } };
    };
    const linde = await maakSchool('Linde'), eik = await maakSchool('Eik');
    const g = await f('/gezin/maak', { gezinsnaam: 'Fam Aya', naam: 'Ouder', pin: '1234' });
    const p = (await f('/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Aya', rol: 'kind', groep: 'kind' })).profiel;
    const kind = { code: g.code, token: (await f('/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: p.id })).token, klasCode: linde.als.klasCode };
    await f('/school/koppel', kind);

    const reg = (await post('/api/auth/register', { name: 'Maker', email: 'maker@example.test', phone: '0612345678', password: 'VeiligWachtwoord123!', geboortedatum: '1990-01-01', tier: 'rtg' })).body;
    const wie = 'user-' + reg.state.user.id;
    let workId, n = 0;
    const lib = async (pad, data) => {
      const revisie = workId ? (await post('/api/library/work/get', { workId }, reg.token)).body.work.revision : undefined;
      const r = (await post('/api/library/' + pad, Object.assign({ operationId: 'lestekst_operatie_' + String(++n).padStart(4, '0'), data }, workId ? { workId, expectedRevision: revisie } : {}), reg.token)).body;
      assert.equal(r.ok, true, pad + ' ' + JSON.stringify(r)); return r.result;
    };
    const preview = (editionId) => post('/api/library/publication/preview', { workId, editionId }, reg.token).then(r => r.body);
    const werkId = (await lib('work/create', { title: 'Verhalen van de haven', type: 'oral-history', language: 'nl' })).id; workId = werkId;
    const node = await lib('revision/add', { kind: 'chapter', title: 'De overtocht', content: 'In 1964 voer de boot voor het eerst uit.', changeSummary: 'Eerste tekst.' });
    const a = await lib('agreement/propose', { parties: [wie], governance: 'Solowerk.', decisionRule: 'all-listed-approvers', amendmentRule: 'all-current-and-proposed-parties', departureRule: 'successor-agreement',
      editors: [wie], publisher: wie, requiredApprovers: [wie], rightsHolders: [wie] });
    await lib('agreement/accept', { agreementId: a.id, partyRef: wie, termsHash: a.termsHash });
    await lib('rights/grant', grant(workId, wie, wie));
    const e = (await lib('edition/create', { language: 'nl', territory: 'WORLD', changeSummary: 'Eerste editie.' })).id;
    await lib('edition/freeze', { editionId: e });
    const p1 = await preview(e);
    await lib('publication/consent', { editionId: e, snapshotHash: p1.snapshotHash, consentDigest: p1.consentDigest });
    await lib('publication/confirm', { editionId: e, consentDigest: (await preview(e)).consentDigest });
    await lib('rights/grant', grant(workId, wie, wie, { scope: { type: 'edition-nodes', id: e, nodeIds: [node.nodeId] }, actions: ['education'], purpose: 'education.school:' + linde.code, conditions: { attributionRequired: true } }));
    const vrij = (await lib('education/release-school', { editionId: e, nodeIds: [node.nodeId], schoolCode: linde.code, citation: 'Verhalen van de haven, editie 1.', attribution: 'M. Maker' })).id;

    assert.deepEqual((await f('/school/tekst/lijst', linde.als)).teksten.map(t => [t.id, t.van]), [[vrij, 'M. Maker']]);
    assert.deepEqual((await f('/school/tekst/lijst', eik.als)).teksten, []);
    assert.equal((await post('/api/foundation/school/tekst/lijst', { klasCode: linde.als.klasCode, personeelToken: 'fout' })).status, 403);
    const les = (als) => f('/school/module/maak', Object.assign({ titel: 'De haven', zichtbaar: true, stukken: [{ soort: 'tekst', ref: vrij }, { soort: 'uitleg', titel: 'Praat erover', tekst: 'Wat viel je op?' }] }, als));
    assert.match((await les(eik.als)).error, /niet vrijgegeven/);
    const m = (await les(linde.als)).module;
    assert.ok(!JSON.stringify(m).includes('1964'), 'School bewaart de tekst niet');
    const ziet = async () => (await f('/school/module/mijn', kind)).modules[0];
    let s = (await ziet()).stukken[0];
    assert.match(s.delen[0].tekst, /1964/); assert.match(s.bron, /M\. Maker/); assert.equal(s.zelfAf, false);
    assert.ok((await post('/api/foundation/school/module/stuk-af', Object.assign({ moduleId: m.id, stukId: s.id }, kind))).status >= 400, 'lezen wordt niet afgevinkt');

    await lib('education/withdraw', { releaseId: vrij, reason: 'Teruggetrokken.' });
    s = (await ziet()).stukken[0];
    assert.match(s.dicht, /teruggetrokken/); assert.ok(!JSON.stringify(await ziet()).includes('1964'));
    // de docent kan de rest van zijn les nog gewoon wijzigen
    const l = (await f('/school/module/lijst', linde.als)).modules[0];
    assert.equal((await post('/api/foundation/school/module/zet', Object.assign({ moduleId: m.id, titel: 'De haven, vervolg', zichtbaar: true, stukken: l.stukken }, linde.als))).status, 200);
  } finally { await stop(srv.child); fs.rmSync(map, { recursive: true, force: true }); }
});

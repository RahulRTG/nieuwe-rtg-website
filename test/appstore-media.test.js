/* Foto-inhoud doorloopt de echte scanner, beeldcontrole en diskopslag. Deze
   lokale proeven meten isolatie, races, herstel en eigen uitgang; geen claim
   over productie-ClamAV, S3-multiserveropruiming of een werkelijk cohort. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { maakAppstore } = require('../server/kern/appstore');
const { voorbeeld } = require('../server/kern/appstore/samen-voorbeeld');
const FOTO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAADHRFWHRHUFMANTIuMSw0LjMwjiV2AAAAFUlEQVR4nGOokNP4D8IMJxZE/QdhAEXMCP2u5XZBAAAAAElFTkSuQmCC', 'base64');
const invoer = (id = 'foto-verzoek-1') => ({ dataUrl: 'data:image/png;base64,' + FOTO.toString('base64'), alt: 'Vier gekleurde pixels', verzoekId: id });
function omgeving(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-appmedia-'));
  const db = { data: {}, writable: true }, save = () => fs.writeFileSync(path.join(dir, 'staat.json'), JSON.stringify(db.data));
  const antivirus = require('../server/kern/antivirus')({ db, save });
  antivirus.keurDataUrl = require('../server/kern/uploadquarantaine').maakUploadquarantaine({ dir, antivirus, clamd: process.env.RTG_MEDIA_CLAM_PROEF === '1' ? undefined : null }).keurDataUrl;
  const media = require('../server/media').maakMedia({ dir, env: {} });
  const bewerkCollectie = require('../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save });
  const motoren = [];
  const bouw = () => { const k = maakAppstore({ db, save, dir, antivirus, media, bewerkCollectie, store: 'ontwikkeling' }); motoren.push(k.appstore); return k; };
  t.after(() => { motoren.forEach(a => a.appMedia.stop()); fs.rmSync(dir, { recursive: true, force: true }); });
  const k = bouw(), a = k.appstore, w = k.appstoreWinkel;
  a.uitgeverAanvragen({ org: 'O-MEDIA', naam: 'Fotostudio', contact: 'studio@example.test' });
  a.uitgeverBesluit({ org: 'O-MEDIA', besluit: 'toegelaten', door: 'Keurder', doorKey: 'user-2' });
  const werk = voorbeeld('foto-proef');
  const r = a.inzenden({ org: 'O-MEDIA', inzender: { soort: 'persoon', id: 'user-1' }, manifest: werk.manifest, bestanden: werk.bestanden });
  assert.equal(r.status, 200, JSON.stringify(r));
  a.toegankelijk.noteer({ versieId: r.versie.id, stand: 'in-orde', fouten: 0, door: 'testmeting' });
  assert.equal(a.besluit({ versieId: r.versie.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' }).status, 200);
  for (const key of ['alice', 'bob']) {
    const u = a.distributie.nodigUit('O-MEDIA', 'foto-proef', key, 3);
    a.distributie.aanvaard(key, 'foto-proef', u.code); assert.equal(w.installeer(key, 'foto-proef', ['samen.deelnemen', 'media.eigen']).status, 200);
  }
  const upload = args => a.appMedia.kies('alice', 'foto-proef', args || invoer());
  const deel = id => {
    const p = a.samen.voorstel('alice', 'foto-proef', { tekst: 'Mijn eigen foto', mediaIds: [id], verzoekId: 'bijdrage-' + id });
    assert.equal(p.status, 200, JSON.stringify(p));
    return a.samen.publiceer('alice', 'foto-proef', p.voorstel.id).bijdrage;
  };
  return { a, w, k, media, antivirus, db, save, dir, upload, deel, herstart() { db.data = JSON.parse(fs.readFileSync(path.join(dir, 'staat.json'))); return bouw(); } };
}
test('foto is privé tot bevestiging; scanner en normalisatie lezen bytes en eigen export blijft na stoppen werken', async t => {
  const { a, w, upload, deel, media, db } = omgeving(t);
  const r = await upload(); assert.equal(r.status, 200, JSON.stringify(r)); assert.equal(r.media.stand, 'klaar');
  const id = r.media.id, intern = a.app('foto-proef').samen.media[0];
  assert.ok(db.data.av.totaal > 0);
  const bytes = await media.leesBuf(intern.ref); assert.equal(bytes.includes(Buffer.from('GPS')), false);
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
  assert.equal((await upload()).media.id, id);
  assert.equal((await upload({ ...invoer(), alt: 'Andere beschrijving' })).status, 409);
  const b = deel(id); assert.equal(b.media[0].alt, 'Vier gekleurde pixels');
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 200);
  assert.doesNotMatch(JSON.stringify(a.samen.lijst('bob', 'foto-proef')), /prive-|alice|verzoekId/);
  w.verwijder('alice', 'foto-proef');
  assert.equal((await a.appMedia.lees('alice', 'foto-proef', id)).status, 404);
  assert.equal((await a.appMedia.lees('alice', 'foto-proef', id, true)).status, 200);
  assert.equal(a.gegevens.exporteer('alice', 'foto-proef').gegevens.samen.media[0].id, id);
  assert.ok(w.nazorg('alice').some(x => x.sleutel === 'foto-proef'));
});
test('moderatie, wederzijdse blokkade en machtigingsverlies trekken ook foto-inzage in', async t => {
  const { a, w, upload, deel } = omgeving(t); const id = (await upload()).media.id, b = deel(id);
  a.samen.blokkeer('bob', 'foto-proef', { auteur: b.auteur, aan: true });
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
  a.samen.blokkeer('bob', 'foto-proef', { auteur: b.auteur, aan: false });
  a.samen.besluit('O-MEDIA', 'moderator', 'foto-proef', { id: b.id, revisie: b.revisie, besluit: 'verberg', reden: 'Onderzoek van de foto' });
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
  assert.equal((await a.appMedia.lees('moderator', 'foto-proef', id, false, 'O-MEDIA')).status, 200);
  assert.equal((await a.appMedia.lees('vreemde', 'foto-proef', id, false, 'O-VREEMD')).status, 404);
  w.verleen('bob', 'foto-proef', ['samen.deelnemen']);
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
});
test('wisontvangst volgt echte verwijdering; een mislukking is onleesbaar en herstelt na herstart', async t => {
  const e = omgeving(t), { a, upload, deel, media, herstart } = e;
  const id = (await upload()).media.id; deel(id); const ref = a.app('foto-proef').samen.media[0].ref;
  const echt = media.wisPrive; media.wisPrive = async () => { throw new Error('opslag tijdelijk weg'); };
  const r = await a.appMedia.wis('alice', 'foto-proef', id); assert.equal(r.media.stand, 'wissen');
  assert.equal(await media.bestaat(ref), true); assert.equal((await a.appMedia.lees('alice', 'foto-proef', id, true)).status, 404);
  media.wisPrive = echt;
  const nieuw = herstart().appstore; await nieuw.appMedia.herstel();
  assert.equal(nieuw.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'gewist'); assert.equal(await media.bestaat(ref), false);
  assert.equal((await nieuw.appMedia.kies('alice', 'foto-proef', invoer())).media.stand, 'gewist');
});
test('hergebruikte foto volgt elke zichtbare bijdrage zonder een oude private bijdrage openbaar te maken', async t => {
  const { a, upload, deel } = omgeving(t);
  const id = (await upload()).media.id; deel(id);
  const werk = voorbeeld('foto-proef'); werk.manifest.versie = '0.2.0'; werk.manifest.publicatie = 'openbaar';
  const r = a.inzenden({ org: 'O-MEDIA', inzender: { soort: 'persoon', id: 'user-1' }, ...werk });
  assert.equal(r.status, 200, JSON.stringify(r));
  a.toegankelijk.noteer({ versieId: r.versie.id, stand: 'in-orde', fouten: 0, door: 'testmeting' });
  assert.equal(a.besluit({ versieId: r.versie.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' }).status, 200);
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
  const p = a.samen.voorstel('alice', 'foto-proef', { tekst: 'Nu bewust openbaar', mediaIds: [id], verzoekId: 'openbaar-foto-2' });
  assert.equal(p.status, 200, JSON.stringify(p));
  const b = a.samen.publiceer('alice', 'foto-proef', p.voorstel.id).bijdrage;
  assert.equal(a.samen.lijst('bob', 'foto-proef').bijdragen.length, 1);
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 200);
  a.samen.wis('alice', 'foto-proef', b.id);
  assert.equal((await a.appMedia.lees('bob', 'foto-proef', id)).status, 404);
});
test('intrekken en opnieuw verlenen tijdens scan voorkomt bewaren en laat geen los bestand achter', async t => {
  const { a, w, upload, antivirus, dir } = omgeving(t); let los;
  antivirus.keurDataUrl = () => new Promise(resolve => { los = resolve; });
  const wacht = upload();
  while (!los) await new Promise(resolve => setImmediate(resolve));
  w.verleen('alice', 'foto-proef', ['samen.deelnemen']); w.verleen('alice', 'foto-proef', ['samen.deelnemen', 'media.eigen']);
  los({ ok: true }); assert.equal((await wacht).status, 503);
  assert.equal(a.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'gewist');
  assert.equal(fs.existsSync(path.join(dir, 'media')) ? fs.readdirSync(path.join(dir, 'media')).length : 0, 0);
});
test('wissen tijdens schrijven en intrekken tijdens lezen leveren geen late foto terug', async t => {
  const { a, w, upload, media, deel } = omgeving(t); const schrijf = media.schrijfPrive;
  let los; media.schrijfPrive = async (...args) => { await new Promise(resolve => { los = resolve; }); await schrijf(...args); };
  const wacht = upload(); while (!los) await new Promise(resolve => setImmediate(resolve));
  const id = a.app('foto-proef').samen.media[0].id;
  await a.appMedia.wis('alice', 'foto-proef', id); los(); assert.equal((await wacht).status, 503);
  assert.equal(a.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'gewist');
  media.schrijfPrive = schrijf;
  const tweede = (await upload(invoer('foto-verzoek-2'))).media.id; deel(tweede);
  const lees = media.leesBuf; media.leesBuf = async (...args) => { const bytes = await lees(...args); await new Promise(resolve => { los = resolve; }); return bytes; };
  los = null; const gelezen = a.appMedia.lees('bob', 'foto-proef', tweede); while (!los) await new Promise(resolve => setImmediate(resolve));
  w.verwijder('bob', 'foto-proef'); los(); assert.equal((await gelezen).status, 404);
});
test('ongeldige bytes, ontbrekende scanner, quota en andermans bijlage sluiten de uploadpoort', async t => {
  const { a, antivirus, upload } = omgeving(t);
  assert.equal((await upload({ ...invoer(), dataUrl: 'data:image/png;base64,' + Buffer.from('geen foto').toString('base64') })).status, 503);
  const scan = antivirus.keurDataUrl; antivirus.keurDataUrl = null; assert.equal((await upload()).status, 503); antivirus.keurDataUrl = scan;
  let id;
  for (let i = 0; i < 5; i++) { const r = await upload(invoer('foto-nr-' + i)); assert.equal(r.status, 200); id = r.media.id; }
  assert.equal((await upload(invoer('foto-nr-zes'))).status, 429);
  assert.equal(a.samen.voorstel('bob', 'foto-proef', { tekst: 'Niet mijn foto', mediaIds: [id], verzoekId: 'andermans-foto' }).status, 404);
  assert.equal((await a.appMedia.wis('bob', 'foto-proef', id)).status, 404);
  for (const sleutel of [undefined, null, '', 'onbekende-app', '__proto__', 'constructor', 'toString']) {
    const voor = JSON.stringify(a.S());
    assert.equal((await a.appMedia.wis('alice', sleutel, id)).status, 404);
    assert.equal(JSON.stringify(a.S()), voor, 'een onbekende app is geen opslagstoring en schrijft niets');
    assert.equal(Object.hasOwn(Object.prototype, 'samen'), false, 'een onbekende app mag geen prototype als opslag gebruiken');
    assert.equal(Object.hasOwn(Object, 'samen'), false);
  }
});
test('live wacht geeft gewijzigde en verwijderde bijdragen en ingetrokken toegang; dubbele wachters weigeren', async t => {
  const { a, w, upload, deel, k } = omgeving(t);
  const cursor = a.samen.lijst('bob', 'foto-proef').cursor;
  const wacht = a.samen.wacht('bob', 'foto-proef', { na: cursor });
  assert.equal((await a.samen.wacht('bob', 'foto-proef', { na: cursor })).status, 429);
  const id = (await upload()).media.id; const b = deel(id);
  const r = await wacht; assert.equal(r.bijdragen[0].id, b.id);
  const volgende = k.appstoreBrug.roep({ key: 'bob', sleutel: 'foto-proef', methode: 'samen.wacht', args: { na: r.cursor }, verleend: ['samen.deelnemen'] });
  a.samen.wis('alice', 'foto-proef', b.id); assert.deepEqual((await volgende).uit.bijdragen, []);
  const laatste = a.samen.wacht('bob', 'foto-proef', { na: a.samen.lijst('bob', 'foto-proef').cursor });
  w.verwijder('bob', 'foto-proef'); assert.equal((await laatste).status, 403);
});

test('onderbroken schrijfstap wordt na herstart opgeruimd vanuit de gereserveerde verwijzing', async t => {
  const { a, media, upload, save, herstart } = omgeving(t);
  await upload(); const m = a.app('foto-proef').samen.media[0], ref = m.ref;
  m.stand = 'bewaren'; m.op = '2000-01-01T00:00:00.000Z'; save();
  const nieuw = herstart().appstore; await nieuw.appMedia.herstel();
  assert.equal(nieuw.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'gewist');
  assert.equal(await media.bestaat(ref), false);
});
test('alle inhoud wissen wacht op de bevestigde mediaopdracht en laat bij opslaguitval de installatie intact', async t => {
  const { a, w, upload, deel, db, media } = omgeving(t);
  const id = (await upload()).media.id; deel(id);
  const ref = a.app('foto-proef').samen.media[0].ref;
  db.writable = false;
  assert.equal((await w.vernietig('alice', 'foto-proef')).status, 503);
  assert.equal(w.open('alice', 'foto-proef').ok, true);
  assert.equal(a.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'klaar');
  db.writable = true;
  assert.equal((await w.vernietig('alice', 'foto-proef')).status, 200);
  assert.equal(w.open('alice', 'foto-proef').status, 403);
  assert.equal(a.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'wissen');
  assert.equal((await a.appMedia.lees('alice', 'foto-proef', id, true)).status, 404);
  await a.appMedia.herstel();
  assert.equal(a.appMedia.mijn('alice', 'foto-proef').media[0].stand, 'gewist');
  assert.equal(await media.bestaat(ref), false);
});
test('de wisnaad vertrouwt een stille backend niet en controleert ook de warme cache', async () => {
  let object = true, kopie = true;
  const backend = { del: async () => {}, has: async () => object };
  const cache = { del: async () => {}, has: async () => kopie };
  const opslag = require('../server/media/prive-leven').maakPriveLeven({ backend, cache, put: async () => {} });
  const ref = opslag.reserveerPrive('image/png');
  await assert.rejects(opslag.wisPrive(ref), /nog niet volledig/);
  object = false; await assert.rejects(opslag.wisPrive(ref), /nog niet volledig/);
  kopie = false; assert.equal(await opslag.wisPrive(ref), true);
  await assert.rejects(opslag.wisPrive('../ander-bestand'), /Ongeldige/);
});

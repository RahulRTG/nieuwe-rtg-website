/* PRIVÉ TOT BEVESTIGDE VERBETERING. Controleert de werkelijke App Store-kern:
   geen catalogus- of bestandslek, hercontrole bij intrekken, gescheiden eigen
   bron, concurrent bewaren, expliciet gedeelde feedback en een geteste release
   voordat een melder kan sluiten. Geen scanner- of betaalbewijs. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { maakAppstore } = require('../server/kern/appstore');
function omgeving(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-prive-lus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = { data: {}, writable: true }, args = { db, save() {}, dir,
    store: 'ontwikkeling', bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save() {} }),
    antivirus: { scan: () => ({ verdict: 'schoon', redenen: [] }) } };
  const k = maakAppstore(args), a = k.appstore, w = k.appstoreWinkel;
  a.uitgeverAanvragen({ org: 'O-MAKER', naam: 'Mijn studio', contact: 'a@example.test' });
  a.uitgeverBesluit({ org: 'O-MAKER', besluit: 'toegelaten', door: 'Keurder', doorKey: 'user-2' });
  const manifest = { sleutel: 'mijn-prive-app', naam: 'Mijn privé-app', uitleg: 'Een eigen toepassing met een volledige herstellus.',
    versie: '1.0.0', categorie: 'leven', publicatie: 'prive', machtigingen: [] };
  const bestanden = [{ pad: 'index.html', inhoud: '<!doctype html><html lang="nl"><head><title>Mijn app</title></head><body><p>Eigen inhoud</p></body></html>' }];
  function zend(m = manifest) {
    const r = a.inzenden({ org: 'O-MAKER', inzender: { soort: 'persoon', id: 'user-1' }, manifest: m, bestanden });
    assert.equal(r.status, 200, JSON.stringify(r)); return r.versie;
  }
  function publiceer(m = manifest) {
    const v = zend(m);
    a.toegankelijk.noteer({ versieId: v.id, stand: 'in-orde', fouten: 0, door: 'meting' });
    assert.equal(a.besluit({ versieId: v.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' }).status, 200);
    return v;
  }
  function nodig(key = 'lid') {
    const u = a.distributie.nodigUit('O-MAKER', manifest.sleutel, 'Tester', 2);
    assert.equal(a.distributie.aanvaard(key, manifest.sleutel, u.code).status, 200);
    return u;
  }
  return { a, w, args, dir, manifest, bestanden, zend, publiceer, nodig };
}
test('privé is overal afgeschermd; aanvaarden verleent geen installatie of brugmachtiging', t => {
  const { a, w, publiceer, nodig } = omgeving(t);
  const v = publiceer(), s = v.sleutel;
  assert.equal(w.catalogus({}, 'ander').totaal, 0);
  assert.equal(w.catalogus({}, 'user-1').totaal, 1);
  assert.equal(w.installeer('ander', s, []).status, 404);
  assert.equal(w.magCel(s, v.hash), false);
  const u = nodig();
  assert.equal(a.distributie.aanvaard('ander', s, u.code).status, 404);
  assert.equal(w.open('lid', s).status, 403);
  assert.equal(w.installeer('lid', s, []).status, 200);
  const o = w.open('lid', s);
  assert.deepEqual(o.machtigingen, []);
  const token = o.start.split('/')[4];
  assert.equal(w.magCel(s, v.hash, token), true);
  assert.equal(w.magCel(s, v.hash, token + 'x'), false);
  assert.equal(w.magCel('andere-app', v.hash, token), false);
  assert.doesNotMatch(JSON.stringify(a.distributie.overzicht('O-MAKER', s)), /"key"|"codeHash"|"lid"/);
  assert.equal(a.distributie.intrekken('O-ANDER', s, u.id).status, 404);
  a.distributie.intrekken('O-MAKER', s, u.id);
  assert.equal(w.magCel(s, v.hash, token), false);
  assert.equal(w.open('lid', s).status, 404);
  assert.deepEqual(w.mijn('lid'), []);
});
test('celkaart overleeft herstart, maar geen verlopen toegang, gewijzigde verlening of release', t => {
  const { a, w, publiceer, nodig, args, manifest } = omgeving(t);
  const v = publiceer(); nodig(); w.installeer('lid', v.sleutel, []);
  const token = w.open('lid', v.sleutel).start.split('/')[4];
  const her = maakAppstore(args);
  assert.equal(her.appstoreWinkel.magCel(v.sleutel, v.hash, token), true);
  a.app(v.sleutel).toegang[0].tot = '2000-01-01T00:00:00Z';
  assert.equal(w.magCel(v.sleutel, v.hash, token), false);
  nodig();
  assert.equal(w.magCel(v.sleutel, v.hash, token), false, 'een nieuwe uitnodiging herleeft geen oude kaart');
  w.verwijder('lid', v.sleutel);
  assert.equal(w.magCel(v.sleutel, v.hash, token), false);
  w.installeer('lid', v.sleutel, []);
  const nieuwToken = w.open('lid', v.sleutel).start.split('/')[4];
  publiceer({ ...manifest, versie: '1.0.1' });
  assert.equal(w.magCel(v.sleutel, v.hash, nieuwToken), false);
});
test('alleen de uitgever leest eigen bron; revisie voorkomt verloren wijzigingen en wissen raakt geen release', t => {
  const { a, w, manifest, bestanden, publiceer } = omgeving(t);
  const r = a.projectwerk.bewaar('O-MAKER', 'user-1', { manifest, bestanden, revisie: 0 });
  assert.equal(r.status, 200);
  assert.equal(a.projectwerk.lees('O-ANDER', manifest.sleutel).status, 404);
  assert.equal(w.catalogus({}, 'user-1').totaal, 0);
  assert.equal(a.projectwerk.bewaar('O-MAKER', 'user-1', { manifest, bestanden, revisie: 0 }).status, 409);
  const werk = a.projectwerk.lees('O-MAKER', manifest.sleutel).werk;
  assert.equal(Buffer.from(werk.bestanden[0].inhoud, 'base64').toString(), bestanden[0].inhoud);
  assert.equal(werk.manifest.publicatie, 'prive');
  const v = publiceer();
  assert.equal(a.projectwerk.wisConcept('O-MAKER', manifest.sleutel, 1).status, 200);
  assert.equal(a.app(v.sleutel).live, v.id);
  assert.ok(a.projectwerk.lees('O-MAKER', v.sleutel).werk.bestanden.length);
  assert.equal(a.projectwerk.bewaar('O-MAKER', 'user-1', { manifest, bestanden, revisie: 1 }).status, 409);
  a.intrekken({ sleutel: v.sleutel, reden: 'Stoppen met deze app', door: 'Maker', doorOrg: 'O-MAKER' });
  assert.ok(a.projectwerk.lees('O-MAKER', v.sleutel).werk.bestanden.length, 'eigen bron blijft na intrekken exporteerbaar');
});
test('visibility gaat met een exact beoordeelde versie mee, zonder publiek concept', t => {
  const { a, w, publiceer, zend, manifest } = omgeving(t);
  publiceer();
  const v = zend({ ...manifest, publicatie: 'openbaar', versie: '1.1.0' });
  assert.equal(w.catalogus({}, 'ander').totaal, 0);
  assert.equal(a.besluit({ versieId: v.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' }).status, 409);
  a.toegankelijk.noteer({ versieId: v.id, stand: 'in-orde', fouten: 0, door: 'meting' });
  a.besluit({ versieId: v.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' });
  assert.equal(w.catalogus({}, 'ander').totaal, 1);
});
test('feedback sluit alleen na een nieuwe publicatie en bevestiging; andere leden en uitgevers zien niets', t => {
  const { a, w, publiceer, nodig, manifest } = omgeving(t);
  publiceer(); nodig(); w.installeer('lid', manifest.sleutel, []);
  const vraag = { sleutel: manifest.sleutel, titel: 'Een verbetering', inhoud: 'De knop is nog niet duidelijk genoeg.', verzoekId: 'vraag-0001' };
  assert.equal(a.feedback.meld('lid', vraag).status, 400);
  const f = a.feedback.meld('lid', { ...vraag, delen: true }).melding;
  assert.equal(a.feedback.meld('lid', { ...vraag, delen: true }).melding.id, f.id);
  assert.deepEqual(a.feedback.leesLid('ander', manifest.sleutel).meldingen, []);
  assert.equal(a.feedback.leesUitgever('O-ANDER', manifest.sleutel).status, 404);
  const data = { sleutel: manifest.sleutel, id: f.id, revisie: 1, inhoud: 'De knop heeft nu een beschrijving.' };
  assert.equal(a.feedback.antwoord('O-MAKER', { ...data, versieId: f.bronVersie }).status, 409);
  assert.equal(a.feedback.terug('lid', { ...data, akkoord: true }).status, 409);
  const v = publiceer({ ...manifest, versie: '1.0.1' });
  assert.equal(a.feedback.antwoord('O-MAKER', { ...data, versieId: v.id }).melding.stand, 'wacht-op-melder');
  assert.equal(a.feedback.terug('ander', { ...data, revisie: 2, akkoord: true }).status, 404);
  assert.equal(a.feedback.terug('lid', { ...data, revisie: 2, akkoord: true }).melding.stand, 'bevestigd');
  assert.equal(a.feedback.terug('lid', { ...data, revisie: 3, akkoord: false }).melding.stand, 'bij-uitgever');
  assert.doesNotMatch(JSON.stringify(a.feedback.leesUitgever('O-MAKER', manifest.sleutel)), /"key"|"verzoekId"/);
});
test('private celkaarten komen niet in logs, cache of service-workeropslag', t => {
  const { w, publiceer, nodig } = omgeving(t);
  const v = publiceer(); nodig(); w.installeer('lid', v.sleutel, []);
  const start = w.open('lid', v.sleutel).start;
  assert.ok(start.includes('/api/'), 'ook oudere service workers slaan deze URL over');
  const veilig = require('../server/kern/journaalvorm').padVorm(start);
  assert.match(veilig, /\/appcel\/api\/prive\/:ticket\//);
  assert.ok(!veilig.includes(start.split('/')[4]));
  const sw = fs.readFileSync(path.join(__dirname, '../public/sw.js'), 'utf8');
  assert.ok(sw.includes("url.pathname.startsWith('/appcel/')"));
});


test('export na stoppen bevat alleen het eigen potje, kopieert de bron niet en schrijven in export verandert niets', t => {
  const { a, publiceer, nodig } = omgeving(t);
  const v = publiceer(); nodig();
  a.S().opslag[v.sleutel] = { lid: { eigen: 'mijn werk' }, ander: { geheim: 'andermans werk' } };
  a.S().bakjes.lid = { [v.sleutel]: [{ tekst: 'Eigen bericht' }] };
  a.intrekken({ sleutel: v.sleutel, reden: 'Stoppen met deze toepassing', door: 'Maker', doorOrg: 'O-MAKER' });
  const r = a.gegevens.exporteer('lid', v.sleutel);
  assert.deepEqual(r.gegevens.opslag, { eigen: 'mijn werk' });
  assert.equal(r.gegevens.berichten.length, 1);
  assert.doesNotMatch(JSON.stringify(r), /andermans|inhoud.*doctype/);
  r.gegevens.opslag.eigen = 'veranderd';
  assert.equal(a.gegevens.exporteer('lid', v.sleutel).gegevens.opslag.eigen, 'mijn werk');
  assert.deepEqual(a.gegevens.exporteer('buitenstaander', v.sleutel).gegevens.opslag, {});
});

test('export behandelt een onbekende geldige app hetzelfde als een app zonder eigen inhoud; sessie bepaalt eigenaar', t => {
  const { a, w, publiceer, nodig } = omgeving(t);
  const v = publiceer(); nodig();
  assert.equal(w.installeer('lid', v.sleutel, []).status, 200);
  assert.equal(a.feedback.meld('lid', { sleutel: v.sleutel, titel: 'Melding van A',
    inhoud: 'Dit bericht hoort alleen bij eigenaar A.', delen: true, verzoekId: 'export-proef-001' }).status, 200);
  a.S().opslag[v.sleutel] = { lid: { geheim: 'alleen-van-a' }, ander: { eigen: 'alleen-van-b' } };
  a.S().bakjes.lid = { [v.sleutel]: [{ tekst: 'bericht-van-a' }] };
  const handlers = {};
  const auth = (_req, _res, next) => next();
  require('../server/routes/appstore/nazorg')({ app: { post(pad, poort, fn) { assert.equal(poort, auth); handlers[pad] = fn; } }, auth, appstore: a });
  function vraag(key, sleutel) {
    let status = 200, body;
    handlers['/api/appstore/eigen-inhoud']({ session: { key }, body: { sleutel, key: 'lid', eigenaar: 'lid' } }, {
      status(s) { status = s; return this; }, json(v) { body = v; }
    });
    return { status, body };
  }
  assert.equal(vraag('lid', v.sleutel).body.gegevens.opslag.geheim, 'alleen-van-a');
  for (const [key, sleutel, opslag] of [
    ['ander', v.sleutel, { eigen: 'alleen-van-b' }],
    ['buitenstaander', v.sleutel, {}],
    ['buitenstaander', 'zz-onbekende-app', {}]
  ]) {
    let r = vraag('lid', v.sleutel);
    assert.equal(r.body.gegevens.berichten.length, 1, 'de eigenaar heeft aantoonbaar een bericht');
    assert.equal(r.body.gegevens.meldingen.length, 1, 'de eigenaar heeft aantoonbaar feedback');
    r = vraag(key, sleutel);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.gegevens.opslag, opslag);
    assert.deepEqual(r.body.gegevens.berichten, []);
    assert.deepEqual(r.body.gegevens.meldingen, []);
    assert.doesNotMatch(JSON.stringify(r), /alleen-van-a|bericht-van-a|Melding van A/);
  }
  assert.equal(vraag('buitenstaander', 'ZZ-onbekende-app').status, 400, 'oude tegeninvoer strandt op syntaxis');
});

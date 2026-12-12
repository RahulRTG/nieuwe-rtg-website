/* Gedeelde tekst bewaakt toestemming, appisolatie, onafhankelijk bezwaar en de
   eigen uitgang. Echte kern met lokale scannerfixture. Geen verklaring over een live cohort,
   productiescanner, multiserver-capaciteit of externe kopieën van gedeelde tekst. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { maakAppstore } = require('../server/kern/appstore');
const { voorbeeld } = require('../server/kern/appstore/samen-voorbeeld');
function omgeving(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-samen-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let db = { data: {}, writable: true };
  const save = () => fs.writeFileSync(path.join(dir, 'staat.json'), JSON.stringify(db.data));
  const bouw = () => maakAppstore({ db, save, dir, store: 'ontwikkeling',
    bewerkCollectie: require('../server/db/collectie-bewerken')({ store: 'ontwikkeling', db, save }),
    antivirus: { scan: () => ({ verdict: 'schoon', redenen: [] }) } });
  const k = bouw(), a = k.appstore, w = k.appstoreWinkel;
  a.uitgeverAanvragen({ org: 'O-SAMEN', naam: 'Samenstudio', contact: 'studio@example.test' });
  a.uitgeverBesluit({ org: 'O-SAMEN', besluit: 'toegelaten', door: 'Keurder', doorKey: 'user-2' });
  function publiceer(sleutel = 'samen-proef', publicatie = 'prive', versie = '0.1.0') {
    const werk = voorbeeld(sleutel); Object.assign(werk.manifest, { publicatie, versie });
    const r = a.inzenden({ org: 'O-SAMEN', inzender: { soort: 'persoon', id: 'user-1' }, manifest: werk.manifest, bestanden: werk.bestanden });
    assert.equal(r.status, 200, JSON.stringify(r));
    a.toegankelijk.noteer({ versieId: r.versie.id, stand: 'in-orde', fouten: 0, door: 'testmeting' });
    assert.equal(a.besluit({ versieId: r.versie.id, besluit: 'gepubliceerd', door: 'Keurder', doorKey: 'user-2' }).status, 200);
    return r.versie;
  }
  publiceer();
  function toegang(key, sleutel = 'samen-proef') {
    const r = a.distributie.nodigUit('O-SAMEN', sleutel, key, 3);
    assert.equal(a.distributie.aanvaard(key, sleutel, r.code).status, 200);
    assert.equal(w.installeer(key, sleutel, ['samen.deelnemen']).status, 200); return r;
  }
  toegang('alice'); toegang('bob');
  const voorstel = (key = 'alice', tekst = 'Een gedeeld eigen idee.', verzoekId = 'vast-verzoek-01', sleutel = 'samen-proef') => a.samen.voorstel(key, sleutel, { tekst, verzoekId });
  const deel = (key = 'alice', tekst, id) => {
    const p = voorstel(key, tekst, id); assert.equal(p.status, 200, JSON.stringify(p));
    const r = a.samen.publiceer(key, 'samen-proef', p.voorstel.id); assert.equal(r.status, 200); return r.bijdrage;
  };
  return { a, w, k, db, dir, publiceer, toegang, voorstel, deel,
    herstart() { db = { data: JSON.parse(fs.readFileSync(path.join(dir, 'staat.json'))) }; return bouw(); } };
}
test('lege en bestaande appinhoud lezen maakt geen opslag aan', t => {
  const { a, db, voorstel } = omgeving(t);
  const geld = require('../server/kern/appstore/geld')({ ...a });
  for (const bestaand of [false, true]) {
    if (bestaand) assert.equal(voorstel().status, 200);
    const voor = JSON.stringify(db.data);
    const eerste = a.samen.lijst('alice', 'samen-proef');
    assert.equal(eerste.status, 200);
    assert.equal(a.samen.lijst('alice', 'samen-proef', { na: eerste.cursor }).gewijzigd, false);
    assert.equal(a.samen.mijn('alice', 'samen-proef').status, 200);
    assert.equal(a.samen.beheer('O-SAMEN', 'samen-proef').status, 200);
    assert.equal(a.samen.mediaZichtbaar('alice', 'samen-proef', 'ontbreekt'), false);
    assert.deepEqual(a.appMedia.mijn('alice', 'samen-proef').media, []);
    assert.equal(geld.omzet('O-SAMEN').aantal, 0);
    assert.equal(geld.gekocht('alice', 'samen-proef'), null);
    assert.deepEqual(geld.openRechten(), []);
    assert.equal(JSON.stringify(db.data), voor, 'lezingen houden de bron exact gelijk');
  }
});

test('delen vraagt een apart bevestigd voorstel; identiteit, app en rechten zijn geen invoervelden', t => {
  const { a, k, w, voorstel } = omgeving(t);
  const p = voorstel(); assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen.length, 0);
  assert.equal(a.samen.publiceer('bob', 'samen-proef', p.voorstel.id).status, 404);
  assert.equal(a.samen.publiceer('alice', 'ander-app', p.voorstel.id).status, 403);
  assert.equal(k.appstoreBrug.roep({ key: 'alice', sleutel: 'samen-proef', methode: 'samen.publiceer', args: { id: p.voorstel.id }, verleend: ['samen.deelnemen'] }).status, 400);
  const r = a.samen.publiceer('alice', 'samen-proef', p.voorstel.id); assert.equal(r.geplaatst, true);
  assert.equal(a.samen.publiceer('alice', 'samen-proef', p.voorstel.id).bijdrage.id, r.bijdrage.id);
  assert.equal(voorstel().bijdrage.id, r.bijdrage.id);
  assert.equal(voorstel('alice', 'Andere tekst voor dezelfde sleutel').status, 409);
  assert.doesNotMatch(JSON.stringify(a.samen.lijst('bob', 'samen-proef')), /alice|bob|verzoekId|bronVersie|digest/);
  w.verleen('bob', 'samen-proef', []);
  assert.equal(a.samen.lijst('bob', 'samen-proef').status, 403);
});
test('versie, vervaltijd, uitnodiging, installatie en opnieuw verleende machtiging binden de bevestiging', t => {
  const { a, w, voorstel, toegang, publiceer } = omgeving(t);
  const p = voorstel(); w.verleen('alice', 'samen-proef', []); w.verleen('alice', 'samen-proef', ['samen.deelnemen']);
  assert.equal(a.samen.publiceer('alice', 'samen-proef', p.voorstel.id).status, 409);
  const q = voorstel('alice', 'Een tweede idee', 'vast-verzoek-02');
  w.verwijder('alice', 'samen-proef'); w.installeer('alice', 'samen-proef', ['samen.deelnemen']);
  assert.equal(a.samen.publiceer('alice', 'samen-proef', q.voorstel.id).status, 409);
  const r = voorstel('alice', 'Een derde idee', 'vast-verzoek-03');
  a.app('samen-proef').samen.voorstellen.find(x => x.id === r.voorstel.id).tot = '2000-01-01T00:00:00.000Z';
  assert.equal(a.samen.publiceer('alice', 'samen-proef', r.voorstel.id).status, 409);
  const v = voorstel('alice', 'Nog een idee', 'vast-verzoek-04'); publiceer('samen-proef', 'prive', '0.2.0');
  assert.equal(a.samen.publiceer('alice', 'samen-proef', v.voorstel.id).status, 409);
  const u = toegang('carol'); const x = voorstel('carol', 'Idee van Carol', 'vast-verzoek-05');
  a.distributie.intrekken('O-SAMEN', 'samen-proef', u.id); toegang('carol');
  assert.equal(a.samen.publiceer('carol', 'samen-proef', x.voorstel.id).status, 409);
});
test('private inhoud wordt niet openbaar bij een publieke release en lekt nooit naar een andere app', t => {
  const { a, w, deel, publiceer } = omgeving(t); const b = deel();
  assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen[0].id, b.id);
  publiceer('samen-proef', 'openbaar', '0.2.0'); w.installeer('vreemde', 'samen-proef', ['samen.deelnemen']);
  assert.equal(a.samen.lijst('vreemde', 'samen-proef').bijdragen.length, 0);
  assert.equal(a.samen.mijn('alice', 'samen-proef').bijdragen.length, 1);
  publiceer('ander-project', 'openbaar'); w.installeer('bob', 'ander-project', ['samen.deelnemen']);
  assert.equal(a.samen.lijst('bob', 'ander-project').bijdragen.length, 0);
  assert.equal(a.samen.wis('bob', 'samen-proef', b.id).status, 404);
  assert.equal(a.samen.beheer('O-ANDER', 'samen-proef').status, 404);
});
test('melden → verbergen → eigen bezwaar → andere beoordelaar → herstel geeft beide mensen een antwoord', t => {
  const { a, deel } = omgeving(t); const b = deel();
  const melding = { id: b.id, reden: 'Deze tekst is niet juist.' };
  assert.equal(a.samen.meld('bob', 'samen-proef', melding).status, 200);
  assert.equal(a.samen.meld('bob', 'samen-proef', melding).status, 200);
  let rij = a.samen.beheer('O-SAMEN', 'samen-proef').bijdragen[0];
  assert.equal(rij.meldingen.length, 1);
  assert.doesNotMatch(JSON.stringify(rij), /alice|bob|beoordeeldDoor|verzoekId/);
  const besluit = { id: b.id, revisie: rij.revisie, besluit: 'verberg', reden: 'We onderzoeken de gemelde fout.' };
  assert.equal(a.samen.besluit('O-SAMEN', 'alice', 'samen-proef', besluit).status, 403);
  assert.equal(a.samen.besluit('O-SAMEN', 'mod-1', 'samen-proef', { ...besluit, revisie: 1 }).status, 409);
  assert.equal(a.samen.besluit('O-SAMEN', 'mod-1', 'samen-proef', besluit).status, 200);
  assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen.length, 0);
  rij = a.samen.mijn('alice', 'samen-proef').bijdragen[0];
  assert.equal(a.samen.bezwaar('bob', 'samen-proef', { id: b.id, revisie: rij.revisie, reden: 'Ik ben een ander.' }).status, 404);
  assert.equal(a.samen.bezwaar('alice', 'samen-proef', { id: b.id, revisie: rij.revisie, reden: 'De tekst klopt wel, dit is mijn uitleg.' }).status, 200);
  rij = a.samen.beheer('O-SAMEN', 'samen-proef').bijdragen[0];
  const herstel = { id: b.id, revisie: rij.revisie, besluit: 'herstel', reden: 'Na controle is de tekst juist.' };
  assert.equal(a.samen.besluit('O-SAMEN', 'mod-1', 'samen-proef', herstel).status, 403);
  assert.equal(a.samen.besluit('O-SAMEN', 'mod-2', 'samen-proef', herstel).status, 200);
  assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen.length, 1);
  assert.equal(a.samen.mijn('alice', 'samen-proef').bijdragen[0].bezwaar.antwoord, herstel.reden);
  assert.equal(a.samen.mijn('bob', 'samen-proef').meldingen[0].antwoord, herstel.reden);
  const besluiten = a.journaal().filter(r => r.wat === 'app-inhoud-beoordeeld');
  assert.deepEqual(besluiten.map(r => r.intern.doorKey), ['mod-2', 'mod-1']);
  assert.doesNotMatch(JSON.stringify(a.journaalVan('O-SAMEN')), /mod-1|mod-2|doorKey/);
});
test('blokkeren werkt in beide richtingen, is intrekbaar en verandert de leespositie', t => {
  const { a, deel } = omgeving(t); const alice = deel(), bob = deel('bob', 'Een ander eigen idee', 'bob-verzoek-01');
  const cursor = a.samen.lijst('bob', 'samen-proef').cursor;
  assert.equal(a.samen.blokkeer('bob', 'samen-proef', { auteur: alice.auteur, aan: true }).status, 200);
  assert.deepEqual(a.samen.lijst('bob', 'samen-proef', { na: cursor }).bijdragen.map(x => x.id), [bob.id]);
  assert.deepEqual(a.samen.lijst('alice', 'samen-proef').bijdragen.map(x => x.id), [alice.id]);
  assert.equal(a.samen.lijst('bob', 'samen-proef', { na: cursor }).gewijzigd, true);
  a.samen.blokkeer('bob', 'samen-proef', { auteur: alice.auteur, aan: false });
  assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen.length, 2);
});
test('herstart leest echte opgeslagen inhoud; export en wissen werken na intrekken zonder herleven door retry', t => {
  const { a, w, deel, herstart, voorstel } = omgeving(t); const b = deel();
  const her = herstart(); assert.equal(her.appstore.samen.lijst('bob', 'samen-proef').bijdragen[0].tekst, b.tekst);
  a.intrekken({ sleutel: 'samen-proef', reden: 'Deze app stopt voor nu.', door: 'Maker', doorOrg: 'O-SAMEN' });
  assert.equal(a.samen.lijst('alice', 'samen-proef').status, 403);
  assert.equal(a.gegevens.exporteer('alice', 'samen-proef').gegevens.samen.bijdragen[0].tekst, b.tekst);
  assert.deepEqual(a.gegevens.exporteer('bob', 'samen-proef').gegevens.samen.bijdragen, []);
  assert.equal(w.nazorg('alice')[0].gedeeld, 1);
  w.wisOpslag('alice', 'samen-proef');
  assert.equal(a.samen.mijn('alice', 'samen-proef').bijdragen[0].tekst, '');
  assert.equal(a.samen.publiceer('alice', 'samen-proef', b.voorstelId).status, 403);
  assert.equal(voorstel().status, 403);
});
test('bytegrens, leespositie en dubbele verzoekinhoud weigeren zonder extra gedeelde inhoud', t => {
  const { a, voorstel, deel } = omgeving(t);
  assert.equal(voorstel('alice', '😀'.repeat(1025)).status, 400);
  assert.equal(voorstel('alice', 'Geldige inhoud', '__proto__').status, 200);
  assert.equal(a.samen.lijst('bob', 'samen-proef', { na: -1 }).status, 400);
  for (let i = 0; i < 32; i++) deel('alice', 'Eigen idee nummer ' + i, 'volgnummer-' + String(i).padStart(3, '0'));
  const eerste = a.samen.lijst('bob', 'samen-proef'); assert.equal(eerste.bijdragen.length, 30);
  const tweede = a.samen.lijst('bob', 'samen-proef', { voor: eerste.volgende }); assert.equal(tweede.bijdragen.length, 2);
  assert.equal(new Set([...eerste.bijdragen, ...tweede.bijdragen].map(b => b.id)).size, 32);
});

test('voorstelquota zijn per lid begrensd; annuleren maakt ruimte en wist de oude bevestiging', t => {
  const { a, voorstel } = omgeving(t);
  const voorstellen = [];
  for (let i = 0; i < 5; i++) voorstellen.push(voorstel('alice', 'Voorstel ' + i, 'voorstel-' + i).voorstel);
  assert.equal(voorstel('alice', 'Voorstel zes', 'voorstel-zes').status, 429);
  assert.equal(voorstel('bob', 'Eigen ruimte', 'bob-voorstel').status, 200);
  const p = voorstellen[0];
  assert.equal(a.samen.annuleer('bob', 'samen-proef', p.id).status, 404);
  assert.equal(a.samen.annuleer('alice', 'samen-proef', p.id).status, 200);
  assert.equal(a.samen.annuleer('alice', 'samen-proef', p.id).status, 200);
  assert.equal(a.samen.publiceer('alice', 'samen-proef', p.id).status, 404);
  assert.equal(voorstel('alice', 'Voorstel zes', 'voorstel-zes').status, 200);
});

test('wissen behoudt alleen een tombstone; oude verzoeksleutels en bevestigingen herleven geen inhoud', t => {
  const { a, voorstel } = omgeving(t); const p = voorstel();
  const b = a.samen.publiceer('alice', 'samen-proef', p.voorstel.id).bijdrage;
  a.samen.wis('alice', 'samen-proef', b.id);
  assert.equal(a.samen.publiceer('alice', 'samen-proef', p.voorstel.id).geplaatst, false);
  assert.equal(voorstel().geplaatst, false);
  assert.equal(a.samen.lijst('bob', 'samen-proef').bijdragen.length, 0);
  assert.equal(a.samen.mijn('alice', 'samen-proef').bijdragen[0].tekst, '');
});

test('ook alleen een voorstel of blokkade houdt export en wissen na stoppen bereikbaar', t => {
  const { a, w, voorstel, deel } = omgeving(t);
  const p = voorstel('bob', 'Nog niet gedeeld idee', 'bob-nog-prive').voorstel;
  w.verwijder('bob', 'samen-proef');
  assert.equal(w.nazorg('bob')[0].sleutel, 'samen-proef');
  assert.equal(a.gegevens.exporteer('bob', 'samen-proef').gegevens.samen.voorstellen[0].tekst, p.tekst);
  assert.deepEqual(a.samen.mijn('alice', 'samen-proef').voorstellen, []);
  assert.equal(a.samen.beheer('O-SAMEN', 'samen-proef').bijdragen.length, 0);
  a.samen.annuleer('bob', 'samen-proef', p.id);
  assert.deepEqual(w.nazorg('bob'), []);
  w.installeer('bob', 'samen-proef', ['samen.deelnemen']);
  const b = deel();
  a.samen.blokkeer('bob', 'samen-proef', { auteur: b.auteur, aan: true });
  w.verwijder('bob', 'samen-proef');
  assert.equal(w.nazorg('bob')[0].sleutel, 'samen-proef');
  assert.deepEqual(a.gegevens.exporteer('bob', 'samen-proef').gegevens.samen.blokkades, [b.auteur]);
  w.wisOpslag('bob', 'samen-proef');
  assert.deepEqual(w.nazorg('bob'), []);
  assert.deepEqual(a.samen.mijn('bob', 'samen-proef').blokkades, []);
  assert.equal(a.samen.mijn('alice', 'samen-proef').bijdragen[0].tekst, b.tekst);
});

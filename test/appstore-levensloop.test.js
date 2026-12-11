/* DE LEVENSLOOP NA PUBLICATIE -- een intrekking sluit uitvoering, maar laat de
   eigenaar zijn inhoud en aankoopafhandeling beheren. Herinzenden vraagt een
   nieuwe keuring; schorsen volgt dezelfde intrekroute; dezelfde aankoop wordt
   niet tweemaal terugbetaald. Deze kernproeven bewaken ook ledenisolatie en de
   volgende stap voor de uitgever. De echte routes en browser staan daarnaast
   in appstore.test.js, appstore-geld.test.js en appstore.e2e.js. */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { maakAppstore } = require('../server/kern/appstore');

function omgeving(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-store-lus-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const db = { data: {} };
  let betalingen = 0;
  const deps = { db, dir, save() {},
    // Deze proeven gaan over de levensloop; de scanner en browserkeuring
    // hebben afzonderlijke integratieproeven. Geen productie-uitwijk.
    antivirus: { scan: () => ({ verdict: 'schoon', redenen: [] }) },
    pay: { verkoop: async () => { betalingen++; return {}; },
      terugGave: async () => { betalingen++; return { centen: 500, delen: [] }; } } };
  const geheel = maakAppstore(deps);
  const k = geheel.appstore, winkel = geheel.appstoreWinkel;
  k.uitgeverAanvragen({ org: 'O-BOUWER', naam: 'Eigen studio', contact: 'studio@example.test' });
  assert.equal(k.uitgeverBesluit({ org: 'O-BOUWER', besluit: 'toegelaten', door: 'RTG', doorKey: 'user-2' }).status, 200);
  const manifest = { sleutel: 'eigen-app', naam: 'Eigen app', versie: '1.0.0',
    uitleg: 'Een eigen toepassing voor de volledige publicatie- en herstellus.', categorie: 'leven', machtigingen: [] };
  const bestanden = [{ pad: 'index.html', inhoud: '<!doctype html><html lang="nl"><head><title>Eigen app</title></head><body><p>Mijn toepassing</p></body></html>' }];
  const inzenden = () => k.inzenden({ org: 'O-BOUWER', manifest, bestanden,
    inzender: { soort: 'persoon', id: 'user-1' } });
  const besluit = (id, keuze = 'gepubliceerd') => k.besluit({ versieId: id, besluit: keuze,
    reden: 'De toepassing is opnieuw inhoudelijk beoordeeld.', door: 'RTG', doorKey: 'user-2' });
  const keur = id => k.toegankelijk.noteer({ versieId: id, stand: 'in-orde', fouten: 0, door: 'keurloper' });
  const publiceer = () => {
    const r = inzenden(); assert.equal(r.status, 200, JSON.stringify(r));
    keur(r.versie.id); assert.equal(besluit(r.versie.id).status, 200);
    return r.versie;
  };
  return { k, winkel, db, deps, inzenden, besluit, keur, publiceer, betalingen: () => betalingen };
}

test('uitgever ziet wie de volgende stap heeft, inclusief toegankelijkheid en afwijzing', t => {
  const { k, inzenden, besluit, keur } = omgeving(t);
  const v = inzenden().versie;
  const stap = () => k.mijnUitgeverij('O-BOUWER').apps[0].vervolg;
  assert.equal(stap().stand, 'keuring');
  assert.equal(stap().eigenaar, 'RTG');
  k.toegankelijk.noteer({ versieId: v.id, stand: 'blokkeert', fouten: 1, door: 'keurloper' });
  assert.equal(stap().stand, 'herstellen');
  keur(v.id);
  assert.equal(stap().stand, 'beoordeling');
  assert.equal(besluit(v.id, 'geweigerd').status, 200);
  assert.match(stap().tekst, /inhoudelijk beoordeeld/);
  const her = inzenden().versie;
  keur(her.id); assert.equal(besluit(her.id).status, 200);
  assert.equal(stap().stand, 'onderhouden');
  assert.deepEqual(k.mijnUitgeverij('O-ANDER').apps, []);
});

test('intrekken houdt de uitgang vindbaar; verwijderen bewaart inhoud, wissen is per lid', t => {
  const { k, winkel, publiceer } = omgeving(t);
  const v = publiceer();
  assert.equal(winkel.installeer('user-10', 'eigen-app', []).status, 200);
  k.S().opslag['eigen-app'] = { 'user-10': { eigen: 'privé' }, 'user-11': { ander: 'geheim' } };
  k.S().bakjes['user-10'] = { 'eigen-app': [{ tekst: 'privébericht' }] };
  k.intrekken({ sleutel: 'eigen-app', door: 'Maker', doorOrg: 'O-BOUWER', reden: 'Een fout herstellen' });
  assert.deepEqual(winkel.mijn('user-10'), []);
  assert.equal(winkel.open('user-10', 'eigen-app').status, 404);
  assert.equal(winkel.magCel('eigen-app', v.hash), false);
  const nazorg = winkel.nazorg('user-10');
  assert.equal(nazorg.length, 1);
  assert.equal(nazorg[0].waarden, 1);
  assert.equal(nazorg[0].berichten, 1);
  assert.doesNotMatch(JSON.stringify(nazorg), /privé|geheim|user-11/);
  assert.deepEqual(winkel.nazorg('user-99'), []);
  winkel.verwijder('user-10', 'eigen-app');
  assert.equal(winkel.nazorg('user-10')[0].geinstalleerd, false);
  assert.equal(winkel.nazorg('user-10')[0].waarden, 1);
  winkel.wisOpslag('user-10', 'eigen-app');
  assert.deepEqual(winkel.nazorg('user-10'), []);
  assert.equal(k.S().opslag['eigen-app']['user-11'].ander, 'geheim');
});

test('dezelfde ingetrokken bundel kan terug naar de keuring, nooit rechtstreeks live', t => {
  const { k, winkel, inzenden, besluit, keur, publiceer } = omgeving(t);
  const oud = publiceer();
  k.intrekken({ sleutel: 'eigen-app', door: 'Maker', doorOrg: 'O-BOUWER' });
  assert.equal(k.mijnUitgeverij('O-BOUWER').apps[0].vervolg.stand, 'opnieuw-inzenden');
  const nieuw = inzenden();
  assert.equal(nieuw.status, 200, JSON.stringify(nieuw));
  assert.notEqual(nieuw.versie.id, oud.id);
  assert.equal(nieuw.versie.hash, oud.hash);
  assert.equal(nieuw.versie.toegankelijk, null);
  assert.equal(inzenden().status, 409, 'een wachtende herinzending wordt niet verdubbeld');
  assert.equal(besluit(nieuw.versie.id).status, 409, 'de oude keuring geeft geen nieuwe toestemming');
  assert.equal(winkel.magCel('eigen-app', oud.hash), false);
  keur(nieuw.versie.id);
  assert.equal(k.besluit({ versieId: nieuw.versie.id, besluit: 'gepubliceerd', door: 'Maker', doorKey: 'user-1' }).status, 403);
  assert.equal(besluit(nieuw.versie.id).status, 200);
  assert.equal(winkel.magCel('eigen-app', oud.hash), true);
  assert.equal(inzenden().status, 409, 'een live bundel wordt niet verdubbeld');
});

test('afwijzen van een herinzending vernietigt de historische bundel niet', t => {
  const { k, inzenden, besluit, publiceer } = omgeving(t);
  const oud = publiceer();
  k.intrekken({ sleutel: 'eigen-app', door: 'Maker', doorOrg: 'O-BOUWER' });
  const nieuw = inzenden().versie;
  assert.equal(besluit(nieuw.id, 'geweigerd').status, 200);
  assert.ok(k.opslag.lees('eigen-app', oud.hash, 'index.html', false));
  assert.equal(k.versie(oud.id).status, 'ingetrokken');
});

test('schorsing sluit code en maakt tijdlijn plus teruggaverecht zonder geld te verplaatsen', async t => {
  const { k, winkel, db, deps, publiceer, betalingen } = omgeving(t);
  const v = publiceer();
  winkel.installeer('user-10', 'eigen-app', []);
  k.S().aankopen = { 'user-10': { 'eigen-app': { naam: 'Eigen app', brutoCenten: 500,
    codenaam: 'Afgeschermd', zaak: 'ZAAK', at: '2026-12-10', uitgeverCenten: 400, btwCenten: 100 } } };
  const schors = () => k.uitgeverBesluit({ org: 'O-BOUWER', besluit: 'geschorst',
    reden: 'De uitgever is niet bereikbaar.', door: 'RTG', doorKey: 'user-2' });
  assert.equal(schors().appsGevallen, 1);
  assert.equal(schors().appsGevallen, 0);
  assert.equal(k.geld.openRechten().length, 1);
  assert.equal(k.tijdlijn('user-10', 'eigen-app').filter(x => x.soort === 'weggehaald').length, 1);
  assert.equal(winkel.magCel('eigen-app', v.hash), false);
  assert.equal(betalingen(), 0);
  const recht = winkel.nazorg('user-10')[0].teruggaven[0];
  assert.equal(recht.status, 'open');
  assert.equal(recht.centen, 500);
  assert.deepEqual(winkel.nazorg('user-99'), []);
  assert.doesNotMatch(JSON.stringify(recht), /Afgeschermd|user-2|ZAAK|codenaam|doorKey/);
  assert.equal((await k.geld.rechtDoe({ id: recht.id, besluit: 'afgewezen',
    reden: 'De afhandeling is inhoudelijk beoordeeld.', door: 'RTG', doorKey: 'user-2' })).status, 200);
  const herstart = maakAppstore({ ...deps, db: { data: JSON.parse(JSON.stringify(db.data)) } });
  assert.equal(herstart.appstoreWinkel.nazorg('user-10')[0].teruggaven[0].status, 'afgewezen');
  herstart.appstore.uitgeverBesluit({ org: 'O-BOUWER', besluit: 'toegelaten', door: 'RTG', doorKey: 'user-2' });
  assert.equal(herstart.appstoreWinkel.magCel('eigen-app', v.hash), false, 'hernieuwde toelating publiceert niets');
});

test('nazorg lezen verandert geen toestand en geeft geen inhoud of interne identiteit door', t => {
  const { k, winkel, publiceer } = omgeving(t);
  publiceer();
  winkel.installeer('user-10', 'eigen-app', []);
  const voor = JSON.stringify(k.S());
  assert.deepEqual(winkel.nazorg('user-10'), []);
  assert.deepEqual(winkel.nazorg('user-99'), []);
  assert.equal(JSON.stringify(k.S()), voor);
});

test('opnieuw publiceren en intrekken geeft geen tweede terugbetaling voor dezelfde aankoop', async t => {
  const { k, winkel, publiceer, betalingen } = omgeving(t);
  publiceer();
  k.S().aankopen = { 'user-10': { 'eigen-app': { naam: 'Eigen app', brutoCenten: 500,
    codenaam: 'Afgeschermd', zaak: 'ZAAK', at: '2026-12-10', uitgeverCenten: 400, btwCenten: 100 } } };
  k.intrekken({ sleutel: 'eigen-app', door: 'Maker', doorOrg: 'O-BOUWER' });
  const recht = k.geld.openRechten()[0];
  assert.equal((await k.geld.rechtDoe({ id: recht.id, besluit: 'terugbetaald', door: 'RTG', doorKey: 'user-2' })).status, 200);
  publiceer();
  assert.equal(winkel.nazorg('user-10')[0].beschikbaar, true);
  k.intrekken({ sleutel: 'eigen-app', door: 'Maker', doorOrg: 'O-BOUWER' });
  assert.deepEqual(k.geld.openRechten(), []);
  assert.equal(k.geld.mijnRechten('user-10').length, 1);
  assert.equal(betalingen(), 1);
});

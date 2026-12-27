/* De Search-afdeling van het marketingteam (server/kern/marketing/vindbaar.js,
   MARKETING.md par. 3.5). Deze toets houdt vast:
     - de SEO Writer legt alleen een voorstel op de balie, gebouwd uit de eigen
       site, en er verandert niets aan de site tot de manager goedkeurt;
     - de Keyword Finder gebruikt alleen eigen site en dossier, met eerlijke bronvermelding;
     - de Rank Tracker telt, en zegt wat hij niet meet;
     - zonder dossier, zonder site of zonder tekst geen voorstel.
   Draai: node --test test/marketing-vindbaar.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/marketing');
const VB = require('../server/kern/marketing/vindbaar');

const DOSSIER = {
  versie: 0, voice: { aanspreekvorm: 'u', welWoorden: [], nietWoorden: [], voorbeelden: [] },
  regels: [], publiek: 'Gasten die van wild en wijn houden.', uitgangen: ['website']
};

function wereld({ site = true, tekst = 'Wild uit de streek. Wijn uit eigen kelder. Elke avond wild, elke avond rust.' } = {}) {
  const db = { data: { suppliers: [{ code: 'ZAAK' }] } };
  const gezet = [];
  const stand = {
    site: site ? { titel: 'Het Jachthuis', adres: 'het-jachthuis', online: true } : null,
    tekst, vindbaar: null,
    verschenen: [{ dag: '2026-12-19', aantal: 3 }, { dag: '2026-12-20', aantal: 4 }],
    geopend: [{ dag: '2026-12-20', aantal: 2 }]
  };
  const leeg = () => { throw new Error('vrije zoektermen mogen niet worden gelezen'); };
  const website = (code, v) => {
    const d = VB.ontleedVindbaar(v.concept);
    gezet.push(d); stand.vindbaar = d;
    return { ok: true, uitkomst: 'gezet' };
  };
  const m = maak({ db, save: () => {}, uitgangen: { website }, web: { stand: () => stand, leeg } });
  return { m, gezet, stand };
}

test('1. de SEO Writer legt een voorstel uit de eigen site op de balie en zet nog niets', () => {
  const { m, gezet } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const r = m.vindbaar.seoVoorstel('ZAAK', 'mgr');
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.werkwijze, 'opzet');
  assert.equal(r.voorstel.status, 'wacht');
  assert.equal(r.voorstel.soort, 'vindbaar');
  assert.equal(r.voorstel.bron.agent, 'SEO Writer');
  assert.deepEqual(gezet, [], 'voor goedkeuring staat er niets op de site');
  const d = VB.ontleedVindbaar(r.voorstel.concept);
  assert.equal(d.beschrijving, 'Wild uit de streek. Wijn uit eigen kelder. Elke avond wild, elke avond rust.');
  assert.equal(d.trefwoorden[0], 'wild', 'een vaak gebruikt woord uit de eigen inhoud staat vooraan');
  assert.ok(d.trefwoorden.includes('wijn'));
  assert.ok(d.trefwoorden.includes('kelder'));
  assert.ok(r.suggesties.every(s => s.bronnen.length > 0 && !('aantal' in s)), 'bronnen in plaats van verzonnen zoekcijfers');
  assert.ok(!d.trefwoorden.includes('sushi'), 'wat de zaak niet dekt, wordt niet voorgesteld');
  assert.ok(!d.trefwoorden.includes('elke') && !d.trefwoorden.includes('uit'), 'geen stopwoorden');

  const g = m.balie.beslis('ZAAK', { id: r.voorstel.id, actie: 'goedkeuren', gezienConcept: r.voorstel.concept }, 'mgr');
  assert.equal(g.voorstel.uitgevoerd, true);
  assert.equal(gezet.length, 1);
});

test('2. de Keyword Finder noemt eigen bronnen en laat reeds gekozen trefwoorden weg', () => {
  const { m, stand } = wereld();
  m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  const suggesties = m.vindbaar.lees('ZAAK').suggesties;
  assert.deepEqual(suggesties.find(s => s.term === 'wild').bronnen, ['site', 'merkdossier']);
  assert.deepEqual(suggesties.find(s => s.term === 'kelder').bronnen, ['site']);
  assert.ok(suggesties.every(s => !('aantal' in s)));
  stand.vindbaar = { beschrijving: 'x', trefwoorden: ['wild'] };
  const na = m.vindbaar.lees('ZAAK').suggesties.map(s => s.term);
  assert.ok(!na.includes('wild'));
  assert.ok(na.includes('kelder'));
});

test('3. de Rank Tracker telt en zegt wat hij niet meet', () => {
  const { m } = wereld();
  const l = m.vindbaar.lees('ZAAK');
  assert.equal(l.rank.verschenen, 7);
  assert.equal(l.rank.geopend, 2);
  assert.ok(l.nietGemeten.includes('wie er zocht'));
  assert.equal(JSON.stringify(l).includes('codenaam'), false);
});

test('4. zonder dossier, site of tekst geen voorstel, en lezen zonder site zegt waarom', () => {
  const zonderDossier = wereld();
  assert.equal(zonderDossier.m.vindbaar.seoVoorstel('ZAAK', 'mgr').status, 409);
  const zonderSite = wereld({ site: false });
  zonderSite.m.dossier.zet('ZAAK', DOSSIER, 'mgr');
  assert.equal(zonderSite.m.vindbaar.seoVoorstel('ZAAK', 'mgr').status, 409);
  assert.equal(zonderSite.m.vindbaar.lees('ZAAK').site, null);
  assert.match(zonderSite.m.vindbaar.lees('ZAAK').uitleg, /nog geen website/);
  const zonderWebsiteUitgang = wereld();
  zonderWebsiteUitgang.m.dossier.zet('ZAAK', { ...DOSSIER, uitgangen: ['salon'] }, 'mgr');
  assert.equal(zonderWebsiteUitgang.m.vindbaar.seoVoorstel('ZAAK', 'mgr').status, 400);
});

test('5. beschrijving en trefwoorden ontleden, en een lange tekst afbreken op een zin', () => {
  assert.deepEqual(VB.ontleedVindbaar('Beschrijving: Rust.\nTrefwoorden: wild, wijn ,, kelder'),
    { beschrijving: 'Rust.', trefwoorden: ['wild', 'wijn', 'kelder'], anders: [] });
  assert.deepEqual(VB.ontleedVindbaar('Beschrijving: Rust.\nOpen op zondag').anders, ['Open op zondag'], 'wat niet op de site komt, is geteld');
  const lang = 'Eerste zin is kort. ' + 'Tweede zin is heel erg lang en gaat maar door. '.repeat(5);
  assert.equal(VB.beginTekst(lang, 60), 'Eerste zin is kort.');
  assert.deepEqual(VB.vaakste('wild wild wijn de het een kelder kelder kelder', 2), ['kelder', 'wild']);
});

test('6. oude vrije termen en de inhoud van een andere zaak komen niet in eigen suggesties', () => {
  const db = { data: { suppliers: [{ code: 'ZAAK' }, { code: 'ANDER' }] } };
  let saves = 0;
  const sites = {
    ZAAK: { site: { titel: 'Zeilatelier', adres: 'zeilatelier', online: true }, tekst: 'Zeilen repareren aan de haven.', verschenen: [{ dag: '2026-12-19', aantal: 4 }], geopend: [] },
    ANDER: { site: { titel: 'Pottenbakkerij', adres: 'klei', online: true }, tekst: 'Keramiek glazuren in eigen oven.', verschenen: [], geopend: [] }
  };
  const legacy = { 'jan de vries': 99, sertraline: 100, 'dorpsstraat 42': 33 };
  const m = maak({ db, save: () => { saves++; }, web: {
    stand: code => sites[code], leeg: () => { throw new Error(JSON.stringify(legacy)); }
  } });
  m.dossier.zet('ZAAK', { ...DOSSIER, publiek: 'Zeilers met kapotte zeilen.' }, 'mgr');
  m.dossier.zet('ANDER', { ...DOSSIER, publiek: 'Liefhebbers van keramiek.' }, 'mgr');
  const voor = structuredClone(db.data), n = saves;
  const eigen = m.vindbaar.lees('ZAAK'), ander = m.vindbaar.lees('ANDER');
  for (const term of Object.keys(legacy)) assert.equal(JSON.stringify([eigen, ander]).includes(term), false);
  assert.ok(eigen.suggesties.some(s => s.term === 'zeilen'));
  assert.ok(!eigen.suggesties.some(s => s.term === 'keramiek'));
  assert.ok(ander.suggesties.some(s => s.term === 'keramiek'));
  assert.ok(!ander.suggesties.some(s => s.term === 'zeilen'));
  assert.equal(eigen.rank.verschenen, 4, 'echte siteverschijningen blijven behouden');
  assert.ok(eigen.nietGemeten.includes('marktbrede zoekvraag'));
  assert.deepEqual(db.data, voor);
  assert.equal(saves, n, 'leesroutes schrijven niets');
});

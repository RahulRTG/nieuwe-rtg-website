/* De leerlingdeur: geboortedatum -> leeftijdspas -> passende apps, plus een
   Schoolpas uit een echte klasinschrijving. Directe schermen gebruiken exact
   dezelfde serverbeslissing. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startServer, stop } = require('./helper');
const { APPS } = require('../server/kern/rtfbieb');

let srv, base, gezin, kind, tiener, zonder;
const post = async (pad, body, prefix = '/api/foundation') => {
  const r = await fetch(base + prefix + pad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
};
async function profiel(naam, geboortedatum, groep) {
  const p = (await post('/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam, rol: 'kind', geboortedatum, groep })).body.profiel;
  const k = (await post('/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: p.id })).body;
  return { code: gezin.code, token: k.token, id: p.id, profiel: k.profiel };
}
const toegang = (sess, extra) => post('/toegang', Object.assign({ code: sess.code, token: sess.token, scherm: 'campus' }, extra || {}), '/api/rtf');
const leer = (sess, pad, body) => post('/leerling' + pad, Object.assign({ code: sess.code, token: sess.token }, body || {}), '/api/rtf');

test.before(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rtf-leerlingdeur-'));
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: tmp, ANTHROPIC_API_KEY: '' } }); base = srv.base;
  gezin = (await post('/gezin/maak', { gezinsnaam: 'Toegang', naam: 'Beheerder', pin: '1234' })).body;
  kind = await profiel('Mila', '2018-06-01');
  tiener = await profiel('Sam', '2012-06-01');
  zonder = await profiel('Oud profiel', '', 'kind');
});
test.after(() => stop(srv && srv.child));

test('geboortedatum bepaalt de groep en wordt niet op de profielkeuzedeur gelekt', async () => {
  assert.equal(kind.profiel.groep, 'kind');
  assert.equal(kind.profiel.leeftijdBevestigd, true);
  assert.equal(kind.profiel.geboortedatum, null, 'de profielkeuze deelt geen exacte geboortedatum');
  const lijst = await post('/gezin/inloggen', { gezinscode: gezin.gezinscode });
  assert.ok(lijst.body.profielen.every(p => p.geboortedatum == null));
  const kindMij = await fetch(base + '/api/foundation/gezin/' + gezin.code + '/mij', { headers: { Authorization: 'Bearer ' + kind.token } }).then(r => r.json());
  assert.ok(kindMij.profielen.every(p => p.geboortedatum == null), 'een leerling ziet geen exacte geboortedata van het gezin');
  const beheerMij = await fetch(base + '/api/foundation/gezin/' + gezin.code + '/mij', { headers: { Authorization: 'Bearer ' + gezin.token } }).then(r => r.json());
  assert.equal(beheerMij.profielen.find(p => p.id === kind.id).geboortedatum, '2018-06-01', 'alleen de beheerder kan de geboortedatum onderhouden');
});

test('zonder bevestigde leeftijdspas blijft de Campus fail-closed', async () => {
  const r = await toegang(zonder);
  assert.equal(r.status, 403);
  assert.match(r.body.reden, /geboortedatum/i);
  assert.deepEqual(r.body.passen, ['foundation']);
});

test('kind en tiener krijgen automatisch verschillend aanbod', async () => {
  const k = await toegang(kind), t = await toegang(tiener);
  assert.equal(k.status, 200); assert.equal(t.status, 200);
  assert.ok(k.body.passen.includes('leeftijd') && k.body.passen.includes('leerling'));
  assert.ok(k.body.apps.includes('rtf-school'));
  assert.ok(!k.body.apps.includes('rtf-mediawijs'), 'tienertool blijft dicht voor een kind');
  assert.ok(t.body.apps.includes('rtf-mediawijs'), 'tiener krijgt de tienertool automatisch');
  assert.ok(!k.body.apps.includes('rtf-bord'), 'leerling krijgt nooit de begeleiderskant van het bord');
  assert.ok(k.body.apps.includes('rtf-schrift'), 'het leerlingenschrift is wel beschikbaar');
  const directKind = await toegang(kind, { scherm: 'app', appId: 'rtf-mediawijs' });
  const directTiener = await toegang(tiener, { scherm: 'app', appId: 'rtf-mediawijs' });
  assert.equal(directKind.status, 403); assert.equal(directTiener.status, 200);
});

test('de leerpaspoortserver filtert de ladder én directe hogere verzoeken', async () => {
  const k = await leer(kind, '/ladder');
  assert.equal(k.status, 200);
  assert.deepEqual([...new Set(k.body.fasen.map(f => f.trap))], ['po']);
  const t = await leer(tiener, '/ladder');
  assert.deepEqual([...new Set(t.body.fasen.map(f => f.trap))], ['po', 'vo']);
  assert.equal((await leer(kind, '/inschrijf', { fase: 'wo-b' })).status, 403);
  assert.equal((await leer(kind, '/inschrijf', { fase: 'po-g5' })).status, 200);
  assert.equal((await leer(zonder, '/ladder')).status, 403);
});

test('een echte klasinschrijving activeert de Schoolpas automatisch', async () => {
  const sch = (await post('/school/school/maak', { naam: 'De Horizon', plaats: 'Utrecht' })).body;
  const inlog = await post('/office/login', { code: 'RTG-OFFICE' }, '/api');
  await fetch(base + '/api/office/school/decide', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + inlog.body.token }, body: JSON.stringify({ code: sch.schoolCode, action: 'goedkeuren' }) });
  const p = (await post('/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Noor', rol: 'leraar' })).body;
  await post('/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken, personeelId: p.personeelId, akkoord: true });
  const klas = (await post('/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: p.personeelToken, naam: 'Groep 5' })).body;
  assert.equal((await post('/school/koppel', { code: kind.code, token: kind.token, klasCode: klas.code })).status, 200);
  const r = await toegang(kind);
  assert.ok(r.body.passen.includes('school'));
  assert.equal(r.body.school.actief, true);
  assert.equal(r.body.school.aantalKlassen, 1);
});

/* DRIE SCHERMEN DRAGEN DE DEUR MET OPZET NIET, en dat is per stuk een besluit.

   `privacy` stond hier al: inzage, export en verwijdering zijn WETTELIJKE
   RECHTEN, en een deur waarmee RTG die kan sluiten hoort niet te bestaan.

   `onveilig` en `wegwijzer` zijn er sinds 2 september 2026 bij, om een reden van
   dezelfde soort: dit zijn de twee schermen voor iemand die in gevaar is. Wie
   daar aanklopt heeft heel vaak geen account, en sessie.js toont zonder toegang
   "Deze ruimte blijft nog dicht" -- precies de zin die deze twee schermen
   onbruikbaar zou maken voor de mens voor wie ze bestaan. Een deur die eerst een
   account vraagt, is voor hem geen deur (HDI.md par. 7.3).

   DE UITZONDERING BEWIJST ZICHZELF, en dat is de helft die telt: hieronder wordt
   niet alleen overgeslagen maar ook VASTGELEGD dat deze drie de deur echt niet
   dragen. Zonder die tegencontrole is een uitzonderingenlijst een plek waar een
   scherm stil in verdwijnt zodra iemand hem eraan toevoegt. */
const ZONDER_DEUR = new Map([
  ['privacy', 'inzage, export en verwijdering zijn wettelijke rechten; een knop waarmee RTG die kan sluiten hoort niet te bestaan'],
  ['onveilig', 'de hulpwijzer bij geweld en uitbuiting: wie hier aanklopt heeft vaak geen account, en een dichte deur is hier het gevaar zelf'],
  ['wegwijzer', 'zelf een hulpvraag achterlaten zonder account, zonder naam en zonder adres; een sessiedeur zou de voordeur sluiten']
]);

test('elk niet-openbaar catalogusscherm draagt de centrale sessiedeur', () => {
  const pub = path.join(__dirname, '..', 'public');
  for (const app of APPS) {
    const url = new URL(app.url, 'https://rtg.test');
    if (!url.pathname.startsWith('/apps/foundation/')) continue;
    const bron = fs.readFileSync(path.join(pub, url.pathname.slice(1)), 'utf8');
    if (ZONDER_DEUR.has(app.sleutel)) {
      /* De tegencontrole: zo'n scherm hoort de deur ECHT niet te dragen. Draagt
         hij hem alsnog, dan klopt de uitzondering niet meer en hoort iemand daar
         opnieuw naar te kijken -- in beide richtingen. */
      assert.ok(!/sessie\.js/.test(bron),
        app.naam + ' staat als uitzondering (' + ZONDER_DEUR.get(app.sleutel) + ') maar draagt de deur ' +
        'wel; haal hem uit de lijst of uit het scherm');
      continue;
    }
    assert.match(bron, /sessie\.js/, app.naam + ' mist de centrale leerlingdeur');
  }
  /* En de lijst mag niet stil groeien: elke uitzondering hoort ook echt in de
     catalogus te staan. Een sleutel die nergens meer bestaat, is een vergeten
     regel die de volgende uitzondering dekt. */
  for (const sleutel of ZONDER_DEUR.keys()) {
    assert.ok(APPS.some(a => a.sleutel === sleutel),
      'de uitzondering "' + sleutel + '" hoort bij geen enkel scherm meer; haal hem weg');
  }
  const sessie = fs.readFileSync(path.join(pub, 'apps', 'foundation', 'sessie.js'), 'utf8');
  assert.match(sessie, /\/api\/rtf\/toegang/);
  assert.match(sessie, /Deze ruimte blijft nog dicht/);
});

test('live lessen lekken geen sleutels en klaswerk gebruikt geen ranglijst', () => {
  const pub = path.join(__dirname, '..', 'public');
  const leren = fs.readFileSync(path.join(pub, 'apps', 'foundation', 'leren.html'), 'utf8');
  const bord = fs.readFileSync(path.join(pub, 'apps', 'foundation', 'bord.html'), 'utf8');
  const schrift = fs.readFileSync(path.join(pub, 'apps', 'foundation', 'schrift.html'), 'utf8');
  const klas = fs.readFileSync(path.join(pub, 'apps', 'foundation', 'klas.html'), 'utf8');
  const tijdelijkeSessies = fs.readFileSync(path.join(pub, 'shared', 'rtg-school-session.js'), 'utf8');
  const lesmaker = fs.readFileSync(path.join(__dirname, '..', 'server', 'kern', 'lesmaker.js'), 'utf8');
  assert.match(leren, /RTGSchoolSession/);
  for (const bron of [bord, schrift]) {
    assert.match(bron, /rtg-school-session\.js/);
    assert.match(bron, /history\.replaceState/);
    assert.doesNotMatch(bron, /localStorage\.setItem\(['"]rtf_(?:docent|leerling)/);
  }
  assert.match(tijdelijkeSessies, /sessionStorage\.setItem/);
  assert.doesNotMatch(klas, /LES\.stand/);
  assert.match(klas, /geen podium/i);
  assert.match(klas, /geen wedstrijd/i);
  assert.doesNotMatch(lesmaker, /stand:\s*publiekeStand/);
});

/* De vier leerlingdeuren die geen toets aanriep: /api/rtf/leerling/les,
   /api/rtf/leerling/jaar-over, /api/rtf/leerling/examen-antwoord en
   /api/rtf/leerling/bijles/vraag. Ook hier beslist de leeftijdspas: een kind
   leest geen hbo-les, en zonder bevestigde leeftijd blijft alles dicht.
   MUTATIE GEZIEN ZAKKEN: in server/routes/rtfleerling.js de les-route laten
   antwoorden zonder doelMag()-poort; de toets zakte op "een kind leest geen
   hbo-les". */
test('les, leerjaar, examentraining en bijles over de leerlingdeur', async () => {
  // de vier deuren voluit, zodat ook een tekstzoeker ziet welke route hier wordt aangeroepen
  const deur = (sess, pad, body) => post(pad, Object.assign({ code: sess.code, token: sess.token }, body || {}), '');
  const les = await deur(kind, '/api/rtf/leerling/les', { doel: 'rekenen.g1.tellen-tot-10' });
  assert.equal(les.status, 200, JSON.stringify(les.body).slice(0, 160));
  assert.equal(les.body.doel.id, 'rekenen.g1.tellen-tot-10');
  assert.ok(les.body.doel.naam, 'de les heeft een naam');
  assert.equal((await deur(kind, '/api/rtf/leerling/les', { doel: 'onderzoek.hbo.bronnen' })).status, 403, 'een kind leest geen hbo-les');
  assert.equal((await deur(zonder, '/api/rtf/leerling/les', { doel: 'rekenen.g1.tellen-tot-10' })).status, 403, 'zonder leeftijdspas dicht');

  // leerjaar: alleen binnen een fase met jaren, en nooit voorbij het laatste
  assert.equal((await leer(tiener, '/inschrijf', { fase: 'havo' })).status, 200);
  const over = await deur(tiener, '/api/rtf/leerling/jaar-over', {});
  assert.equal(over.status, 200, JSON.stringify(over.body).slice(0, 160));
  assert.equal(over.body.jaar, 2, 'de tiener gaat naar leerjaar 2');
  for (let j = 3; j <= 5; j++) assert.equal((await deur(tiener, '/api/rtf/leerling/jaar-over', {})).body.jaar, j);
  assert.equal((await deur(tiener, '/api/rtf/leerling/jaar-over', {})).status, 400, 'na het laatste havo-jaar geen jaar meer erbij');

  // examentraining: halverwege geen goed of fout, aan het eind de terugblik
  assert.equal((await deur(tiener, '/api/rtf/leerling/examen-antwoord', { antwoord: '1' })).status, 400, 'eerst een training beginnen');
  const ex = await leer(tiener, '/examen', { fase: 'havo' });
  assert.equal(ex.status, 200, JSON.stringify(ex.body).slice(0, 160));
  let r = ex;
  for (let i = 1; i < ex.body.totaal; i++) {
    r = await deur(tiener, '/api/rtf/leerling/examen-antwoord', { antwoord: '0' });
    assert.equal(r.status, 200);
    assert.equal(r.body.nr, i + 1, 'de volgende vraag');
    assert.equal(r.body.goed, undefined, 'halverwege geen goed of fout');
  }
  const eind = await deur(tiener, '/api/rtf/leerling/examen-antwoord', { antwoord: '0' });
  assert.equal(eind.status, 200, JSON.stringify(eind.body).slice(0, 160));
  assert.equal(eind.body.terugblik.length, ex.body.totaal, 'elke vraag staat in de terugblik');

  // bijles zonder model: een eerlijk demo-antwoord, en een lege vraag is geen vraag
  assert.equal((await deur(tiener, '/api/rtf/leerling/bijles/vraag', { tekst: '' })).status, 400);
  const bij = await deur(tiener, '/api/rtf/leerling/bijles/vraag', { tekst: 'Hoe werkt een breuk?' });
  assert.equal(bij.status, 200, JSON.stringify(bij.body).slice(0, 160));
  assert.ok(String(bij.body.text).length > 0, 'er komt een antwoord');
  assert.match(String(bij.body.niveau), /havo|HAVO/i, 'op het niveau van de leerling');
});

test('de leerlingbijles houdt de actuele profieldeur vast tijdens het modelantwoord', async t => {
  const { inContext } = require('../server/ai-context');
  const { maakBijles } = require('../server/kern/bijles');
  for (const variant of ['geldig', 'ingetrokken', 'rol', 'leeftijd', 'token', 'vervangen', 'storing', 'gedeeld', 'gedeelde-storing', 'gedeelde-kopie', 'eerdere-intrekking', 'eerdere-storing', 'eerdere-vervanging']) {
    await t.test(variant, async () => {
      let sess = { handle: 'rtf:TEST:kind', p: { id: 'kind', rol: 'kind', geboren: '2018-06-01' }, authenticatie: null };
      let storing = false, gedeeld = true, vrij, begonnen;
      const wacht = new Promise(r => { vrij = r; }), start = new Promise(r => { begonnen = r; });
      const winkel = {}; let opgeslagen = 0, prompt;
      const bijles = maakBijles({ winkel: () => winkel, save: () => { opgeslagen++; }, schoon: v => String(v || ''),
        anthropic: { messages: { create: async invoer => { prompt = invoer; begonnen(); await wacht; return { content: [{ text: 'Begin met een halve cirkel.' }] }; } } } });
      const eerder = () => true;
      eerder.ververs = async () => {
        if (!gedeeld && variant === 'eerdere-storing') throw Error('eerdere bron onbereikbaar');
        return gedeeld;
      };
      const routes = new Map(), req = { body: { code: 'TEST', token: 'kind-token', tekst: 'Wat is een breuk?' },
        ...(variant.startsWith('eerdere-') ? { aiAuthority: eerder } : {}) };
      require('../server/routes/rtfleerling')({ app: { post: (pad, ...handlers) => routes.set(pad, handlers) },
        rtf: { verversFoundation: async controle => {
            if (!gedeeld && variant === 'gedeelde-kopie') return controle({ gezinnen: {} });
            if (!gedeeld && variant === 'gedeelde-storing') throw Error('gedeelde bron onbereikbaar');
            return variant.startsWith('eerdere-') || gedeeld;
          }, verifieerProfiel: (_code, _token, foundation) => {
            if (foundation !== undefined && !foundation.gezinnen.TEST) return null;
            if (storing) throw Error('bron onbereikbaar'); return sess; },
          leerlingPassen: s => ({ leerling: s.p.rol === 'kind', leeftijdBevestigd: true, leeftijd: s.p.geboren === '2018-06-01' ? 8 : 9 }) },
        leerLeerling: { onderwijs: { mijn: () => ({ doelen: {} }) }, leerstof: {}, vervolg: {}, bijles } });
      const res = { code: 200, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
      const [auth, handel] = routes.get('/api/rtf/leerling/bijles/vraag');
      const antwoord = inContext({ req }, () => new Promise(resolve => auth(req, res, () => resolve(handel(req, res)))));
      await Promise.race([start, antwoord.then(() => assert.fail('De toegestane leerling bereikt het model niet'))]);
      assert.equal(JSON.stringify(prompt).includes('kind-token'), false);
      if (variant === 'ingetrokken') sess = null;
      if (variant === 'rol') sess.p.rol = 'ouder';
      if (variant === 'leeftijd') sess.p.geboren = '2017-06-01';
      if (variant === 'token') req.body.token = 'ander-token';
      if (variant === 'vervangen') req.aiAuthority = () => true;
      if (variant === 'storing') storing = true;
      if (variant === 'gedeeld' || variant === 'gedeelde-storing' || variant === 'gedeelde-kopie') gedeeld = false;
      if (variant === 'eerdere-intrekking' || variant === 'eerdere-storing') gedeeld = false;
      if (variant === 'eerdere-vervanging') eerder.ververs = async () => true;
      vrij(); await antwoord;
      assert.equal(res.code, variant === 'geldig' ? 200 : 403);
      assert.equal(opgeslagen, variant === 'geldig' ? 1 : 0);
      assert.equal(bijles.gesprek('lid:rtf:TEST:kind').beurten.length, variant === 'geldig' ? 2 : 0);
      if (variant !== 'geldig') assert.equal(JSON.stringify(res.body).includes('halve cirkel'), false);
    });
  }
});

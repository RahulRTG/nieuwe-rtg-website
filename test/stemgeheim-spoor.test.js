/* HET STEMGEHEIM IN DE SPOREN (audit by-pattern-c2): waar het huis zegt dat
   niemand ziet wie wat stemde, of dat een melding anoniem kan, mogen de sporen
   dat niet alsnog vertellen.

   Er draait een echte server en er wordt echt gestemd, geantwoord en gemeld.
   Daarna gaat de server uit en lezen wij wat er op SCHIJF staat: de twee
   ketens die elke schrijfhandeling vastleggen, en het doorgeefjournaal ernaast.
   Wat daar niet in hoort: een sleutel, een tijd die nauwer is dan de dag, een
   verzoek-id, en een afdruk van het lichaam. Een stem heeft drie mogelijke
   inhouden, dus zo'n afdruk is na te rekenen; dat doet deze toets ook, met de
   lichamen die hij zelf verstuurde.

   De laatste toets wist beide sporen helemaal, zet de opslag terug in de vorm van
   voor de reparatie en start opnieuw: wie al stemde of antwoordde, kan het dan
   nog steeds niet twee keer, en de start haalt de mens uit de oude regels.

   Draai los: node --test test/stemgeheim-spoor.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer, stop, stopNet, keurLidGoed, kantoorAlsPersoon, maakBetaaldRtgTestaccount } = require('./helper');
const { PSEUDONIEM, BELOOFD, isBurgerpad } = require('../server/lib/burgerpad');
const keten = require('../server/lib/keten');

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-stemgeheim-'));
const BESTAND = path.join(TMP, 'db.json');
/* json, zodat de toets leest wat er op schijf staat zonder een schema te kennen */
const OMGEVING = { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_STORE: 'json' };

let srv;
const verstuurd = [];   // elk lichaam dat onder een belofte viel: { pad, wie, lijf }
async function api(pad, lijf, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(lijf || {}) });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
async function goed(pad, lijf, token) {
  const r = await api(pad, lijf, token);
  assert.equal(r.status, 200, pad + ': ' + JSON.stringify(r.body).slice(0, 300));
  return r.body;
}
/* Een handeling onder een belofte: versturen en onthouden wie wat stuurde. */
async function beloofd(wie, pad, lijf, token) {
  const uit = await goed(pad, lijf, token);
  verstuurd.push({ pad: pad.replace(/\/$/, ''), wie, lijf });
  return uit;
}

let teller = 0;
async function lid(naam) {
  const u = (Date.now() + (++teller)).toString().slice(-8);
  const r = await goed('/api/auth/register', { name: naam, email: 'stem' + u + '@x.nl', phone: '06' + u,
    password: 'geheim123', geboortedatum: '1988-03-03', geslacht: 'v', tier: 'rtg', pasApp: 'rtg' });
  const me = await goed('/api/auth/me', {}, r.token);
  return { token: r.token, key: 'user-' + me.user.id, codenaam: me.user.codename, mail: 'stem' + u + '@x.nl' };
}

const W = {};           // wat er tijdens de eerste ronde gebeurde
test.before(async () => {
  srv = await startServer({ env: OMGEVING });

  /* Het beraad: twee leden stemmen, een ervan via het adres met een schuine
     streep erachter -- de router brengt dat bij dezelfde handler. */
  const [a, b] = [await lid('Stemmer Een'), await lid('Stemmer Twee')];
  const groep = (await goed('/api/genootschap/richt-op', { naam: 'Stemkring', soort: 'openbaar' }, a.token)).groep.id;
  await goed('/api/genootschap/binnen', { groep }, b.token);
  const beraad = (await goed('/api/beraad/open', { drager: { soort: 'genootschap', id: groep }, vraag: 'Gaan we in mei samen naar Gent?' }, a.token)).beraad.id;
  await goed('/api/beraad/voorstel', { beraad, tekst: 'Op 12 mei, met de trein.' }, a.token);
  await goed('/api/beraad/naar-stemmen', { beraad }, a.token);
  await beloofd(a, '/api/beraad/stem', { beraad, keuze: 'voor' }, a.token);
  await beloofd(b, '/api/beraad/stem/', { beraad, keuze: 'tegen' }, b.token);
  await goed('/api/beraad/lees', { beraad }, b.token);

  /* Het referendum: alleen een betalend lid van wie RTG het bewijs zag. */
  maakBetaaldRtgTestaccount(TMP, a.mail);
  await keurLidGoed(srv.base, a.token, a.codenaam, '1988-03-03');
  await beloofd(a, '/api/overheid/stem', { keuze: 'tegen' }, a.token);

  /* De schoolpeiling: een gezin en een leraar. */
  const F = '/api/foundation/school';
  const sch = await goed(F + '/school/maak', { naam: 'De Stembus', plaats: 'Tilburg' });
  const kantoor = await kantoorAlsPersoon(srv.base, 'RTG-OFFICE');
  await goed('/api/office/school/decide', { code: sch.schoolCode, action: 'goedkeuren' }, kantoor);
  const directie = { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken };
  const leraar = await goed(F + '/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Meester Stem', rol: 'leraar' });
  await goed(F + '/personeel/besluit', { ...directie, personeelId: leraar.personeelId, akkoord: true });
  const klas = await goed(F + '/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken, naam: '1A' });
  const gezin = await goed('/api/foundation/gezin/maak', { gezinsnaam: 'Fam Stem', naam: 'Ouder Stem', pin: '1234' });
  const kind = (await goed('/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam: 'Kind Stem', rol: 'kind', groep: 'kind' })).profiel;
  const kindToken = (await goed('/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: kind.id })).token;
  await goed(F + '/koppel', { code: gezin.code, token: gezin.token, klasCode: klas.code, profielId: kind.id });
  await goed(F + '/uitnodiging/antwoord', { code: gezin.code, token: kindToken, klasCode: klas.code, akkoord: true });
  const peiling = async (doelgroep) => (await goed(F + '/peiling/maak', { ...directie, titel: 'Hoe gaat het, ' + doelgroep + '?',
    stellingen: ['Ik weet waar ik terechtkan'], doelgroep })).peiling.id;
  const ouders = { code: gezin.code, token: gezin.token, peilingId: await peiling('ouders'), scores: [2] };
  const team = { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken, peilingId: await peiling('personeel'), scores: [1] };
  await beloofd({ key: gezin.code }, F + '/peiling/antwoord', ouders);
  await beloofd({ key: leraar.personeelId }, F + '/peiling/antwoord-personeel', team);

  /* Een anonieme melding, door de mens die op naam in het kantoor zit. */
  await beloofd({ key: 'kantoor' }, '/api/rtfos/melding/maak', { soort: 'klokkenluider', zwaarte: 'hoog', anoniem: true,
    tekst: 'Het stadsbestuur gunt opdrachten aan een eigen bedrijf.' }, kantoor);

  /* De vertrouwenspersoon, buiten de werkgever om. */
  const rol = (await goed('/api/supplier/roster', { code: 'RIJK' })).staff.find(m => m.role === 'manager');
  const dienst = (await goed('/api/supplier/login', { code: 'RIJK', staffId: rol.id, pin: '1234' })).token;
  await beloofd({ key: 'RIJK' }, '/api/staff/trust/send', { text: 'Ik voel me niet veilig op de avonddienst.', anon: true }, dienst);
  await beloofd({ key: 'RIJK' }, '/api/staff/trust/thread', {}, dienst);

  Object.assign(W, { a, b, beraad, ouders, team, F });
  await stopNet(srv.child);
  W.data = JSON.parse(fs.readFileSync(BESTAND, 'utf8'));
});
test.after(() => {
  stop(srv && srv.child);
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

const DAG = /^\d{4}-\d{2}-\d{2}T00:00:00\.000Z$/;
const padVan = (r) => String(r.pad || String(r.actie || '').replace(/^\S+ /, '')).replace(/\/$/, '');
function sporen(data) {
  const api = Object.values(data.apiSpoor).find(Array.isArray);
  assert.ok(Array.isArray(data.handelingLog) && data.handelingLog.length > 20, 'het handelingsspoor staat op schijf');
  assert.ok(Array.isArray(api) && api.length > 20, 'het API-spoor staat op schijf');
  return { handelingLog: data.handelingLog, apiSpoor: api };
}

test('een stem, een antwoord en een melding staan in de sporen zonder wie, zonder uur en zonder afdruk', () => {
  for (const [naam, regels] of Object.entries(sporen(W.data))) {
    const onder = regels.filter(r => BELOOFD.has(padVan(r)));
    for (const pad of BELOOFD.keys()) {
      const verwacht = verstuurd.filter(v => v.pad === pad).length;
      assert.ok(verwacht, pad + ' is in deze toets niet geraakt');
      assert.equal(onder.filter(r => padVan(r) === pad).length, verwacht,
        naam + ': de handeling op ' + pad + ' staat er WEL in (geen spoor is niet de afspraak)');
    }
    for (const r of onder) {
      assert.equal(naam === 'apiSpoor' ? r.actor : r.wie, PSEUDONIEM, naam + ' draagt een sleutel: ' + JSON.stringify(r));
      assert.match(r.at, DAG, naam + ' draagt meer dan de dag: ' + r.at);
      assert.ok(!r.afdruk, naam + ' draagt een afdruk van het lichaam: ' + r.afdruk);
      assert.equal(r.verzoek, undefined, naam + ' draagt een verzoek-id, en dat wijst terug naar andere regels');
    }
    /* Wat er verder nog in een regel zou kunnen glippen: niets van de mens en
       niets van wat hij stuurde. De schakels van de keten zelf tellen niet mee:
       in een hash staat elk kort getal wel ergens. */
    const plat = JSON.stringify(onder.map(({ hash, vorige, zegel, vorig, ...rest }) => rest));
    for (const v of verstuurd) assert.ok(!plat.includes(v.wie.key), naam + ' noemt ' + v.wie.key);
    for (const iets of [W.a.codenaam, W.b.codenaam, String(W.beraad), W.ouders.peilingId, W.team.personeelToken])
      assert.ok(!plat.includes(iets), naam + ' noemt ' + iets);
  }
});

test('wie het spoor heeft, rekent geen enkele stem na', () => {
  /* De aanval uit de audit: elk mogelijk lichaam langs dezelfde bewerking halen
     als de afdruk (sleutels op volgorde, SHA-256, zestien tekens) en zoeken. */
  const afdruk = (lijf) => {
    const uit = {};
    for (const k of Object.keys(lijf).sort()) uit[k] = lijf[k];
    return crypto.createHash('sha256').update(JSON.stringify(uit)).digest('hex').slice(0, 16);
  };
  const bekend = new Set(W.data.handelingLog.map(r => r.afdruk).filter(Boolean));
  const geraden = [];
  for (const keuze of ['voor', 'tegen', 'onthouding']) {
    if (bekend.has(afdruk({ beraad: W.beraad, keuze }))) geraden.push('beraad: ' + keuze);
    if (bekend.has(afdruk({ keuze }))) geraden.push('referendum: ' + keuze);
  }
  for (const lijf of [W.ouders, W.team]) for (let s = 1; s <= 5; s++)
    if (bekend.has(afdruk({ ...lijf, scores: [s] }))) geraden.push('peiling: ' + s);
  assert.deepEqual(geraden, [], 'na te rekenen uit het spoor');
});

test('wat geen belofte draagt, blijft herleidbaar, en beide ketens kloppen', () => {
  const s = sporen(W.data);
  for (const [naam, regels] of Object.entries(s)) {
    const lees = regels.filter(r => padVan(r) === '/api/beraad/lees');
    assert.equal(lees.length, 1);
    assert.equal(lees[0].wie || lees[0].actor, W.b.key, naam + ': lezen is geen stemmen en staat gewoon op sleutel');
    assert.doesNotMatch(lees[0].at, DAG);
    assert.equal(keten.verifieer(regels).ok, true, naam + ': de keten klopt');
  }
  for (const pad of ['/api/beraad/lees', '/api/beraad/stemmen', '/api/beraad/stem//', '/api/beraad/stem/x', '/api/overheid/verkiezing', '/api/office/democratie/meter', '', null])
    assert.equal(isBurgerpad(pad), false, String(pad));
  for (const pad of BELOOFD.keys()) for (const vorm of [pad, pad + '/', pad + '?x=1'])
    assert.equal(isBurgerpad(vorm), true, vorm);
});

test('het doorgeefjournaal op schijf kent van een beloofd pad ook alleen de dag', () => {
  /* Er staat geen mens in, maar wel een regel per verzoek. Met de milliseconde
     erbij hoeft een lezer alleen te zoeken wie er op dat moment nog meer deed. */
  const regels = fs.readFileSync(path.join(TMP, 'journaal', 'huidig.log'), 'utf8').trim().split('\n').map(r => JSON.parse(r));
  const onder = regels.filter(r => isBurgerpad(r.wat));
  assert.equal(onder.filter(r => r.status === 200).length, verstuurd.length, 'elke handeling onder een belofte staat er wel in');
  for (const r of onder) { assert.match(r.t, DAG, 'meer dan de dag: ' + JSON.stringify(r)); assert.equal(r.wie, null); }
  assert.ok(regels.some(r => r.wat === '/api/beraad/lees' && !DAG.test(r.t)), 'de rest houdt zijn tijd');
});

test('het spoor van tevoren (opzet/kritiekspoor.js) kent geen van deze paden', () => {
  /* Die poort schrijft een regel met de sleutel VOOR de handeling. Komt er een
     beloofd pad op zijn lijst, dan hoort hij eerst burgerpad te vragen. */
  const { KRITIEK } = require('../server/opzet/kritiekspoor');
  for (const pad of BELOOFD.keys())
    assert.ok(!KRITIEK.some(k => pad.startsWith(k.pad)), pad + ' staat op de lijst van het kritieke spoor');
});

test('zonder een enkele spoorregel stemt en antwoordt nog steeds niemand twee keer', async () => {
  const data = JSON.parse(fs.readFileSync(BESTAND, 'utf8'));
  delete data.handelingLog;
  delete data.apiSpoor;
  /* De oude vorm: een stem op de milliseconde, en een keuze per ledensleutel. */
  for (const s of data.rijkStemmen) s.at = '2026-10-03T09:12:44.137Z';
  const oud = data.beraad.lijst.find(x => x.id === W.beraad).rondes[0];
  assert.ok(!JSON.stringify(oud.stemmen).includes('user-'), 'ook een echte server bewaart de stem zonder ledensleutel');
  oud.stemmen = { [W.a.key]: 'voor', [W.b.key]: 'tegen' };
  delete oud.stemmers;
  fs.writeFileSync(BESTAND, JSON.stringify(data));
  srv = await startServer({ env: OMGEVING });
  assert.equal((await api('/api/overheid/stem', { keuze: 'voor' }, W.a.token)).status, 409, 'het referendum');
  assert.equal((await api(W.F + '/peiling/antwoord', W.ouders)).status, 409, 'de ouderpeiling');
  assert.equal((await api(W.F + '/peiling/antwoord-personeel', W.team)).status, 409, 'de personeelspeiling');
  /* In een beraad mag een lid zijn stem wijzigen; het blijft er dan een. */
  assert.equal((await goed('/api/beraad/stem', { beraad: W.beraad, keuze: 'tegen' }, W.b.token)).herhaling, true);
  await goed('/api/beraad/stem', { beraad: W.beraad, keuze: 'voor' }, W.b.token);
  await goed('/api/beraad/sluit', { beraad: W.beraad }, W.a.token);
  await stopNet(srv.child);
  const na = JSON.parse(fs.readFileSync(BESTAND, 'utf8'));
  assert.deepEqual(na.rijkStemmen.map(s => [s.key, s.at]), [[W.a.key, '2026-10-03T00:00:00.000Z']], 'de start zette de oude stem op de dag');
  const b = na.beraad.lijst.find(x => x.id === W.beraad);
  assert.deepEqual([b.rondes[0].uitslag.voor, b.rondes[0].uitslag.tegen, b.rondes[0].uitslag.uitgebracht], [2, 0, 2]);
  assert.ok(!Object.keys(b.rondes[0].stemmen).some(k => k.startsWith('user-')), 'de start haalde de ledensleutel van de oude stemmen');
});

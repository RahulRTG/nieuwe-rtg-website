/* RTG_SECRET_KEY VERVANGEN: WAT ER DAARNA DICHT MOET, OPEN MOET, EN WAT HET MOET ZEGGEN.

   Een echte server krijgt een andere sleutel op dezelfde datamap, en scripts/sessiesleutel.js
   en scripts/bearercode-herseal.js draaien als los proces zoals een beheerder ze draait.

   Wat hier niet mag sneuvelen:
   1. het stille codewoord zegt dat het niet meer werkt. De afdruk hangt aan de sleutel,
      dus na de wissel slaat de zin geen alarm; het scherm bleef "ingesteld" zeggen en
      een lid merkt dat pas op het moment dat het erop aankomt;
   2. zonder afronden staan nieuwe aanvragen en het wissen van een account dicht, en loopt
      een kantoorsessie door. Tellen verandert niets en geeft uitgang 1. Na --afronden is
      alles andersom, en zijn de aanvragen er nog. Een tweede ronde laat het boek staan.
      Oude interne post is na de wissel geblokkeerd. Met de oude sleutel erbij gaat ze weer
      open, zonder die sleutel niet, en een bericht dat zelf veranderd is blijft dicht.
      De sleutelwoorden en schoolpeilingen die vervallen staan met een aantal in de uitvoer;
   3. codes overleven de wissel als ze eerst een eigen zegelsleutel krijgen, met precies de
      stappen uit DATALEK.md. Zonder die stappen gaat zo'n code niet meer open;
   4. zonder de sleutel van de app, op een verkeerde datamap, als een andere gebruiker en
      met een onbekende optie gebeurt er niets, en er ontstaat ook niets;
   5. in de opslag die uitgesteld schrijft staat elke stap op schijf voor het proces stopt.

   MUTATIES die zijn gedraaid en welke toets erop zakte (LAT.md regel 2):
   - in codewoord.js `vervallen` altijd false -> toets 1
   - in sessiesleutel.js: het boek niet vervangen, de sessies niet sluiten, een zin zonder
     merk overslaan, bij een passend boek toch alles vervallen verklaren, tellen met de
     schrijfstand aan, post zegelen zonder het oude zegel te controleren, de vervallen
     sleutelwoorden niet tellen -> toets 2
   - in peiling-telling.js elke open peiling als gestopt tellen -> toets 5
   - zonder sleutel doorgaan, een lege plek niet weigeren, het geheimenbestand van de
     container niet lezen -> toets 4
   - niet wachten op de uitgestelde schrijfactie, ook in bearercode-herseal.js -> toets 5

   Draai: node --test test/sessiesleutel.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { startServer, stopNet, maakBetaaldRtgTestaccount, verwachtServerfout } = require('./helper');

const WORTEL = path.join(__dirname, '..');
const sleutel = () => crypto.randomBytes(32).toString('hex');
const [S1, S2, KLUIS, OPSLAG, ZEGEL] = [sleutel(), sleutel(), sleutel(), sleutel(), sleutel()];
// maakBetaaldRtgTestaccount opent de accounts vanuit dit proces en zou zonder sleutels verse naast de gegevens zetten
Object.assign(process.env, { RTG_SECRET_KEY: S1, RTG_VAULT_KEY: KLUIS });
const verseMap = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-sessiesleutel-'));
let map = verseMap(), srv = null, zegelring = '';
const mappen = [map];
const omgeving = geheim => ({ RTG_DATA_DIR: map, RTG_SECRET_KEY: geheim, RTG_VAULT_KEY: KLUIS, RTG_ENC_KEY: OPSLAG, RTG_ENC_RING: '',
  RTG_BEARER_RING: zegelring, RTG_STORE: 'sqlite', OFFICE_CODE: 'PROEF-KANTOOR', DATABASE_URL: '', PG_URL: '', REDIS_URL: '', SMTP_URL: '', RTG_DEMO: '0', RTG_ENV_FILE: '' });

async function stil() { if (srv) await stopNet(srv.child); srv = null; }
async function start(geheim) { await stil(); srv = await startServer({ env: omgeving(geheim) }); }
async function vraag(pad, lijf, token) {
  const r = await fetch(srv.base + pad, { method: 'POST', signal: AbortSignal.timeout(15000), body: JSON.stringify(lijf || {}),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) } });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
/* Een commando of een stukje werk in dezelfde omgeving als de server, zonder dat er een draait. */
function los(args, env) {
  const r = spawnSync(process.execPath, args, { cwd: WORTEL, encoding: 'utf8', timeout: 90000, env: { ...process.env, ...env } });
  return { code: r.status, uit: r.stdout + r.stderr };
}
const commando = (geheim, ...opties) => los(['scripts/sessiesleutel.js', ...opties], omgeving(geheim));
function rij(key, wijzig) {
  const code = "const {DatabaseSync}=require('node:sqlite'),k=require('./server/kluis');" +
    "const db=new DatabaseSync(process.env.RTG_DATA_DIR+'/store.db'),r=db.prepare('SELECT val FROM kv WHERE key=?').get(" + JSON.stringify(key) + ');' +
    'let v=r&&JSON.parse(k.ontsleutel(r.val));' + (wijzig ? '(' + wijzig + ")(v);db.prepare('UPDATE kv SET val=? WHERE key=?').run(k.versleutel(JSON.stringify(v))," + JSON.stringify(key) + ');' : '') +
    'console.log(JSON.stringify(v??null))';
  const r = los(['-e', code], omgeving(S1));
  assert.equal(r.code, 0, r.uit);
  return JSON.parse(r.uit.trim().split('\n').find(x => /^[{[n]/.test(x)));
}

const WACHTWOORD = 'geheim123';
let teller = 0;
async function lid() {
  const email = 'sleutel' + (teller += 1) + '@voorbeeld.test';
  const r = await vraag('/api/auth/register', { name: 'Sleutel Lid', email, phone: '061234500' + teller,
    password: WACHTWOORD, geboortedatum: '1990-01-01', tier: 'rtg', pasApp: 'rtg' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { email, token: r.body.token };
}
const inloggen = async wie => (await vraag('/api/auth/login', { email: wie.email, password: WACHTWOORD })).body.token;
const aanvraag = naam => vraag('/api/aanmelding/aanvraag', { idem: crypto.randomUUID(), pas: 'rtg', naam, contact: naam.toLowerCase() + '@voorbeeld.test' });
const ZIN = 'staat de blauwe fiets binnen';
async function metCodewoord() {
  const wie = await lid();
  assert.equal((await vraag('/api/veiligheid/kring/mail', { adres: 'zus@voorbeeld.test' }, wie.token)).status, 200);
  assert.equal((await vraag('/api/veiligheid/codewoord/zet', { zin: ZIN }, wie.token)).status, 200);
  return wie;
}

const inbox = async token => (await vraag('/api/member/rtmail/inbox', {}, token)).body;
async function schrijfZelf(token, tekst) {
  const { adres } = await inbox(token);
  const { concept } = (await vraag('/api/member/rtmail/concept/bewaar', { naar: adres, onderwerp: 'Brief', tekst }, token)).body;
  const weg = await vraag('/api/member/rtmail/concept/verstuur', { id: concept.id }, token);
  assert.equal(weg.status, 200, JSON.stringify(weg.body));
}

test.after(async () => {
  await stil();
  for (const m of mappen) try { fs.rmSync(m, { recursive: true, force: true }); } catch (e) { /* opruimen mag de uitslag niet maken */ }
});

test('1. het stille codewoord zegt na een andere sleutel dat het niet meer werkt', async () => {
  await start(S1);
  const ik = await metCodewoord();

  await start(S1);
  const zelfde = (await vraag('/api/veiligheid/codewoord', {}, ik.token)).body.stand;
  assert.equal(zelfde.ingesteld, true, 'een gewone herstart verandert niets');
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: ZIN }, ik.token)).body.raak, true);

  await start(S2);
  assert.equal((await vraag('/api/veiligheid/codewoord', {}, ik.token)).status, 401, 'het oude lid-token is met de sleutel vervallen');
  const token = await inloggen(ik);
  const { stand } = (await vraag('/api/veiligheid/codewoord', {}, token)).body;
  assert.equal(stand.ingesteld, false, 'een zin die niets meer herkent mag niet als ingesteld op het scherm staan');
  assert.equal(stand.vervallen, true);
  assert.equal(stand.aan, false);
  assert.equal((await vraag('/api/veiligheid', {}, token)).body.codewoord.vervallen, true, 'ook het voorblad zegt het');
  assert.equal((await vraag('/api/veiligheid/codewoord/schakel', { aan: true }, token)).status, 404, 'een vervallen zin is niet aan te zetten');
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: ZIN }, token)).status, 404);

  assert.equal((await vraag('/api/veiligheid/codewoord/zet', { zin: ZIN }, token)).status, 200);
  assert.equal((await vraag('/api/veiligheid/codewoord', {}, token)).body.stand.ingesteld, true);
  assert.equal((await vraag('/api/veiligheid/codewoord/proef', { tekst: ZIN }, token)).body.raak, true, 'opnieuw ingesteld werkt hij weer');
});

test('2. --afronden sluit de sessies die doorlopen en opent wat dichtstond', async () => {
  mappen.push(map = verseMap());
  await start(S1);
  const ik = await metCodewoord(), oudste = await metCodewoord();
  assert.equal((await aanvraag('Anna')).status, 200);
  for (const t of ['de sleutel ligt bij de buren', 'om acht uur']) await schrijfZelf(ik.token, t);
  assert.equal((await vraag('/api/sleutelwoorden/zet', { woorden: ['appel', 'boot', 'citroen', 'duin'] }, ik.token)).status, 200);
  const kantoor = (await vraag('/api/office/login', { code: 'PROEF-KANTOOR' })).body.token;
  assert.equal((await vraag('/api/office/state', {}, kantoor)).status, 200);
  await stil();
  // de zin van het tweede lid is van voor het merk
  const handvat = Object.keys(rij('veilig').codewoord)[1];
  rij('veilig', "v=>{delete v.codewoord['" + handvat + "'].merk}");
  // een van de twee brieven is in de opslag zelf veranderd
  rij('rtmail', "r=>{r.berichten.find(m=>m.tekst==='om acht uur').tekst='om negen uur'}");
  assert.match(commando(S1).uit, /hoort bij deze sleutel[\s\S]*2, waarvan 0 vervallen en 1 zonder merk[\s\S]*Leden met sleutelwoorden: 1, waarvan 0 vervallen[\s\S]*Niets staat dicht door een andere sleutel\.\n/);

  // de wissel zonder afronden: dit is waarom het commando er is
  await start(S2);
  assert.equal((await vraag('/api/office/state', {}, kantoor)).status, 200, 'een kantoorsessie loopt onder de nieuwe sleutel gewoon door');
  assert.equal((await aanvraag('Bert')).status, 503);
  verwachtServerfout(/Aanmeldingontvangsten vereisen herstel/, 'het wissen van een account met een boek onder een andere sleutel');
  assert.equal((await vraag('/api/privacy/delete', {}, (await lid()).token)).status, 500);
  await stil();

  const post = async token => (await inbox(token)).berichten.filter(m => m.van === m.naar).map(m => m.tekst.split('.')[0]).sort();
  const DICHT = 'De opgeslagen inhoud wijkt af van het cryptografische RTG-zegel';
  await start(S2);
  assert.deepEqual(await post(await inloggen(ik)), [DICHT, DICHT], 'de wissel blokkeert alle oude post');
  await stil();

  const kast = () => ['sessions', 'veilig', 'aanmeldingOntvangsten', 'aanmeldingen'].map(k => rij(k)), voor = kast();
  const tel = commando(S2);
  assert.equal(tel.code, 1, tel.uit);
  assert.match(tel.uit, /HOORT BIJ EEN ANDERE SLEUTEL/);
  assert.match(tel.uit, /STAAT NU DICHT:\n {2}- Nieuwe aanvragen en het wissen van een account/);
  assert.deepEqual(kast(), voor, 'tellen heeft iets veranderd');

  const rond = commando(S2, '--afronden');
  assert.equal(rond.code, 0, rond.uit);
  assert.match(rond.uit, /1 codewoord\(en\) zonder merk vervallen verklaard/);
  assert.match(rond.uit, /Leden met sleutelwoorden: 1, waarvan 1 vervallen door een andere sleutel\. Zij loggen in met hun wachtwoord/);
  assert.match(rond.uit, /Niets staat dicht door een andere sleutel\. Wat hierboven vervallen is of gestopt, stelt het lid of de school zelf opnieuw in/);
  assert.match(rond.uit, /LET OP: is RTG_SECRET_KEY net vervangen, zet dan de oude in RTG_SECRET_KEY_OUD/);
  const metOud = los(['scripts/sessiesleutel.js', '--afronden'], { ...omgeving(S2), RTG_SECRET_KEY_OUD: S1 });
  assert.match(metOud.uit, /klopten onder de oude sleutel/);
  assert.match(metOud.uit, /Interne berichten: \d+, waarvan 1 geblokkeerd/);
  assert.ok(![S1, S2, OPSLAG, KLUIS].some(s => rond.uit.includes(s)), 'er staat een sleutel in de uitvoer');
  assert.deepEqual(rij('aanmeldingen'), voor[3], 'de aanvragen zelf zijn niet aangeraakt');

  await start(S2);
  assert.equal((await vraag('/api/office/state', {}, kantoor)).status, 401, 'de oude kantoorsessie leeft nog');
  const mijn = await inloggen(ik);
  assert.deepEqual(await post(mijn), [DICHT, 'de sleutel ligt bij de buren'], 'alleen de veranderde brief blijft dicht');
  assert.equal((await vraag('/api/mijn/sessies', {}, mijn)).body.sessies.length, 1, 'het scherm met sessies noemt er nog die niet meer bestaan');
  const nieuw = (await vraag('/api/office/login', { code: 'PROEF-KANTOOR' })).body.token;
  assert.equal((await vraag('/api/office/state', {}, nieuw)).status, 200, 'opnieuw inloggen werkt');
  assert.equal((await aanvraag('Cor')).status, 200, 'een nieuwe aanvraag komt weer binnen');
  assert.equal((await vraag('/api/privacy/delete', {}, (await lid()).token)).status, 200, 'een account is weer te wissen');
  for (const wie of [ik, oudste])
    assert.equal((await vraag('/api/veiligheid/codewoord', {}, await inloggen(wie))).body.stand.vervallen, true, 'ook de zin zonder merk vraagt om een nieuwe');
  await stil();

  /* Nog eens: het boek met de aanvraag van daarnet blijft, en een zin zonder merk ook. Uit de
     lijst met sessies van een lid gaat alleen de werksessie, want lid-tokens gelden nu nog. */
  rij('veilig', "v=>{delete v.codewoord['" + handvat + "'].merk}");
  rij('sessions', "s=>{Object.values(s)[0].sid='werksessie01'}");
  const vanLeden = rij('sessiecontext');
  assert.ok(Object.keys(vanLeden).length > 0);
  rij('sessiecontext', "c=>{c.werksessie01={lidKey:'user-1',gezienOp:new Date().toISOString(),context:{}}}");
  const boek = rij('aanmeldingOntvangsten');
  const weer = commando(S2, '--afronden');
  assert.equal(weer.code, 0, weer.uit);
  assert.match(weer.uit, /past al bij deze sleutel/);
  assert.deepEqual(rij('aanmeldingOntvangsten'), boek);
  assert.equal(rij('veilig').codewoord[handvat].merk, undefined, 'bij een passend boek is er geen reden om een zin vervallen te verklaren');
  assert.deepEqual(rij('sessiecontext'), vanLeden);
});

test('3. codes met een eigen zegelsleutel overleven de wissel, met de stappen uit DATALEK.md', async () => {
  mappen.push(map = verseMap());
  await start(S1);
  const gastheer = await lid(), vriend = await lid();
  for (const wie of [gastheer, vriend]) maakBetaaldRtgTestaccount(map, wie.email); // een samen-kamer is voor betalende leden
  const maak = await vraag('/api/samen/maak', { idem: crypto.randomUUID() }, gastheer.token), code = maak.body.code;
  assert.match(String(code), /^SAMEN\./, JSON.stringify(maak));
  await stil();
  assert.match(commando(S1).uit, /Uitgegeven codes die nog gelden: 1, waarvan 1 met een zegel uit deze sleutel/);

  const zonder = verseMap(); mappen.push(zonder);
  fs.cpSync(map, zonder, { recursive: true });

  zegelring = 'proef1:' + ZEGEL + ',geheim';
  const her = los(['scripts/bearercode-herseal.js', '--uitvoeren', '--roteer', '--bevestig=HERZEGEL-BEARERCODE-V2'], omgeving(S1));
  assert.equal(her.code, 0, her.uit);
  assert.match(commando(S1).uit, /die nog gelden: 1, waarvan 0 met een zegel uit deze sleutel/);
  await start(S2);
  const mee = await vraag('/api/samen/mee', { code }, await inloggen(vriend));
  assert.equal(mee.status, 200, 'de code ging na de wissel niet meer open: ' + JSON.stringify(mee.body));

  // dezelfde code zonder die stappen
  await stil();
  zegelring = ''; map = zonder;
  assert.match(commando(S2).uit, /LET OP: 1 code\(s\) gaan nu niet open/);
  await start(S2);
  assert.notEqual((await vraag('/api/samen/mee', { code }, await inloggen(vriend))).status, 200);
  await stil();
});

test('4. geweigerd zonder de sleutel van de app, op een verkeerde plek en met een onbekende optie', () => {
  const vol = map, inhoud = m => fs.readdirSync(m).sort();
  const voor = inhoud(vol);
  const zonder = commando('', '--afronden');
  assert.equal(zonder.code, 64, zonder.uit);
  assert.match(zonder.uit, /RTG_SECRET_KEY staat niet in deze omgeving/);
  assert.deepEqual(inhoud(vol), voor, 'er is een verse sleutel naast de gegevens gezet');
  assert.equal(commando(S2, '--herstel').code, 64);

  // als root over de datamap van de app kan zij haar eigen bestanden daarna niet meer lezen
  const root = process.getuid() === 0;
  if (root) fs.chownSync(vol, 1000, 1000);
  const ander = los(['scripts/sessiesleutel.js', '--afronden'], { ...omgeving(S2), RTG_DATA_DIR: root ? vol : '/usr' });
  if (root) fs.chownSync(vol, 0, 0);
  assert.equal(ander.code, 64, ander.uit);
  assert.match(ander.uit, /is van gebruiker \d+ en dit draait als \d+/);

  // in de container staat de sleutel in een gemount bestand
  const geheimen = path.join(vol, 'geheimen.env');
  fs.writeFileSync(geheimen, 'RTG_SECRET_KEY=' + S2 + '\n');
  const container = los(['scripts/sessiesleutel.js'], { ...omgeving(''), RTG_ENV_FILE: geheimen });
  assert.match(container.uit, /Boek met aanvraagontvangsten/, container.uit);

  mappen.push(map = verseMap());
  const leeg = commando(S2, '--afronden');
  assert.equal(leeg.code, 64, leeg.uit);
  assert.match(leeg.uit, /Er staat geen opslag/);
  assert.deepEqual(inhoud(map), [], 'op een lege plek is een installatie ontstaan');
});

test('5. ook in de opslag die uitgesteld schrijft staat elke stap op schijf', () => {
  mappen.push(map = verseMap());
  const bestand = path.join(map, 'db.json'), zin = () => ({ zout: 'z', hash: 'h', aantal: 3, aan: true });
  const env = { ...omgeving(S2), RTG_STORE: 'json', RTG_ENC_KEY: '' };
  fs.writeFileSync(bestand, JSON.stringify({ sessions: { ['a'.repeat(64)]: { role: 'office', at: new Date().toISOString() } },
    veilig: { codewoord: { iemand: zin() } }, aanmeldingOntvangsten: { schema: 1, keyId: 'b'.repeat(64), ontvangsten: { x: 1 } },
    foundation: { scholen: { S: { peilingen: [{ open: true, sleutel: 's-00000000' }, { open: false, sleutel: 's-00000000' }, { open: true }] } } } }));
  const r = los(['scripts/sessiesleutel.js', '--afronden'], env);
  assert.equal(r.code, 0, r.uit);
  assert.match(r.uit, /Schoolpeilingen die door een andere sleutel geen antwoorden meer aannemen: 1\. Vraag de school een nieuwe uit te zetten/);
  const na = JSON.parse(fs.readFileSync(bestand, 'utf8'));
  assert.deepEqual(na.sessions, {});
  assert.equal(na.veilig.codewoord.iemand.merk, 'oud');
  assert.deepEqual(na.aanmeldingOntvangsten.ontvangsten, {});
  assert.notEqual(na.aanmeldingOntvangsten.keyId, 'b'.repeat(64));
  assert.equal(los(['scripts/sessiesleutel.js'], env).code, 0, 'het boek op schijf past niet bij de sleutel');
});

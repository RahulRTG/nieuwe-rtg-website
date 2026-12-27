'use strict';
/* HET AUDITANKER DRAAGT TWEE HANDTEKENINGEN (server/kern/auditboek). Dit deel heeft
   geen PostgreSQL nodig: het gaat over de ankers, de sleutels, de productiekeuring en
   de vraag die live.sh voor een wissel stelt. De aanvallen op de database staan in
   test/auditboek.pg.test.js.

   De ankers komen uit test/fixtures/auditanker.json en zijn met Go getekend. Zo
   bewijst dit op ELKE Node dat het nakijken werkt, ook op een die niet kan tekenen. */
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { controleerLijst, teken, ankerHash, kanAnkeren: probeer, FORMAAT } = require('../server/kern/auditboek/anker');
const { geheugenSink, mapSink } = require('../server/kern/auditboek/ankersink');
const { DOMEIN, laadPubliek, laadSleutels } = require('../server/kern/auditboek/sleutels');
const { boekInstellingen } = require('../server/kern/auditboek');
const { kanoniek } = require('../server/kern/auditboek/regel');
const { keurAuditboek } = require('../server/config/productie-auditboek');
const hybride = require('../server/lib/hybride-handtekening');
const { nieuw, publiekeEnv } = require('./lib/auditanker-sleutels');
const { KAN_TEKENEN, KAN_CONTROLEREN, isRuntimeWeigering, pem } = require('./lib/hybride-sleutels');
const VAST = require('./fixtures/auditanker.json');

const BRON = path.join(__dirname, '..');
const publiek = hybride.sleutelset('ed25519+ml-dsa-87', [VAST.ed25519, VAST.mldsa87]);
const kijkNa = (ankers, boekId = VAST.boekId) => controleerLijst(ankers, { boekId, publiek });
const eerste = wijzig => { const a = structuredClone(VAST.ankers); Object.assign(a[0], wijzig(a[0])); return a; };
const HANDTEKENING = /^anker 1: handtekening klopt niet$/;

test('ankers van een andere uitvoering (Go) kloppen, met precies de afgesproken bytes', () => {
  if (!KAN_CONTROLEREN) return assert.throws(() => kijkNa(VAST.ankers), isRuntimeWeigering);
  assert.deepEqual(kijkNa(VAST.ankers), []);
  assert.deepEqual([FORMAAT, DOMEIN], ['rtg-auditanker-v2', 'RTG:AUDIT-ANKER:v2']);
});

test('EN en niet OF: een halve, verwisselde, ingekorte of klassieke handtekening telt niet', () => {
  if (!KAN_CONTROLEREN) return assert.throws(() => kijkNa(VAST.ankers), isRuntimeWeigering);
  const [versie, ed, ml] = VAST.ankers[0].handtekening.split('.'), tweede = VAST.ankers[1].handtekening.split('.');
  const tik = t => (t[0] === 'A' ? 'B' : 'A') + t.slice(1);
  for (const [naam, handtekening] of Object.entries({
    'ED25519-helft kapot': [versie, tik(ed), ml].join('.'), 'ML-DSA-helft kapot': [versie, ed, tik(ml)].join('.'),
    'ED25519-helft van een ander anker': [versie, tweede[1], ml].join('.'), 'ML-DSA-helft van een ander anker': [versie, ed, tweede[2]].join('.'),
    'alleen Ed25519': ed, 'alleen de eerste helft': [versie, ed].join('.'), 'andere volgorde': [versie, ml, ed].join('.'),
    'ingekort': VAST.ankers[0].handtekening.slice(0, -4), 'verlengd': VAST.ankers[0].handtekening + 'AAAA',
    'als object': { ed, ml }, 'leeg': '', 'weg': undefined
  })) assert.match(kijkNa(eerste(() => ({ handtekening }))).join('; '), HANDTEKENING, naam);
  for (const wijzig of [a => ({ kop: { ...a.kop, nr: 4 } }), a => ({ kop: { ...a.kop, hash: 'f'.repeat(64) } }), () => ({ tijd: '2024-01-01T00:00:00.000Z' })])
    assert.ok(kijkNa(eerste(wijzig)).includes('anker 1: handtekening klopt niet'), String(wijzig));
});

test('een anker van een ander boek, uit een andere volgorde of van het oude formaat telt niet mee', () => {
  if (!KAN_CONTROLEREN) return assert.throws(() => kijkNa(VAST.ankers), isRuntimeWeigering);
  assert.deepEqual(kijkNa(VAST.ankers, 'ander-boek'), ['anker 1 hoort bij een ander boek', 'anker 2 hoort bij een ander boek']);
  assert.match(kijkNa([VAST.ankers[1]]).join('; '), /ankerketen heeft een gat: verwacht 1, gevonden 2; anker 2 wijst niet naar zijn voorganger/);
  // Zoals het er tot en met v1 uitzag: een Ed25519-handtekening van een echte sleutel onder het v1-domein.
  const k = crypto.generateKeyPairSync('ed25519'), { handtekening, ...leeg } = VAST.ankers[0], oud = { ...leeg, formaat: 'rtg-auditanker-v1' };
  oud.handtekening = crypto.sign(null, Buffer.from('RTG:AUDIT-ANKER:v1\0' + kanoniek(oud)), k.privateKey).toString('base64');
  assert.ok(kijkNa([oud]).includes('anker met onbekend formaat'));
  assert.match(kijkNa([{ ...oud, formaat: 'rtg-auditanker-v2' }]).join('; '), HANDTEKENING, 'alleen het etiket veranderen helpt niet');
});

test('tekenen gaat met beide sleutels, onder het eigen domein; een Node die dat niet kan, weigert', () => {
  const sl = nieuw(), { handtekening, ...leeg } = VAST.ankers[0];
  if (!KAN_TEKENEN) return assert.throws(() => teken(leeg, sl), isRuntimeWeigering);
  const kijk = a => controleerLijst([a], { boekId: VAST.boekId, publiek: sl.publiek });
  assert.deepEqual(kijk(teken(leeg, sl)), []);
  assert.match(kijkNa([teken(leeg, sl)]).join('; '), HANDTEKENING, 'getekend door een ander stel');
  const ander = nieuw();
  for (const prive of [[sl.prive[0], ander.prive[1]], [ander.prive[0], sl.prive[1]], [sl.prive[1], sl.prive[0]]])
    assert.throws(() => teken(leeg, { publiek: sl.publiek, prive }), /horen niet bij de vaste publieke sleutels/);
  assert.throws(() => teken(leeg, { publiek: sl.publiek, prive: [sl.prive[0]] }), /tekent met 2 private sleutels/);
  // Dezelfde sleutels onder het domein van een releaserol of het oude domein: een andere verklaring.
  for (const domein of ['RTG:PROMOTION:v2', 'RTG:AUDIT-ANKER:v1'])
    assert.match(kijk({ ...leeg, handtekening: hybride.teken({ domein, set: sl.publiek, prive: sl.prive }, kanoniek(leeg)) }).join('; '), HANDTEKENING, domein);
});

function map(t) {
  const m = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-auditanker-'));
  t.after(() => fs.rmSync(m, { recursive: true, force: true }));
  return m;
}

test('zonder beide publieke sleutels is er geen sleutel, en staat er welk bestand het is', t => {
  const m = map(t), sl = nieuw(), env = publiekeEnv(m, sl), [ed, ml] = [env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE, env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ];
  assert.equal(laadPubliek(env).publiek.sha256, sl.publiek.sha256);
  const zonder = (bestand, inhoud, tekst) => {
    const oud = fs.readFileSync(bestand);
    if (inhoud === null) fs.rmSync(bestand); else fs.writeFileSync(bestand, inhoud);
    const { publiek: p, reden } = laadPubliek(env);
    assert.equal(p, null); assert.match(reden, tekst);
    fs.writeFileSync(bestand, oud);
  };
  zonder(ed, null, /Ed25519-vertrouwensanker ontbreekt of is ongeldig: audit-anker\.pub/);
  zonder(ml, null, /ML-DSA-87-vertrouwensanker ontbreekt: audit-anker\.mldsa87\.pub/);
  zonder(ed, '-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEA\n-----END PUBLIC KEY-----\n', /audit-anker\.pub/);
  zonder(ml, sl.pems.ed, /ML-DSA-87-vertrouwensanker is ongeldig/);
  zonder(ed, sl.pems.ml, /audit-anker\.pub/);
  zonder(ed, sl.geheimen.RTG_AUDIT_ANKER_SIGN_KEY, /audit-anker\.pub/);
  assert.ok(laadPubliek(env).publiek, 'daarna staat alles weer goed');
  // Zonder eigen pad: de twee vaste bestanden in deploy/.
  assert.match(laadPubliek({}, m).reden, /audit-anker\.pub/);
  fs.mkdirSync(path.join(m, 'deploy')); publiekeEnv(path.join(m, 'deploy'), sl);
  assert.equal(laadPubliek({}, m).publiek.sha256, sl.publiek.sha256);
});

test('een ontbrekend, vreemd of verwisseld geheim is een fout en nooit "dan maar met een"', t => {
  const sl = nieuw(), env = publiekeEnv(map(t), sl), g = sl.geheimen, ED = 'RTG_AUDIT_ANKER_SIGN_KEY', ML = ED + '_PQ';
  assert.equal(laadSleutels(env).prive, null, 'een verifieerder heeft er geen');
  assert.throws(() => laadSleutels({ ...env, [ED]: g[ED] }), /RTG_AUDIT_ANKER_SIGN_KEY_PQ ontbreekt/);
  assert.throws(() => laadSleutels({ ...env, [ML]: g[ML] }), /RTG_AUDIT_ANKER_SIGN_KEY ontbreekt/);
  const anders = KAN_TEKENEN ? null : isRuntimeWeigering;
  assert.throws(() => laadSleutels({ ...env, ...g, [ML]: nieuw().geheimen[ML] }), anders || /RTG_AUDIT_ANKER_SIGN_KEY_PQ hoort niet bij/);
  assert.throws(() => laadSleutels({ ...env, [ED]: g[ML], [ML]: g[ED] }), /RTG_AUDIT_ANKER_SIGN_KEY is geen geldige private Ed25519-sleutel/);
  if (!KAN_TEKENEN) return assert.throws(() => laadSleutels({ ...env, ...g }), isRuntimeWeigering);
  const kaal = Object.fromEntries(Object.entries(g).map(([n, w]) => [n, Buffer.from(w).toString('base64')]));
  assert.equal(laadSleutels({ ...env, ...kaal }).prive.length, 2, 'base64 van het PEM mag ook');
});

test('de productiekeuring leest beide sleutels echt, en weigert elke private sleutel in de app', t => {
  const m = map(t), sl = nieuw(), basis = { DATABASE_URL: 'postgresql://x', RTG_AUDIT_ANKER_DIRS: '/a,/b' }, env = { ...basis, ...publiekeEnv(m, sl) };
  const keur = e => { const f = []; keurAuditboek(e, f, m); return f; };
  assert.deepEqual(keur(env), []);
  const weg = { ...env }; delete weg.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE_PQ;
  assert.match(keur(weg).join(), /een publieke ankersleutel ontbreekt of is ongeldig\. .*audit-anker\.mldsa87\.pub.*deploy\/TRUST\.md/);
  // Een PEM-kop met onzin erin kwam hier vroeger door.
  fs.writeFileSync(env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE, '-----BEGIN PUBLIC KEY-----\nonzin\n-----END PUBLIC KEY-----\n');
  assert.match(keur(env).join(), /een publieke ankersleutel ontbreekt of is ongeldig\. .*audit-anker\.pub/);
  fs.writeFileSync(env.RTG_AUDIT_ANKER_PUBLIC_KEY_FILE, pem(crypto.generateKeyPairSync('ed25519').publicKey));
  assert.deepEqual(keur(env), []);
  for (const naam of Object.keys(sl.geheimen)) {
    const f = keur({ ...env, [naam]: sl.geheimen[naam] });
    assert.equal(f.length, 1, naam);
    assert.match(f[0], /staat in de omgeving van de app\. Alleen de ankerdienst mag tekenen/);
    assert.ok(!f[0].includes('PRIVATE KEY'));
  }
  assert.deepEqual(keur({ RTG_AUDIT_ANKER_SIGN_KEY_PQ: 'x' }), [], 'zonder PostgreSQL is er geen boek');
});

/* ---- voor de wissel vragen of het anker straks lukt ------------------------ */
function ankerplek(t) {
  const m = map(t), sl = nieuw(), dirs = ['s1', 's2'].map(d => path.join(m, d));
  return { m, dirs, env: { PATH: process.env.PATH, ...publiekeEnv(m, sl), ...sl.geheimen, DATABASE_URL: 'postgresql://rtg@127.0.0.1:1/geen', RTG_AUDIT_ANKER_DIRS: dirs.join(','), RTG_AUDIT_ANKER_MIN_SINKS: '2' } };
}
const kanAnkeren = (env, vlag = '--eerste-uitrol') => {
  const r = spawnSync(process.execPath, [path.join(BRON, 'scripts/auditboek.js'), 'kan-ankeren', vlag], { env, encoding: 'utf8' });
  return { status: r.status, ...JSON.parse(r.stdout) };
};

test('kan-ankeren probeert het echt: sleutels, Node en bestemmingen, zonder iets weg te zetten', async t => {
  const { dirs, env } = ankerplek(t), zonder = (...namen) => Object.fromEntries(Object.entries(env).filter(([n]) => !namen.includes(n)));
  const goed = kanAnkeren(env);
  // Bij een eerste uitrol draait de database nog niet: dan blijft alleen het boek open, en dat staat er.
  if (KAN_TEKENEN) assert.deepEqual([goed.status, goed.bereikbaar, goed.volgende, goed.boek], [0, 2, 1, 'niet nagekeken: ECONNREFUSED']);
  else assert.deepEqual([goed.status, goed.fout], [1, 'HYBRIDE_RUNTIME']);
  // Draait er al een release, dan draait haar database ook, en is "niet te bereiken" een nee.
  for (const [url, code] of [[env.DATABASE_URL, 'ECONNREFUSED'], ['postgresql://rtg@postgres.invalid:5432/rtg', /^(ENOTFOUND|EAI_AGAIN)$/]]) {
    const later = kanAnkeren({ ...env, DATABASE_URL: url }, '');
    assert.equal(later.status, 1, url); assert.match(later.fout, new RegExp(code));
    assert.match(later.bericht, /Vanaf deze host is de database van het auditboek niet te bereiken.*RTG_AUDIT_DATABASE_URL/);
  }
  assert.equal(kanAnkeren(zonder('RTG_AUDIT_ANKER_SIGN_KEY', 'RTG_AUDIT_ANKER_SIGN_KEY_PQ')).fout, 'ANKER_GEEN_SLEUTEL');
  const half = kanAnkeren(zonder('RTG_AUDIT_ANKER_SIGN_KEY_PQ'));
  assert.equal(half.status, 1); assert.match(half.bericht, /RTG_AUDIT_ANKER_SIGN_KEY_PQ ontbreekt/);
  assert.deepEqual(dirs.map(d => fs.existsSync(d)), [false, false], 'er is niets weggezet');
  const sl = nieuw(), proef = prive => probeer({ sinks: [geheugenSink()], sleutels: { publiek: sl.publiek, prive } });
  if (!KAN_TEKENEN) return assert.rejects(proef(sl.prive), isRuntimeWeigering);
  assert.equal(kanAnkeren(zonder('DATABASE_URL')).fout, 'AUDIT_NIET_VASTGELEGD', 'zonder database komt er straks geen regel en dus geen anker');
  assert.deepEqual(await proef(sl.prive), { bereikbaar: 1, volgende: 1 });
  await assert.rejects(proef(nieuw().prive), /horen niet bij de vaste publieke sleutels/);
  fs.writeFileSync(dirs[1], 'geen map');
  const weg = kanAnkeren(env);
  assert.deepEqual([weg.status, weg.fout], [1, 'ANKER_TE_WEINIG_SINKS']); assert.match(weg.bericht, /antwoorden er 1, en 2 zijn nodig\. map:s2: ENOTDIR/);
});

test('kan-ankeren zegt nee als er al ankers staan die maakAnker niet kan voortzetten', async t => {
  if (!KAN_TEKENEN) return assert.throws(() => teken({}, nieuw()), isRuntimeWeigering);
  const { dirs, env } = ankerplek(t), sl = laadSleutels(env);
  const zet = (sleutels, boekId, n = 1) => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
    let vorige = null;
    return (async () => { for (let nr = 1; nr <= n; nr++) {
      vorige = teken({ formaat: FORMAAT, boekId, ankerNr: nr, vorigeAnkerHash: vorige && ankerHash(vorige), kop: { nr, hash: 'a' }, tijd: '2026-01-01T00:00:00.000Z' }, sleutels);
      for (const d of dirs) await mapSink(d).append(vorige);
    } })(); };
  await zet(sl, 'boek', 3);
  assert.deepEqual([kanAnkeren(env).status, kanAnkeren(env).volgende], [0, 4], 'een eigen reeks loopt gewoon door');
  const proef = boekId => probeer({ sinks: dirs.map(d => mapSink(d)), sleutels: sl, minSinks: 2, boekId });
  assert.equal((await proef('boek')).volgende, 4);
  await assert.rejects(proef('ander'), e => e.code === 'ANKER_NIET_WEGGEZET' && /Anker 1 is bij 0 bestemmingen weg te zetten, en 2 zijn nodig/.test(e.message));
  await assert.rejects(proef(''), e => e.code === 'ANKER_NIET_WEGGEZET', 'de database kent nog geen boek, dus deze ankers zijn van een ander');
  await zet(nieuw(), 'boek');
  const vreemd = kanAnkeren(env);
  assert.deepEqual([vreemd.status, vreemd.fout], [1, 'ANKER_NIET_WEGGEZET'], 'ankers van een ander sleutelpaar');
  const uitslag = uitrol(t, env);
  assert.equal(uitslag.status, 78); assert.doesNotMatch(uitslag.aanroepen, /^docker compose .* up -d --no-build /m);
  assert.deepEqual(dirs.map(d => fs.readdirSync(d).length), [1, 1], 'er is niets weggezet');
});

test('een ankermap waar niet geschreven mag worden, telt niet als bestemming', t => {
  const { m, dirs } = ankerplek(t), dir = path.join(m, 'dicht');
  fs.mkdirSync(dir);
  // root mag overal schrijven; het kind legt dat eerst af, zodat de rechten iets zeggen.
  const r = spawnSync(process.execPath, ['-e', `const { mapSink } = require(process.argv[1]), s = mapSink(process.argv[2]), nieuw = mapSink(process.argv[2] + '/nog/niet');
    const uit = [s.schrijfbaar(), nieuw.schrijfbaar()];
    require('fs').chmodSync(process.argv[2], 0o555);
    if (process.getuid() === 0) process.setuid(65534);
    uit.push(s.schrijfbaar(), nieuw.schrijfbaar());
    s.append({ ankerNr: 1 }).then(() => uit.push('geschreven'), e => uit.push(e.code)).then(() => console.log(JSON.stringify(uit)));`,
  path.join(BRON, 'server/kern/auditboek/ankersink.js'), dir], { encoding: 'utf8' });
  assert.deepEqual(JSON.parse(r.stdout || 'null'), [true, true, false, false, 'EACCES'], r.stderr);
  if (!KAN_TEKENEN) return;
  const sl = nieuw(), dicht = { ...mapSink(dirs[0]), schrijfbaar: () => false };
  return assert.rejects(probeer({ sinks: [dicht, geheugenSink()], sleutels: sl, minSinks: 2 }), e => e.code === 'ANKER_NIET_WEGGEZET' && /niet schrijfbaar/.test(e.message));
});

const PIN = 'e'.repeat(64), VORIG = 'sha256:' + 'a'.repeat(64), VORIG_BACKUP = 'sha256:' + 'b'.repeat(64);
/* Het echte live.sh als proces. Docker en de andere poorten zeggen hier ja; de vraag
   aan het auditboek is echt. */
function uitrol(t, env, vorige = false, staat = null) {
  const root = map(t), bin = path.join(root, 'nepbin'), log = path.join(root, 'aanroepen');
  for (const d of ['scripts/docker', 'deploy', 'nepbin']) fs.mkdirSync(path.join(root, d), { recursive: true });
  fs.copyFileSync(path.join(BRON, 'scripts/docker/live.sh'), path.join(root, 'scripts/docker/live.sh'));
  fs.writeFileSync(path.join(root, 'deploy/live.env'), 'RTG_EERSTE_UITROL=BEVESTIGD-ZONDER-ROLLBACK\n');
  fs.writeFileSync(path.join(root, '.env.productie'), 'APP_URL=https://rtg.example\n');
  if (staat !== null) for (const n of ['release', 'rollback']) fs.writeFileSync(path.join(root, '.rtg-live-' + n), staat);
  const nep = (naam, tekst) => fs.writeFileSync(path.join(bin, naam), '#!/bin/sh\necho "' + naam + ' $* #$NODE_ENV" >> "' + log + '"\n' + tekst + '\nexit 0\n', { mode: 0o755 });
  const draaitAl = vorige ? '*" ps -q "*) echo container;; "inspect "*) echo ' + VORIG + ';; *sha256sum*) echo ' + PIN + ' bestand;; '
    : staat !== null ? '*sha256sum*) echo ' + PIN + ' bestand;; ' : '';
  nep('docker', 'case "$*" in ' + draaitAl + '*" app:1") echo sha256:app;; *" backup:1") echo sha256:backup;; esac');
  nep('node', `case "$1" in
    scripts/auditboek.js) exec "${process.execPath}" "${path.join(BRON, 'scripts/auditboek.js')}" "$2" "$3";;
    -e) exec "${process.execPath}" "$@";;
    scripts/live-vrijgave.js) printf '%s\\n' commit app:1 sha256:app backup:1 sha256:backup pin;;
  esac`);
  const r = spawnSync('sh', [path.join(root, 'scripts/docker/live.sh'), 'deploy'], { cwd: root, encoding: 'utf8', env: { ...env, PATH: bin + ':' + process.env.PATH } });
  const terug = path.join(root, '.rtg-live-rollback');
  return { ...r, aanroepen: fs.readFileSync(log, 'utf8'), terug: fs.existsSync(terug) ? fs.readFileSync(terug, 'utf8') : null };
}

test('live.sh deploy wisselt niets op een host die de uitrol straks niet kan verankeren', t => {
  const { env } = ankerplek(t), wissel = /^docker compose .* up -d --no-build /m;
  const { RTG_AUDIT_ANKER_SIGN_KEY: _, ...half } = env;
  for (const [slecht, reden] of [[half, /RTG_AUDIT_ANKER_SIGN_KEY ontbreekt/], ...(KAN_TEKENEN ? [] : [[env, /gebruik Node 24\.7 of nieuwer/]])]) {
    const r = uitrol(t, slecht);
    assert.equal(r.status, 78, r.stdout + r.stderr); assert.match(r.stdout, reden);
    assert.match(r.stderr, /er is niets gewisseld/); assert.doesNotMatch(r.aanroepen, wissel);
  }
  if (!KAN_TEKENEN) return;
  const goed = uitrol(t, env);
  assert.equal(goed.status, 0, goed.stdout + goed.stderr);
  const plek = [/^node scripts\/auditboek\.js kan-ankeren --eerste-uitrol #production$/m, wissel, /^node scripts\/artefactketen\.js noteer-uitgevoerd .*--auditboek #production$/m].map(r => goed.aanroepen.search(r));
  assert.ok(plek[0] > 0 && plek[0] < plek[1] && plek[1] < plek[2], goed.aanroepen);
  // Bij een volgende uitrol draait de database al. Dezelfde onbereikbare database houdt hem dan tegen.
  const volgende = uitrol(t, env, true);
  assert.equal(volgende.status, 78, volgende.stdout + volgende.stderr);
  assert.match(volgende.aanroepen, /^node scripts\/auditboek\.js kan-ankeren #production$/m);
  assert.match(volgende.stdout, /niet te bereiken \(ECONNREFUSED\)/); assert.doesNotMatch(volgende.aanroepen, wissel);
});

test('staat de app stil, dan is een uitrol nog geen eerste uitrol', t => {
  const { env } = ankerplek(t), wissel = /^docker compose .* up -d --no-build /m, staat = [VORIG, VORIG_BACKUP, PIN].join('\n') + '\n';
  const r = uitrol(t, env, false, staat);
  // De database is hier niet te bereiken: bij een eerste uitrol mag dat, nu niet.
  assert.equal(r.status, 78, r.stdout + r.stderr);
  assert.match(r.aanroepen, /^node scripts\/auditboek\.js kan-ankeren #production$/m);
  assert.match(r.aanroepen, new RegExp('^node scripts/artefactketen\\.js eis-actief --image-id=' + VORIG + ' ', 'm'), 'de vorige release wordt gewoon gekeurd');
  assert.equal(r.terug, staat, 'het rollbackdoel staat er nog'); assert.doesNotMatch(r.aanroepen, wissel);
  const leeg = uitrol(t, env, false, '');
  assert.equal(leeg.status, 65, leeg.stdout + leeg.stderr);
  assert.match(leeg.stderr, /noemt geen release/); assert.doesNotMatch(leeg.aanroepen, wissel);
});

test('live.sh geeft elke auditboekstap op de host de eisen van productie mee', () => {
  const regels = fs.readFileSync(path.join(BRON, 'scripts/docker/live.sh'), 'utf8').split('\n').filter(r => /^\s*[^#]*\bnode scripts\/(auditboek|artefactketen)\.js (kan-ankeren|noteer-uitgevoerd)/.test(r));
  assert.equal(regels.length, 3);
  for (const r of regels) assert.match(r, /NODE_ENV=production node /);
});

test('het minimum is altijd een meerderheid van de ingestelde bestemmingen, ook zonder NODE_ENV', () => {
  const min = (dirs, rest) => boekInstellingen({ RTG_AUDIT_ANKER_DIRS: dirs, ...rest }).minSinks;
  assert.deepEqual(['', '/a', '/a,/b', '/a,/b,/c', '/a,/b,/c,/d'].map(d => min(d)), [1, 1, 2, 2, 3]);
  assert.equal(min('/a,/b', { RTG_AUDIT_ANKER_URLS: 'https://x.example/a, https://y.example/a' }), 3, 'mappen en diensten samen');
  assert.equal(min('/a,/b', { RTG_AUDIT_ANKER_MIN_SINKS: '1' }), 2, 'een lagere instelling telt niet');
  assert.equal(min('/a,/b,/c', { RTG_AUDIT_ANKER_MIN_SINKS: '3' }), 3, 'een hogere wel');
  assert.equal(min('/a', { NODE_ENV: 'production' }), 2);
});

/* ---- een https-bestemming die niet meewerkt -------------------------------- */
const https = require('node:https');
const { luister, sluit } = require('./lib/handdruk');
const SINK = 'sink.bel.example';
async function metSink(opties, antwoord, werk) {
  const { ec, inKind } = require('./lib/tls-kind').vertrouwen([SINK]);
  const server = https.createServer({ ...ec, ...opties }, antwoord);
  server.on('tlsClientError', () => {});
  const poort = await luister(server);
  try { return await inKind(werk, 'https://' + SINK + ':' + poort + '/anker'); } finally { await sluit(server); }
}

test('een bestemming die na de koppen zwijgt, houdt het verankeren niet vast', async () => {
  const { uit } = await metSink({}, (q, a) => { q.resume(); a.writeHead(200, { 'content-type': 'application/json' }); a.write('{'); }, `async url => {
    const s = require('./server/kern/auditboek/ankersink').httpSink(url, { timeoutMs: 400 });
    const klok = belofte => Promise.race([belofte.then(() => 'gelukt', () => 'fout'), new Promise(r => setTimeout(r, 6000, 'HANGT'))]);
    return [await klok(s.list()), await klok(s.append({ ankerNr: 1 }))];
  }`);
  assert.deepEqual(uit, ['fout', 'fout']);
});

test('een lijst die langer duurt dan de limiet maar blijft komen, komt binnen; druppelen heeft een eind', async () => {
  const druppel = (q, a) => {
    q.resume(); a.writeHead(200, { 'content-type': 'application/json' });
    if (q.method === 'POST') { a.write('{"ontvangst":'); const p = setInterval(() => a.write(' '), 100); return a.on('close', () => clearInterval(p)); }
    const delen = ['{"verklaringen":[', ...Array.from({ length: 11 }, (_, i) => i + ','), '"\u00e9"]}'];
    const klok = setInterval(() => { if (delen.length) a.write(delen.shift()); else { clearInterval(klok); a.end(); } }, 200);
    a.on('close', () => clearInterval(klok));
  };
  const { uit } = await metSink({}, druppel, `async url => {
    const { httpSink } = require('./server/kern/auditboek/ankersink');
    const probeer = belofte => belofte.then(l => l, e => 'fout: ' + e.message);
    const s = httpSink(url, { timeoutMs: 1000 });
    // Rekent dit proces zelf lang, dan is dat geen stilte van de bestemming.
    const bezig = probeer(s.list()); setTimeout(() => { const t = Date.now(); while (Date.now() - t < 1500); }, 600);
    return [await bezig, await probeer(httpSink(url, { timeoutMs: 1000, lijstMs: 700 }).list()), await probeer(s.append({ ankerNr: 1 }))];
  }`);
  assert.deepEqual(uit[0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, '\u00e9']);
  assert.match(uit[1], /^fout: /, 'ook een bestemming die blijft sturen heeft een eind');
  assert.match(uit[2], /^fout: /, 'wegzetten is klein: daar telt de hele duur');
});

test('witruimte om het ankertoken telt niet mee', async () => {
  const { uit } = await metSink({}, (q, a) => { q.resume(); a.end(JSON.stringify({ verklaringen: [q.headers.authorization || null] })); }, `async url => {
    const { httpSink } = require('./server/kern/auditboek/ankersink');
    return [await httpSink(url, { token: ' geheimtoken\\r\\n' }).list(), await httpSink(url, { token: '\\n' }).list(), await httpSink(url).list()];
  }`);
  assert.deepEqual(uit, [['Bearer geheimtoken'], [null], [null]]);
});

test('weigert het TLS-beleid een bestemming, dan staat die reden in de fout', async () => {
  // maakAnker() tot en met het lezen van de bestemmingen; de database is hier een kop en verder niets.
  const { uit } = await metSink({ ecdhCurve: 'X25519' }, (q, a) => a.end('{}'), `async url => {
    const { maakAnker } = require('./server/kern/auditboek/anker'), { httpSink, geheugenSink } = require('./server/kern/auditboek/ankersink');
    const client = { query: async sql => ({ rows: /FROM auditboek /.test(sql) ? [{ nr: 1, hash: 'a' }] : [] }), release() {} };
    const poging = token => maakAnker({ pool: { connect: async () => client }, sinks: [geheugenSink(), httpSink(url, { token })], sleutels: { prive: [] }, boekId: 'b', minSinks: 2 })
      .then(() => 'gelukt', e => e.code + ' ' + e.message);
    return [await poging('geheim'), await poging('geheim\\nregel')];
  }`);
  assert.match(uit[0], /^ANKER_NIET_WEGGEZET .*antwoorden er 1, en 2 zijn nodig\. http:sink\.bel\.example:\d+: .*geen TLS 1\.3 met een hybride groep.*RTG_TLS_INTERN_VOORKEUR/);
  assert.match(uit[1], /RTG_AUDIT_ANKER_TOKEN bevat een teken dat niet in een kop past/);
  assert.ok(!uit.join().includes('geheim'), 'het token staat niet in de fout');
});

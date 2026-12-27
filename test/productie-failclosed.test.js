/* ============================================================================
   PRODUCTIE FAIL-CLOSED -- regressie voor RTG-V1-RELEASE blocker 3.

   DE FOUT (bewezen in de audit): vrijwel alle productie-hardening hing aan
   NODE_ENV==='production'. Een publieke installatie met een openbaar APP_URL
   maar zonder die vlag startte met de productieconfiguratiekeuring als loutere
   WAARSCHUWING (identiteitskluis zonder sleutel, versleuteling-at-rest uit,
   betaalwebhook zonder secret) en met de gedeelde kantoorcode open.

   DE FIX: een AANTOONBAAR OPENBAAR adres (server/config/openbaar.js) telt voor
   de beveiliging net zo hard als NODE_ENV=production:
   - config/openbaar.js promoveert de productiekeuring-fouten tot hardeFouten,
     die de start afbreken ongeacht NODE_ENV (server/config.js);
   - kern/kantoor/productiedeur.js sluit de gedeelde kantoorcode ook op een
     openbaar adres;
   - een 'onbekend' adres (niet als publiek opgegeven) blijft een melding, zodat
     lokale starts en toetsen niet omvallen.

   Draai los: node --test test/productie-failclosed.test.js
   ========================================================================== */
const test = require('node:test');
const assert = require('node:assert/strict');
const config = require('../server/config');
const openbaar = require('../server/config/openbaar');
const productiedeur = require('../server/kern/kantoor/productiedeur');

/* Sinds het auditboek eist PostgreSQL-productie een extern anker (twee bestemmingen en
   een publieke ankersleutel, server/config/productie-auditboek.js). Alleen de
   aanwezigheid van een PEM wordt gekeurd; deze sleutel is een wegwerpexemplaar. */
const AUDIT_ANKER = (() => {
  const fs = require('node:fs'); const os = require('node:os'); const p = require('node:path');
  const pub = p.join(fs.mkdtempSync(p.join(os.tmpdir(), 'rtg-anker-')), 'audit-anker.pub');
  fs.writeFileSync(pub, require('node:crypto').generateKeyPairSync('ed25519').publicKey.export({ type: 'spki', format: 'pem' }));
  return { RTG_AUDIT_ANKER_DIRS: '/srv/anker-a,/srv/anker-b', RTG_AUDIT_ANKER_PUBLIC_KEY_FILE: pub };
})();

/* Een volledige, veilige productieconfiguratie (zelfde opsomming als
   test/productie.test.js: "hoe veilig eruitziet"). */
const VEILIG = {
  ...AUDIT_ANKER,
  NODE_ENV: 'production', RTG_ENC_KEY: 'a'.repeat(64),
  APP_URL: 'https://x', DATABASE_URL: 'postgresql://postgres/rtg',
  RTG_VAULT_KEY: 'v'.repeat(64), RTG_SECRET_KEY: 's'.repeat(64),
  REDIS_URL: 'redis://redis:6379', RTG_ANKERPOST_URL: 'https://anker.voorbeeld.test/', ERR_WEBHOOK_URL: 'https://haak.voorbeeld.test/rtg', SMTP_URL: 'm',
  MAIL_PROVIDER_DKIM: '1', OPENAI_API_KEY: 'test-ai-key',
  STRIPE_SECRET_KEY: 'sk_live_k', STRIPE_WEBHOOK_SECRET: 'whsec_k',
  RTG_MOTOR_GELD: 'motor', RTG_MOTOR_GELD_URL: 'http://motor:3100',
  RTG_MOTOR_TOKEN: 'test-motor-token-met-voldoende-lengte',
  RTG_MOTOR_STATE_KEY_FILE: '/run/secrets/rtg-motor-state-key',
  RTG_MOTOR_EXPECT_GENESIS: 'g-0123456789abcdef0123456789abcdef',
  RTF_IBAN: 'NL11FOUND0000000001', RTG_MEDIA_BACKEND: 's3',
  RTG_MEDIA_S3_BUCKET: 'rtg-productie-media',
  RTG_MEDIA_S3_KEY: 'AKIA0123456789PRODUCTIE', RTG_MEDIA_S3_SECRET: 'm'.repeat(40),
  RTG_HERSTEL_SMS_UIT_BEWUST: '1', STRIPE_UITGAAND_UIT_BEWUST: '1',
  RTG_ISOLATIE_AFDWINGEN: '1', RTG_OWNER_EMAIL: 'eigenaar@echtdomein.nl',
  // Productie start alleen met een geldige STUN- en TURN-configuratie (#444).
  STUN_PUBLIC_HOST: 'stun.rahultravelgroup.com', STUN_URL: 'stun:stun.rahultravelgroup.com:3478',
  TURN_URL: 'turns:turn.rahultravelgroup.com:5349', TURN_SECRET: 'T9!relay-A7#tijdelijk-B4$geheim-C8%2026',
};
// Een adres dat aantoonbaar openbaar is (een opgegeven publiek domein).
const PUBLIEK = 'https://portaal.rtg-publiek.nl';
const weigert = (r) => r.hardeFouten.length > 0 || (r.productie && r.fouten.length > 0);

test('1. officiële productieconfiguratie start (geen fouten, geen hardeFouten)', () => {
  const r = config.valideer(VEILIG);
  assert.equal(r.hardeFouten.length, 0, 'geen hardeFouten: ' + JSON.stringify(r.hardeFouten));
  assert.equal(r.fouten.length, 0, 'geen fouten: ' + JSON.stringify(r.fouten));
});

test('2. productie + demo weigert de start', () => {
  const r = config.valideer({ ...VEILIG, RTG_DEMO: '1' });
  assert.ok(weigert(r), 'RTG_DEMO=1 in productie hoort de start te blokkeren');
  assert.ok([...r.fouten, ...r.hardeFouten].some(f => /RTG_DEMO/.test(f)));
});

test('3. productie + ontbrekende sleutels weigert de start', () => {
  const zonder = { ...VEILIG }; delete zonder.RTG_ENC_KEY; delete zonder.RTG_VAULT_KEY; delete zonder.RTG_SECRET_KEY;
  const r = config.valideer(zonder);
  assert.ok(weigert(r), 'ontbrekende kluis-/encryptiesleutels horen de start te blokkeren');
  assert.ok([...r.fouten, ...r.hardeFouten].some(f => /RTG_ENC_KEY|RTG_VAULT_KEY|RTG_SECRET_KEY/.test(f)));
});

test('4. productie + onveilige betaalprovider (secret zonder webhook-secret) weigert de start', () => {
  const zonder = { ...VEILIG }; delete zonder.STRIPE_WEBHOOK_SECRET;
  const r = config.valideer(zonder);
  assert.ok(weigert(r), 'een betaalsleutel zonder webhook-secret hoort de start te blokkeren');
});

test('5. productie + versleuteling-at-rest uit weigert de start', () => {
  const zonder = { ...VEILIG }; delete zonder.RTG_ENC_KEY;
  const r = config.valideer(zonder);
  assert.ok(weigert(r), 'zonder RTG_ENC_KEY (versleuteling-at-rest) hoort de start te blokkeren');
  assert.ok([...r.fouten, ...r.hardeFouten].some(f => /RTG_ENC_KEY/.test(f)));
});

/* --- DE KERN VAN BLOCKER 3: een verkeerd/ontbrekend environment-label mag niet
   ongemerkt tot een onveilige publieke server leiden. --- */

test('6. een OPENBAAR adres zonder NODE_ENV=production + demo => hardeFouten (start afgebroken)', () => {
  const r = config.valideer({ RTG_DEMO: '1', DEMO_PASS: 'Imran', APP_URL: PUBLIEK });
  assert.equal(r.productie, false, 'dit is geen productieprofiel (NODE_ENV staat niet op production)');
  assert.ok(r.hardeFouten.length > 0, 'demo op een openbaar adres hoort hard te blokkeren');
});

test('7. een OPENBAAR adres zonder NODE_ENV + ontbrekende productiebeveiliging => hardeFouten (de gerepareerde zwakte)', () => {
  // geen NODE_ENV=production, maar wel een publiek APP_URL en GEEN kluissleutels/enc:
  // vóór de fix gaf dit alleen waarschuwingen en startte de server onveilig.
  const r = config.valideer({ APP_URL: PUBLIEK });
  assert.equal(r.productie, false);
  assert.ok(r.hardeFouten.length > 0,
    'een publiek adres zonder complete productiebeveiliging hoort fail-closed te weigeren; kreeg geen hardeFouten');
  assert.ok(r.hardeFouten.some(f => /openbaar adres/.test(f)));
});

test('8. CONTRAST: een ONBEKEND/lokaal adres met dezelfde onvolledige config blokkeert NIET (lokale start blijft werken)', () => {
  // APP_URL niet gezet => 'onbekend'; buiten productie geen hardeFouten.
  const r = config.valideer({});
  assert.equal(r.hardeFouten.length, 0, 'een niet-opgegeven adres mag geen harde blokkade geven: ' + JSON.stringify(r.hardeFouten));
  // en een expliciet lokaal adres evenmin
  const lok = config.valideer({ APP_URL: 'http://localhost:3000' });
  assert.equal(lok.hardeFouten.length, 0, 'localhost mag niet fail-closed blokkeren');
});

test('9. de kantoordeur: de gedeelde code is dicht op een openbaar adres, ook zonder NODE_ENV=production', () => {
  assert.ok(productiedeur.isProductie({ APP_URL: PUBLIEK }), 'een openbaar adres telt als productie voor de kantoordeur');
  assert.ok(productiedeur.codeDicht({ APP_URL: PUBLIEK }), 'de gedeelde kantoorcode hoort dicht op een openbaar adres');
  const sm = productiedeur.sessieMag({ role: 'office' /* geen lidKey, geen passkey */ }, { APP_URL: PUBLIEK });
  assert.equal(sm.ok, false, 'een kantoorsessie zonder passkey mag op een openbaar adres niet openen');
});

test('10. de kantoordeur verandert NIET voor lokaal/onbekend (demo en toetsen blijven werken)', () => {
  assert.equal(productiedeur.isProductie({ APP_URL: 'http://localhost:3000' }), false);
  assert.equal(productiedeur.codeDicht({ APP_URL: 'http://localhost:3000' }), null, 'lokaal: de gedeelde code blijft werken');
  assert.equal(productiedeur.codeDicht({}), null, 'onbekend adres: geen productie-afdwinging');
});

/* C4 (RTG_DEV_LINKS): de vlag zet herstel-/verificatielinks en sms-codes in het
   HTTP-antwoord. Hij hoort door dezelfde poort als RTG_DEMO te worden geweigerd:
   in productie, en op een openbaar adres ook zonder NODE_ENV. */
test('11. productie + RTG_DEV_LINKS=1 weigert de start (C4)', () => {
  const r = config.valideer({ ...VEILIG, RTG_DEV_LINKS: '1' });
  assert.ok(weigert(r), 'RTG_DEV_LINKS=1 in productie hoort de start te blokkeren');
  assert.ok([...r.fouten, ...r.hardeFouten].some(f => /RTG_DEV_LINKS/.test(f)));
});

test('12. een OPENBAAR adres zonder NODE_ENV + RTG_DEV_LINKS=1 => hardeFouten (C4)', () => {
  const { NODE_ENV, ...zonderProd } = VEILIG;
  const r = config.valideer({ ...zonderProd, APP_URL: PUBLIEK, RTG_DEV_LINKS: '1' });
  assert.ok(r.hardeFouten.some(f => /RTG_DEV_LINKS/.test(f)),
    'op een openbaar adres hoort RTG_DEV_LINKS een harde fout te zijn: ' + JSON.stringify(r.hardeFouten));
});

/* C6 (SQLite met meerdere schrijvers): de merge tussen processen laat de
   laatste schrijver winnen, dus een tweede schrijvend proces op SQLite
   verliest stil updates. Een schrijver op SQLite blijft een geldige stand. */
const { DATABASE_URL: _weg, ...SQLITE } = { ...VEILIG, RTG_STORE: 'sqlite' };
const opslagFout = (r) => [...r.fouten, ...r.hardeFouten].some(f => /Meerdere schrijvende processen op SQLite/.test(f));

test('13. productie + SQLite + RTG_SPREIDING=1 weigert de start (C6)', () => {
  const r = config.valideer({ ...SQLITE, RTG_SPREIDING: '1' });
  assert.ok(weigert(r) && opslagFout(r), JSON.stringify([...r.fouten, ...r.hardeFouten]));
});

test('14. productie + SQLite + een opgesplitst RTG_DOMAINS weigert de start (C6)', () => {
  assert.ok(opslagFout(config.valideer({ ...SQLITE, RTG_DOMAINS: 'member,social' })));
  assert.ok(opslagFout(config.valideer({ ...SQLITE, RTG_DOMAINS: '-' })), 'een vlootproces naast het hoofdproces is ook een tweede schrijver');
});

test('15. CONTRAST: een schrijvend proces op SQLite blijft een geldige productiestand (C6)', () => {
  assert.equal(opslagFout(config.valideer(SQLITE)), false, 'het bestaande besluit: een bak met sqlite mag');
  assert.equal(opslagFout(config.valideer({ ...SQLITE, RTG_DOMAINS: '' })), false,
    'een lege RTG_DOMAINS is geen splitsing');
  assert.equal(opslagFout(config.valideer({ ...VEILIG, RTG_SPREIDING: '1' })), false, 'PostgreSQL met spreiding is de bedoelde stand');
});

test('15b. spreiding zonder bus staat niet aan, en is dan ook geen tweede schrijver (C6)', () => {
  const { REDIS_URL, ...zonderBus } = SQLITE;
  assert.equal(opslagFout(config.valideer({ ...zonderBus, RTG_SPREIDING: '1' })), false,
    'trio-spreiding.js zet spreiding alleen aan met RTG_SPREIDING=1 EN REDIS_URL');
});

test('16. een OPENBAAR adres zonder NODE_ENV + SQLite + spreiding => hardeFouten (C6)', () => {
  const { NODE_ENV, ...zonderProd } = SQLITE;
  const r = config.valideer({ ...zonderProd, APP_URL: PUBLIEK, RTG_SPREIDING: '1' });
  assert.ok(r.hardeFouten.some(f => /Meerdere schrijvende processen op SQLite/.test(f)), JSON.stringify(r.hardeFouten));
});

test('17. een uitgeschreven volledige domeinlijst telt ook als splitsing, met de uitweg erbij (C6)', () => {
  const r = config.valideer({ ...SQLITE, RTG_DOMAINS: 'auth,member,supplier,office,staff,social,techniek,zakelijk,wereld' });
  assert.ok(opslagFout(r), 'de keuring houdt geen kopie van de domeinlijst bij, dus een gezette RTG_DOMAINS is een splitsing');
  assert.ok([...r.fouten, ...r.hardeFouten].some(f => /DATABASE_URL/.test(f)), 'en de melding noemt de uitweg');
});

/* C4 (herkeuring): dezelfde klasse als RTG_DEV_LINKS. */
test('18. productie + RTG_LIEG of RTG_STAATLOG weigert de start (C4)', () => {
  for (const [vlag, waarde] of [['RTG_LIEG', '/api/'], ['RTG_STAATLOG', '1'], ['RTG_STAATLOG', '2']]) {
    const r = config.valideer({ ...VEILIG, [vlag]: waarde });
    assert.ok(weigert(r) && [...r.fouten, ...r.hardeFouten].some(f => f.includes(vlag)), vlag + '=' + waarde + ' hoort te blokkeren');
  }
  assert.equal([...config.valideer({ ...VEILIG, RTG_STAATLOG: '0' }).fouten].some(f => f.includes('RTG_STAATLOG')), false,
    'RTG_STAATLOG=0 is uit');
});

/* Deze toets stond eerst andersom ("onbekend: geen blokkade, wel een
   waarschuwing") en legde daarmee het gat vast: een server zonder APP_URL op een
   publiek IP startte met elk account over te nemen (CONFIG P1-2). RTG_DEV_LINKS
   vraagt de STRENGE richting -- bewezen lokaal of geen start -- net als
   RTG_PRIVATE_BETA. */
test('19. RTG_DEV_LINKS op een ONBEKEND adres zonder NODE_ENV: geen start (C4, CONFIG P1-2)', () => {
  const { NODE_ENV, ...zonderProd } = VEILIG;
  for (const APP_URL of [undefined, 'https://rtg-intern', 'https://rtg.example.com']) {
    const env = { ...zonderProd, RTG_DEV_LINKS: '1' };
    if (APP_URL) env.APP_URL = APP_URL; else delete env.APP_URL;
    const r = config.valideer(env);
    assert.ok(r.hardeFouten.some(f => /RTG_DEV_LINKS/.test(f)), 'onbekend is niet lokaal: harde fout (' + (APP_URL || 'geen APP_URL') + ')');
  }
  const lokaal = config.valideer({ ...zonderProd, RTG_DEV_LINKS: '1', APP_URL: 'http://localhost:3000' });
  assert.equal(lokaal.hardeFouten.some(f => /RTG_DEV_LINKS/.test(f)), false, 'een bewezen lokale installatie mag hem zetten');
});

test('20. een OPENBAAR adres zonder NODE_ENV weigert ook de proefstanden die zichzelf alleen in productie weigeren (C4)', () => {
  /* Tweede herkeuring van C4: RTG_VERRAAD, RTG_KLOK en RTG_DUURZAAM=uit gooien
     zelf alleen bij NODE_ENV=production, en RTG_LIEG en RTG_STAATLOG hadden
     geen toets op dit pad. */
  const { NODE_ENV, ...zonderProd } = VEILIG;
  /* Meer dan een waarde per vlag: de keuring hoort minstens te weigeren wat de
     runtime aanzet (lib/klok.js, lib/verraad.js, lib/duurzaam.js lezen ook een
     moment, elke bekende naam en hoofdletters). */
  for (const [vlag, waarde] of [['RTG_LIEG', '/api/'], ['RTG_STAATLOG', '1'], ['RTG_STAATLOG', '2'],
    ['RTG_VERRAAD', 'schrijf-verloren'], ['RTG_VERRAAD', ' schrijf-faalt:0.5 '], ['RTG_KLOK', '+1u'],
    ['RTG_KLOK', '2030-01-01T00:00:00Z'], ['RTG_DUURZAAM', 'uit'], ['RTG_DUURZAAM', 'UIT']]) {
    const r = config.valideer({ ...zonderProd, APP_URL: PUBLIEK, [vlag]: waarde });
    assert.ok(r.hardeFouten.some(f => f.includes(vlag)), vlag + '=' + waarde + ' hoort op een openbaar adres hard te weigeren');
  }
  const r = config.valideer({ ...VEILIG, RTG_STAATLOG: 'false' });
  assert.equal([...r.fouten, ...r.hardeFouten].some(f => f.includes('RTG_STAATLOG')), false,
    'RTG_STAATLOG=false zet niets aan en hoort de start niet te breken');
});

/* DE HYBRIDE SLEUTELUITWISSELING. Kan de Node onder de server geen
   X25519MLKEM768, dan daalt elke verbinding stil naar klassiek -- na een wissel
   van basisimage, zonder dat er een regel code verandert. Op deze machine staat
   zo'n Node niet, dus een voorgeladen bestand geeft het ene antwoord dat hij zou
   geven (test/lib/node-zonder-mlkem.cjs); het startpad zelf is het echte. */
function startProductie(extra, voorladen) {
  const path = require('node:path'); const fs = require('node:fs');
  const map = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'rtg-tlspoort-'));
  const kind = require('node:child_process').spawn(process.execPath,
    [...(voorladen ? ['--require', path.join(__dirname, 'lib', 'node-zonder-mlkem.cjs')] : []), path.join(__dirname, '..', 'server', 'server.js')],
    { env: { PATH: process.env.PATH, HOME: map, RTG_DATA_DIR: map, STUN_UIT: '1', ...VEILIG, ...extra }, stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise(klaar => {
    let uit = '';
    /* Voorbij de keuring gaat dit proces PostgreSQL en Redis zoeken; daar gaat
       deze toets niet over, dus het stopt zodra de keuring zijn oordeel geeft. */
    const lees = d => { uit += d; if (/productieconfiguratie gecontroleerd: in orde/.test(uit)) kind.kill('SIGKILL'); };
    kind.stdout.on('data', lees); kind.stderr.on('data', lees);
    const klok = setTimeout(() => kind.kill('SIGKILL'), 60000);
    kind.on('exit', code => { clearTimeout(klok); fs.rmSync(map, { recursive: true, force: true }); klaar({ code, uit }); });
  });
}

test('21. productie op een Node zonder hybride groep weigert de start; alleen een uitgesproken klassiek mag', async () => {
  const goed = await startProductie({}, false);
  assert.match(goed.uit, /productieconfiguratie gecontroleerd: in orde/, 'met deze Node komt dezelfde configuratie langs de keuring:\n' + goed.uit.slice(-800));

  const zonder = await startProductie({}, true);
  assert.equal(zonder.code, 1, zonder.uit.slice(-800));
  assert.match(zonder.uit, /kent de groep X25519MLKEM768 niet/);
  assert.match(zonder.uit, /\[config\] 1 configuratiefout\(en\) in productie; start afgebroken/, 'en dat is de enige reden');

  const bewust = await startProductie({ RTG_TLS_BELEID: 'klassiek' }, true);
  assert.match(bewust.uit, /productieconfiguratie gecontroleerd: in orde/, bewust.uit.slice(-800));
  assert.match(bewust.uit, /RTG_TLS_BELEID=klassiek: de hybride sleuteluitwisseling staat UIT/, 'en dat staat in het opstartlog');
});

test('22. een TLS-beleid dat niet bestaat of zichzelf tegenspreekt is overal een harde fout', () => {
  for (const NODE_ENV of ['production', 'development', 'test', undefined])
    for (const tls of [{ RTG_TLS_BELEID: 'streng' }, { RTG_TLS_MIN: '1.0' }, { RTG_TLS_BELEID: 'eis', RTG_TLS_MIN: '1.2' }])
      assert.ok(config.valideer({ ...VEILIG, NODE_ENV, APP_URL: 'http://localhost:3000', ...tls }).hardeFouten.some(f => /RTG_TLS_/.test(f)),
        NODE_ENV + ' ' + JSON.stringify(tls));
  const stil = config.valideer(VEILIG);
  assert.deepEqual([...stil.hardeFouten, ...stil.fouten, ...stil.waarschuwingen].filter(f => /RTG_TLS_/.test(f)), [], 'de standaard is stil');
  const los = config.valideer({ ...VEILIG, RTG_TLS_MIN: '1.2', RTG_TLS_INTERN_VOORKEUR: 'anker.voorbeeld.test' });
  assert.equal(los.fouten.length + los.hardeFouten.length, 0, JSON.stringify(los.fouten));
  assert.ok(los.waarschuwingen.some(w => /RTG_TLS_MIN=1\.2.*TLS 1\.2 is nooit hybride/.test(w)), 'elke versoepeling meldt zich');
  assert.ok(los.waarschuwingen.some(w => /RTG_TLS_INTERN_VOORKEUR=anker\.voorbeeld\.test/.test(w)));
});

test('23. productie start niet met een uitgezette certificaatcontrole of een eigen lijn in platte tekst over een net', async () => {
  const over = extra => { const r = config.valideer({ ...VEILIG, ...extra }); return [...r.hardeFouten, ...r.fouten]; };
  assert.deepEqual(over({}), []);
  for (const [extra, reden] of [
    [{ NODE_TLS_REJECT_UNAUTHORIZED: '0' }, /NODE_TLS_REJECT_UNAUTHORIZED=0 zet de certificaatcontrole uit/],
    [{ RTG_DOOS_CLOUD: 'https://portaal.voorbeeld.nl,http://10.0.0.4:3000' }, /RTG_DOOS_CLOUD gaat onversleuteld naar 10\.0\.0\.4:3000/],
    [{ RTG_DOOS_CLOUD: 'portaal' }, /RTG_DOOS_CLOUD bevat geen adres: portaal/],
    [{ RTG_DOOS_BUREN: 'http://buur.voorbeeld.nl' }, /RTG_DOOS_BUREN gaat onversleuteld naar buur\.voorbeeld\.nl/],
    [{ RTG_MOTOR_GELD_URL: 'http://motor.voorbeeld.nl:3100' }, /RTG_MOTOR_GELD_URL gaat onversleuteld naar motor\.voorbeeld\.nl:3100/]]) {
    const fouten = over(extra);
    assert.equal(fouten.length, 1, JSON.stringify(extra) + ': ' + fouten.join('\n'));
    assert.match(fouten[0], reden);
  }
  // wat in de documenten staat, blijft gewoon mogen: de motor in compose, een buurdoos op het eigen netwerk
  assert.deepEqual(over({ RTG_MOTOR_GELD_URL: 'http://motor:3100', RTG_MOTOR_SHADOW: 'http://127.0.0.1:3100', RTG_DOOS_CLOUD: 'https://portaal.voorbeeld.nl',
    RTG_DOOS_BUREN: 'http://192.168.1.50:3000,http://doos-2.local:3000' }), []);

  const echt = await startProductie({ NODE_TLS_REJECT_UNAUTHORIZED: '0' }, false);
  assert.equal(echt.code, 1, echt.uit.slice(-800));
  assert.match(echt.uit, /1 configuratiefout\(en\) in productie; start afgebroken/);
});

test('24. productie start niet als een geheim onversleuteld over een net zou gaan: elk adres dat te verzetten is', async () => {
  const over = extra => { const r = config.valideer({ ...VEILIG, ...extra }); return [...r.hardeFouten, ...r.fouten]; };
  const een = (extra, reden) => {
    const fouten = over(extra);
    assert.equal(fouten.length, 1, JSON.stringify(extra) + ': ' + fouten.join('\n'));
    assert.match(fouten[0], reden);
    assert.ok(!/geheim-in-het-adres/.test(fouten[0]), 'een adres kan een geheim dragen: ' + fouten[0]);
  };
  const adressen = ['ANTHROPIC_BASE_URL', 'OPENAI_BASE_URL', 'GEMINI_BASE_URL', 'FISCAAL_BRON_URL', 'FISCAAL_BRON_TEDB', 'FISCAAL_BRON_SPIEGEL',
    'RECHTSVORM_BRON_URL', 'RTG_DOOS_CLOUD', 'RTG_HOOFD_URL', 'RTG_AUDIT_ANKER_URLS'];
  for (const naam of adressen) {
    for (const host of ['derde.voorbeeld.nl', '10.0.0.4', 'dienst'])
      een({ [naam]: 'http://u:geheim-in-het-adres@' + host + '/pad?s=geheim-in-het-adres' }, new RegExp('^' + naam + ' gaat onversleuteld naar ' + host.replace(/\./g, '\\.') + ';'));
    assert.deepEqual(over({ [naam]: 'https://derde.voorbeeld.nl/pad' }), [], naam);
    assert.deepEqual(over({ [naam]: 'http://127.0.0.1:8080' }), [], naam + ' op deze machine');
  }
  // de lokale modelserver blijft vrij
  assert.deepEqual(over({ LOCAL_AI_URL: 'http://192.168.1.9:11434', LOCAL_AI_LAN_TOESTAAN: '1', LOCAL_AI_MODEL: 'x' }).filter(f => /onversleuteld/.test(f)), []);

  een({ ERR_WEBHOOK_URL: 'http://alarm.voorbeeld.nl/geheim-in-het-adres' }, /^ERR_WEBHOOK_URL gaat onversleuteld naar alarm\.voorbeeld\.nl;/);
  een({ ERR_WEBHOOK_URL: 'http://alarm.voorbeeld.nl/h', ERR_WEBHOOK_INTERN: '1' }, /^ERR_WEBHOOK_URL gaat onversleuteld naar alarm\.voorbeeld\.nl;/);
  assert.deepEqual(over({ ERR_WEBHOOK_URL: 'http://alarm.intern/h', ERR_WEBHOOK_INTERN: '1' }), [], 'de bestaande schakelaar voor het eigen netwerk');

  // Redis: intern is de eigen machine of de dienst uit docker-compose.yml, en niets anders
  for (const host of ['redis.voorbeeld.nl', '10.0.0.5', 'cache', 'postgres'])
    een({ REDIS_URL: 'redis://:geheim-in-het-adres@' + host + ':6379' }, new RegExp('^REDIS_URL gaat onversleuteld naar ' + host.replace(/\./g, '\\.') + ';'));
  een({ REDIS_URL: 'rediss://redis.voorbeeld.nl:6379' }, /^REDIS_URL heeft geen wachtwoord voor redis\.voorbeeld\.nl;/);
  een({ REDIS_URL: 'geheim-in-het-adres' }, /^REDIS_URL is geen geldig adres/);
  for (const goed of ['redis://redis:6379', 'redis://keurredis:6379', 'redis://localhost:6379', 'redis://[::1]:6379', 'rediss://:ww@redis.voorbeeld.nl:6379'])
    assert.deepEqual(over({ REDIS_URL: goed }), [], goed);

  een({ IMAP_POORT: '993', IMAP_HOST: '0.0.0.0' }, /^IMAP luistert op 0\.0\.0\.0 zonder sleutel/);

  const echt = await startProductie({ OPENAI_BASE_URL: 'http://proxy.voorbeeld.nl', REDIS_URL: 'redis://10.0.0.5:6379', IMAP_POORT: '993', IMAP_HOST: '0.0.0.0' }, false);
  assert.equal(echt.code, 1, echt.uit.slice(-800));
  assert.match(echt.uit, /3 configuratiefout\(en\) in productie; start afgebroken/, echt.uit.slice(-1500));
});

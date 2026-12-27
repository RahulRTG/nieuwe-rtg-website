'use strict';
/* Het TLS-beleid (server/lib/tls-beleid.js) met echte handdrukken.

   Een opties-object vergelijken bewijst alleen dat iemand een tekst heeft
   overgetypt. Of een klassieke client wordt geweigerd, of een client die hybride
   KAN het ook krijgt, en of TLS 1.2 dicht is, beslist OpenSSL -- dus dat vragen
   we OpenSSL, aan beide kanten van een echte verbinding.

   Draai los: node --test test/tls-beleid.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const beleid = require('../server/lib/tls-beleid');
const { NOEMT_GROEP, EC, RSA, serveer, handdruk } = require('./lib/handdruk');

const ALLEEN_HYBRIDE = { ecdhCurve: 'X25519MLKEM768', minVersion: 'TLSv1.3' };
const KLASSIEKE_CLIENTS = { X25519: { ecdhCurve: 'X25519' }, 'P-256': { ecdhCurve: 'prime256v1' }, 'P-384': { ecdhCurve: 'secp384r1' } };

/* Hybride is hier: TLS 1.3 en niet als klassiek herkend; waar Node de groep
   noemt, ook die naam. Een leeg antwoord (Node 22) is op zichzelf geen bewijs,
   daarom staat er steeds een client naast die NIETS anders dan hybride aanbiedt. */
function isHybride(r, waarom) {
  assert.equal(r.ok, true, waarom + ': ' + JSON.stringify(r));
  assert.equal(r.protocol, 'TLSv1.3', waarom);
  if (NOEMT_GROEP) assert.equal(r.hybride, true, waarom + ': ' + r.groep);
  else assert.notEqual(r.hybride, false, waarom + ': ' + r.groep);
}

test('voorkeur: wie alleen hybride kent komt binnen, wie alleen klassiek kent ook', async () => {
  await serveer(beleid.inkomend({}), async poort => {
    isHybride(await handdruk(poort, ALLEEN_HYBRIDE), 'alleen hybride');
    isHybride(await handdruk(poort, {}), 'een gewone client van deze Node');
    for (const [naam, opties] of Object.entries(KLASSIEKE_CLIENTS)) {
      const r = await handdruk(poort, opties);
      assert.equal(r.ok, true, naam + ' hoort onder voorkeur binnen te komen: ' + JSON.stringify(r));
      assert.equal(r.hybride, false, naam + ' is klassiek en hoort zo te heten');
    }
  });
});

test('voorkeur: een client die hybride KAN krijgt het ook, zelfs als hij klassiek voorop zet', async () => {
  const klassiekVoorop = { ecdhCurve: 'X25519:X25519MLKEM768' };
  await serveer(beleid.inkomend({}), async poort => {
    isHybride(await handdruk(poort, klassiekVoorop), 'de server vraagt alsnog om de hybride groep');
  });
  /* De tegenproef: dezelfde groepen in een platte lijst. Daar wint het klassieke
     sleuteldeel van de client, en dat is precies waarom er een streep in staat. */
  await serveer({ ...beleid.inkomend({}), ecdhCurve: beleid.serverGroepen('voorkeur').replace('/', ':') }, async poort => {
    assert.equal((await handdruk(poort, klassiekVoorop)).hybride, false, 'een platte lijst laat klassiek winnen');
  });
});

test('eis: alleen hybride; elke klassieke client wordt aan de deur geweigerd', async () => {
  await serveer(beleid.inkomend({ RTG_TLS_BELEID: 'eis' }), async (poort, fouten) => {
    isHybride(await handdruk(poort, ALLEEN_HYBRIDE), 'alleen hybride');
    for (const [naam, opties] of Object.entries(KLASSIEKE_CLIENTS)) {
      const r = await handdruk(poort, opties);
      assert.equal(r.ok, false, naam + ' kwam binnen onder eis');
      assert.ok(beleid.weigertHybride({ code: r.code, message: r.tekst }), 'de weigering wordt herkend: ' + r.code);
    }
    assert.deepEqual(fouten, Object.keys(KLASSIEKE_CLIENTS).map(() => 'ERR_SSL_NO_SUITABLE_KEY_SHARE'));
  });
});

test('eis: een hervatte sessie is geen achterdeur naar klassiek', async () => {
  await serveer(beleid.inkomend({ RTG_TLS_BELEID: 'eis' }), async poort => {
    const eerste = await handdruk(poort, {});
    assert.ok(eerste.sessie, 'de server geeft een ticket');
    const weer = await handdruk(poort, { session: eerste.sessie });
    assert.equal(weer.hervat, true, 'de sessie wordt hervat');
    isHybride(weer, 'ook een hervatting wisselt opnieuw hybride sleutels uit');
    assert.equal((await handdruk(poort, { session: eerste.sessie, ecdhCurve: 'X25519' })).ok, false,
      'met een geldig ticket kwam een klassieke client toch binnen');
  });
});

test('klassiek: de bewuste terugtrekking kent geen hybride groep', async () => {
  await serveer(beleid.inkomend({ RTG_TLS_BELEID: 'klassiek' }), async poort => {
    assert.equal((await handdruk(poort, ALLEEN_HYBRIDE)).ok, false);
    assert.equal((await handdruk(poort, {})).hybride, false);
  });
});

test('TLS 1.2 is dicht, tenzij RTG_TLS_MIN=1.2; en dan alleen ECDHE met AEAD, zonder ticket', async () => {
  const oud = { maxVersion: 'TLSv1.2' };
  for (const stand of ['voorkeur', 'eis', 'klassiek']) {
    await serveer(beleid.inkomend({ RTG_TLS_BELEID: stand }), async (poort, fouten) => {
      assert.equal((await handdruk(poort, oud)).ok, false, stand + ' liet TLS 1.2 toe');
      assert.deepEqual(fouten, ['ERR_SSL_UNSUPPORTED_PROTOCOL']);
    });
  }
  await serveer(beleid.inkomend({ RTG_TLS_MIN: '1.2' }), async poort => {
    const r = await handdruk(poort, { ...oud, ciphers: 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384' });
    assert.equal(r.protocol, 'TLSv1.2');
    assert.equal(r.suite, 'ECDHE-ECDSA-AES256-GCM-SHA384', 'AES-256 gaat voor, ook als de client AES-128 voorop zet');
    assert.equal(r.hybride, false, 'TLS 1.2 is nooit hybride');
    assert.equal((await handdruk(poort, { ...oud, ciphers: 'ECDHE-ECDSA-AES128-SHA' })).ok, false, 'CBC met SHA-1 kwam binnen');
    /* Zonder ticket is er niets om te hervatten: het hoofdgeheim van een TLS
       1.2-sessie hoort niet over de lijn te reizen onder een sleutel van 128 bits. */
    assert.equal((await handdruk(poort, { ...oud, session: r.sessie })).hervat, false, 'een TLS 1.2-sessie werd hervat');
    isHybride(await handdruk(poort, ALLEEN_HYBRIDE), 'wie TLS 1.3 kan, krijgt nog steeds hybride');
  });
  await serveer({ ...beleid.inkomend({ RTG_TLS_MIN: '1.2' }), cert: RSA.certPem, key: RSA.keyPem }, async poort => {
    assert.equal((await handdruk(poort, { ...oud, ciphers: 'AES256-GCM-SHA384' })).ok, false, 'RSA zonder ECDHE kwam binnen');
  });
});

test('onze eigen deuren spreken geen AES-128', async () => {
  await serveer(beleid.inkomend({}), async (poort, fouten) => {
    assert.equal((await handdruk(poort, { ciphers: 'TLS_AES_128_GCM_SHA256' })).ok, false);
    assert.deepEqual(fouten, ['ERR_SSL_NO_SHARED_CIPHER']);
    assert.equal((await handdruk(poort, { ciphers: 'TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384' })).suite, 'TLS_AES_256_GCM_SHA384');
  });
});

test('post van buiten: hybride voorop, TLS 1.2 met AEAD mag, CBC niet, ook onder eis', async () => {
  for (const stand of ['voorkeur', 'eis']) {
    await serveer(beleid.inkomendMail({ RTG_TLS_BELEID: stand }), async poort => {
      isHybride(await handdruk(poort, { ecdhCurve: 'X25519:X25519MLKEM768' }), stand + ': hybride voor wie het kan');
      assert.equal((await handdruk(poort, { ecdhCurve: 'prime256v1' })).hybride, false, stand + ': een klassieke afzender levert af');
      const oud = await handdruk(poort, { maxVersion: 'TLSv1.2' });
      assert.equal(oud.protocol, 'TLSv1.2', stand + ': een TLS 1.2-afzender levert af');
      assert.match(oud.suite, /^ECDHE-ECDSA-(AES256-GCM|CHACHA20)/);
      assert.equal((await handdruk(poort, { maxVersion: 'TLSv1.2', ciphers: 'ECDHE-ECDSA-AES128-SHA' })).ok, false, stand + ': CBC kwam binnen');
    });
  }
});

test('extern: hybride waar het kan, klassiek waar het niet anders kan, en nooit zonder ECDHE', async () => {
  const wij = beleid.extern({});
  await serveer(beleid.inkomend({}), async poort => isHybride(await handdruk(poort, wij), 'een derde die hybride kan'));
  const derden = { 'alleen X25519': { ecdhCurve: 'X25519' }, 'alleen P-256': { ecdhCurve: 'prime256v1' },
    'TLS 1.2 met P-256': { maxVersion: 'TLSv1.2', ecdhCurve: 'prime256v1' },
    'TLS 1.2 met RSA-certificaat': { maxVersion: 'TLSv1.2', cert: RSA.certPem, key: RSA.keyPem } };
  for (const [naam, opties] of Object.entries(derden))
    await serveer(opties, async poort => {
      const r = await handdruk(poort, wij);
      assert.equal(r.ok, true, naam + ': ' + JSON.stringify(r));
      assert.equal(r.hybride, false, naam);
    });
  for (const [naam, ciphers] of Object.entries({ 'RSA zonder ECDHE': 'AES256-GCM-SHA384', CBC: 'ECDHE-RSA-AES256-SHA384' }))
    await serveer({ maxVersion: 'TLSv1.2', cert: RSA.certPem, key: RSA.keyPem, ciphers }, async poort => {
      assert.equal((await handdruk(poort, wij)).ok, false, naam + ' werd aanvaard');
    });
});

test('intern: alleen TLS 1.3 met een hybride groep; al het andere is geen verbinding', async () => {
  const wij = () => ({ ...beleid.intern('localhost', {}), rejectUnauthorized: false });
  await serveer(beleid.inkomend({}), async poort => isHybride(await handdruk(poort, wij()), 'onze eigen deur'));
  for (const [naam, opties] of Object.entries({ 'alleen X25519': { ecdhCurve: 'X25519' }, 'alleen P-256': { ecdhCurve: 'prime256v1' },
    'TLS 1.2': { maxVersion: 'TLSv1.2' }, 'TLS 1.2 zonder ECDHE': { maxVersion: 'TLSv1.2', cert: RSA.certPem, key: RSA.keyPem, ciphers: 'AES256-GCM-SHA384' } }))
    await serveer(opties, async poort => {
      const r = await handdruk(poort, wij());
      assert.equal(r.ok, false, naam + ' werd aanvaard');
      assert.ok(beleid.weigertHybride({ code: r.code, message: r.tekst }), naam + ': ' + r.code);
    });
});

test('intern controleert het certificaat, ook als NODE_TLS_REJECT_UNAUTHORIZED=0 staat', async () => {
  const was = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  try {
    await serveer(beleid.inkomend({}), async poort => {
      const vreemd = await handdruk(poort, beleid.intern('localhost', {}));
      assert.equal(vreemd.ok, false, 'een onbekend certificaat werd aanvaard');
      assert.equal(vreemd.code, 'DEPTH_ZERO_SELF_SIGNED_CERT');
      isHybride(await handdruk(poort, { ...beleid.intern('localhost', {}), ca: EC.certPem }), 'met het juiste anker');
    });
  } finally { if (was === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = was; }
});

test('intern: RTG_TLS_INTERN_VOORKEUR versoepelt alleen de genoemde host, en zegt dat een keer', async () => {
  const env = { RTG_TLS_INTERN_VOORKEUR: 'oud.voorbeeld.test, 192.0.2.7' };
  const gezegd = []; const echt = console.warn; console.warn = (...a) => gezegd.push(a.join(' '));
  let los, weer, vast;
  try { los = beleid.intern('Oud.voorbeeld.test', env); weer = beleid.intern('oud.voorbeeld.test', env); vast = beleid.intern('nieuw.voorbeeld.test', env); }
  finally { console.warn = echt; }
  assert.equal(gezegd.length, 1, gezegd.join('\n'));
  assert.match(gezegd[0], /oud\.voorbeeld\.test mag terugvallen op een klassieke sleuteluitwisseling/);
  assert.deepEqual(weer, los);
  await serveer({ ecdhCurve: 'X25519' }, async poort => {
    assert.equal((await handdruk(poort, { ...los, rejectUnauthorized: false })).hybride, false, 'de genoemde host mag klassiek');
    assert.equal((await handdruk(poort, { ...vast, rejectUnauthorized: false })).ok, false, 'een andere host niet');
  });
  await serveer(beleid.inkomend({}), async poort =>
    isHybride(await handdruk(poort, { ...los, rejectUnauthorized: false }), 'ook dan gaat hybride voor'));
  await serveer({ maxVersion: 'TLSv1.2' }, async poort => {
    assert.equal((await handdruk(poort, { ...los, rejectUnauthorized: false })).ok, false, 'TLS 1.2 blijft dicht op een eigen lijn');
  });
});

test('een instelling die niet bestaat of zichzelf tegenspreekt levert nergens opties op', () => {
  for (const env of [{ RTG_TLS_BELEID: 'streng' }, { RTG_TLS_BELEID: 'Eis' }, { RTG_TLS_MIN: '1.1' }, { RTG_TLS_MIN: 'TLSv1.2' },
    { RTG_TLS_BELEID: 'eis', RTG_TLS_MIN: '1.2' }, { RTG_TLS_INTERN_VOORKEUR: 'https://a.voorbeeld.test' }, { RTG_TLS_INTERN_VOORKEUR: '*' }]) {
    assert.ok(beleid.keur(env).fouten.length, JSON.stringify(env));
    for (const profiel of [() => beleid.inkomend(env), () => beleid.inkomendMail(env), () => beleid.extern(env), () => beleid.intern('localhost', env)])
      assert.throws(profiel, { code: 'RTG_TLS_BELEID' }, JSON.stringify(env));
  }
  for (const env of [{}, { RTG_TLS_BELEID: '' }, { RTG_TLS_BELEID: 'eis', RTG_TLS_MIN: '1.3' }, { RTG_TLS_INTERN_VOORKEUR: '::1,10.0.0.4,a.voorbeeld.test' }])
    assert.deepEqual(beleid.keur(env).fouten, [], JSON.stringify(env));
});

/* Deze leest Node zelf. Hij zet de controle uit op elke lijn die er niet zelf om
   vraagt, en een hybride lijn met wie er toevallig antwoordt beschermt niemand. */
test('NODE_TLS_REJECT_UNAUTHORIZED=0: in productie geen enkel profiel, daarbuiten een melding', async () => {
  const uit = { NODE_TLS_REJECT_UNAUTHORIZED: '0' }, productie = { ...uit, NODE_ENV: 'production' };
  for (const profiel of [() => beleid.inkomend(productie), () => beleid.inkomendMail(productie), () => beleid.extern(productie),
    () => beleid.intern('localhost', productie)])
    assert.throws(profiel, e => e.code === 'RTG_TLS_BELEID' && /zet de certificaatcontrole uit voor het hele proces/.test(e.message));
  assert.deepEqual(beleid.keur(uit).fouten, []);
  assert.match(beleid.keur(uit).inProductie.join(), /zet de certificaatcontrole uit/);
  // wat de schakelaar doet, met dezelfde opties: zonder hem weigert `extern` dit certificaat, met hem niet
  const was = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
  await serveer(beleid.inkomend({}), async poort => {
    const bel = () => new Promise(klaar => {
      const s = require('node:tls').connect({ host: '127.0.0.1', port: poort, servername: 'localhost', ...beleid.extern(uit) }, () => { s.destroy(); klaar('verbonden'); });
      s.on('error', e => klaar(e.code));
    });
    const waarschuw = process.emitWarning; process.emitWarning = () => {};      // Node meldt de schakelaar zelf ook
    try {
      delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      assert.equal(await bel(), 'DEPTH_ZERO_SELF_SIGNED_CERT');
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
      assert.equal(await bel(), 'verbonden');
    } finally { process.emitWarning = waarschuw; if (was === undefined) delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; else process.env.NODE_TLS_REJECT_UNAUTHORIZED = was; }
  });
});

test('terugvallen naar een derde is een regel in het logboek, een keer per host', async () => {
  const gezegd = []; const echt = console.warn;
  const vraag = poort => new Promise((klaar, stuk) => {
    const s = require('node:tls').connect({ host: '127.0.0.1', port: poort, servername: 'localhost', rejectUnauthorized: false, ...beleid.extern({}) }, () => {
      console.warn = (...a) => gezegd.push(a.join(' '));
      try { klaar(beleid.meldKlassiek('derde.voorbeeld.test', s)); } finally { console.warn = echt; s.destroy(); }
    });
    s.on('error', stuk);
  });
  await serveer(beleid.inkomend({}), vraag);
  assert.deepEqual(gezegd, [], 'hybride is geen melding waard');
  await serveer({ ecdhCurve: 'X25519' }, async poort => { await vraag(poort); await vraag(poort); });
  assert.equal(gezegd.length, 1, gezegd.join('\n'));
  assert.match(gezegd[0], /derde\.voorbeeld\.test koos TLSv1\.3 met een klassieke sleuteluitwisseling \(X25519\)/);
  // geen TLS of geen socket meer: niets te zeggen, en dus ook geen oordeel
  for (const s of [new (require('node:net').Socket)(), undefined]) assert.deepEqual(beleid.uitkomst(s), { protocol: null, groep: null, hybride: null });
});

/* EEN NODE ZONDER ML-KEM. Op deze machine staat er geen (alle drie dragen
   OpenSSL 3.5), dus wordt in een apart proces precies dat ene antwoord
   nagebootst dat zo'n Node geeft: createSecureContext werpt op een groep die hij
   niet kent. Dat is de meting waar kanHybride op rust; de rest is echt. */
const ZONDER_MLKEM = path.join(__dirname, 'lib', 'node-zonder-mlkem.cjs');
function inKind(code, env) {
  const r = spawnSync(process.execPath, ['--require', ZONDER_MLKEM, '-e', code],
    { cwd: path.join(__dirname, '..'), encoding: 'utf8', env: { PATH: process.env.PATH, ...env } });
  return { code: r.status, uit: r.stdout + r.stderr };
}

test('een Node zonder ML-KEM: nooit een stille terugval op een lijn die hybride moet zijn', () => {
  const B = "const b=require('./server/lib/tls-beleid');";
  const kan = inKind(B + 'console.log(b.kanHybride())', {});
  assert.equal(kan.uit.trim(), 'false', 'de nabootsing werkt');
  const intern = inKind(B + "b.intern('anker.voorbeeld.test')", {});
  assert.notEqual(intern.code, 0, 'intern gaf toch opties');
  assert.match(intern.uit, /kent de groep X25519MLKEM768 niet/);
  assert.notEqual(inKind(B + 'b.inkomend()', { RTG_TLS_BELEID: 'eis' }).code, 0, 'eis gaf toch opties');
  assert.notEqual(inKind(B + 'b.inkomend()', { NODE_ENV: 'production' }).code, 0, 'productie gaf toch opties');
  assert.equal(inKind(B + 'console.log(b.inkomend().ecdhCurve)', {}).uit.trim(), 'X25519:prime256v1:secp384r1');
  assert.equal(inKind(B + 'console.log(b.inkomend().ecdhCurve)', { NODE_ENV: 'production', RTG_TLS_BELEID: 'klassiek' }).uit.trim(),
    'X25519:prime256v1:secp384r1');
});

'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const proef = require('./lib/audit-rijen-fixture');
/* Waar een toets de bytes of de identiteitskaart van een pagina moet zien of
   beschadigen, gaat dat via de toetsdeur: zie ./lib/projectie-deur.js. */
const deur = require('./lib/projectie-deur');
function setup(t) {
  const p = proef(t); p.handeling(); p.api();
  let poll;
  t.mock.method(global, 'setInterval', fn => { poll = fn; return { unref() {} }; });
  const sqlite = require('../server/db/sqlite'); sqlite.startSqliteSync();
  const voorbereid = `const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
    const h=require('./server/lib/handelingsspoor')({db:p.db,save:p.save});
    const j=require('./server/kern/command/journaal').maakJournaal({db:p.db,save:p.save,crypto:require('crypto'),auditOpslag:p.save.audit.open('apiSpoor')});`;
  const bundel = n => `p.bijeen(()=>{p.db.data.ander.waarde=${n};p.save();h.noteer({pad:'/${n}',status:200});j.noteer({actor:'a',actie:'${n}'});});`;
  const schrijf = n => {
    const r = p.kind(voorbereid + bundel(n));
    assert.equal(r.status, 0, r.stderr);
  };
  const wachtendeSchrijver = async n => {
    const kind = spawn(process.execPath, ['-e', voorbereid + `
      process.once('message', async () => {
        try { await ${bundel(n)} process.exit(0); }
        catch(e) { console.error(e); process.exit(1); }
      });
      process.send('gereed');`], {
      cwd: path.join(__dirname, '..'), env: process.env,
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'], signal: t.signal
    });
    let fout = '';
    kind.stderr.on('data', b => { fout += b; });
    const klaar = new Promise((resolve, reject) => {
      kind.once('error', reject);
      kind.once('exit', (code, sein) => code === 0 ? resolve() :
        reject(new Error('auditwriter stopte: ' + (sein || code) + '\n' + fout)));
    });
    const stop = async () => {
      if (kind.exitCode === null && kind.signalCode === null) kind.kill();
      await klaar.catch(() => {});
    };
    try {
      const bericht = await Promise.race([once(kind, 'message'), klaar.then(() => {
        throw new Error('auditwriter stopte vóór zijn gereedmelding');
      })]);
      assert.equal(bericht[0], 'gereed');
      return { start: () => kind.send('schrijf'), klaar, stop };
    } catch (e) { await stop(); throw e; }
  };
  const proto = Object.getPrototypeOf(p.conn.prepare('SELECT 1'));
  return { ...p, sqlite, proto, poll: () => poll(), schrijf, wachtendeSchrijver };
}
function zelfde(data, n) {
  assert.equal(data.ander.waarde, n);
  assert.equal(data.handelingLog[0].pad, '/' + n);
  assert.equal(data.apiSpoor.commandJournaal.at(-1).actie, String(n));
}

test('KV en beide auditjournalen komen bij poll uit één snapshot ondanks een gelijktijdige externe bundel', t => {
  const p = setup(t); p.schrijf(2);
  const get = p.proto.get; let geraakt = false;
  t.mock.method(p.proto, 'get', function(...args) {
    const r = get.apply(this, args);
    if (!geraakt && args[0] === 'ander' && r?.val) { geraakt = true; p.schrijf(3); }
    return r;
  });
  p.poll(); assert.ok(geraakt); zelfde(p.db.data, 2);
  p.poll(); zelfde(p.db.data, 3);
});

test('initiële load houdt KV en audit coherent bij een tijdens de read gevraagde externe bundel', async t => {
  const p = setup(t); p.schrijf(2);
  const schrijver = await p.wachtendeSchrijver(3);
  try {
    const all = p.proto.all; let geraakt = false;
    t.mock.method(p.proto, 'all', function(...args) {
      const r = all.apply(this, args);
      if (!geraakt && r.some(x => x.key === 'ander')) { geraakt = true; schrijver.start(); }
      return r;
    });
    // Load houdt BEGIN IMMEDIATE vast. De writer mag daarom pas na deze
    // read committen; wachten op de child in de hook zou zichzelf blokkeren.
    const data = p.sqlite.loadSqlite(); assert.ok(geraakt); zelfde(data, 2);
    await schrijver.klaar;
    zelfde(data, 2); zelfde(p.sqlite.loadSqlite(), 3);
  } finally { await schrijver.stop(); }
});

test('een fout tijdens audit-read publiceert ook de eerder gelezen KV niet', t => {
  const p = setup(t); p.schrijf(2);
  const all = p.proto.all; let fail = true;
  const meldingen = []; t.mock.method(console, 'warn', (...args) => meldingen.push(args.join(' ')));
  t.mock.method(p.proto, 'all', function(...args) {
    if (fail && args[0] === 'apiSpoor' && args.length === 2) { fail = false; throw new Error('audit-read-fout'); }
    return all.apply(this, args);
  });
  p.poll(); assert.equal(p.db.data.ander.waarde, 1); assert.equal(p.db.data.handelingLog.length, 0);
  assert.equal(p.db.data.apiSpoor.commandJournaal.length, 0); assert.equal(meldingen.length, 1);
  p.poll(); zelfde(p.db.data, 2); assert.equal(meldingen.length, 1);
});

test('dezelfde standby-producers migreren niet, maar werken na promotie en reload zonder reconstructie', t => {
  const p = proef(t, { handelingLog: [{ pad: '/legacy' }] }); p.db.writable = false;
  const h = p.handeling(), a = p.api();
  assert.equal(h.lijst().totaal, 1); assert.equal(a.journaal.aantal(), 0);
  assert.equal(h.noteer({ pad: '/geweigerd' }), undefined);
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM audit_meta').get().n, 0);
  assert.equal(p.conn.prepare("SELECT COUNT(*) n FROM kv WHERE key IN ('handelingLog','apiSpoor')").get().n, 2);
  p.db.writable = true; p.db.data = require('../server/db/sqlite').loadSqlite();
  h.noteer({ pad: '/na-promotie', status: 200 }); a.journaal.noteer({ actor: 'a', actie: 'na-promotie' });
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM audit_meta').get().n, 2);
  assert.equal(p.lees('handelingLog')[0].pad, '/na-promotie');
  assert.deepEqual(p.lees('handelingLog')[1], { pad: '/legacy' });
  assert.equal(a.journaal.controleer().heel, true);
  p.db.writable = false; assert.equal(a.journaal.noteer({ actor: 'a', actie: 'na-demotie' }), undefined);
  assert.equal(p.lees('apiSpoor').commandJournaalTotaal, 1);
});

/* poort.view() leest eerst de lezing en valt alleen zonder journaal terug op
   bereid() (server/db/audit-poort.js): een poort die als standby begon,
   opent na promotie bij de eerste view() het journaal, zoals bij een noteer
   (mutant P-a van keurder groei ronde 1). */
test('een poort die als standby begon: na promotie opent de eerste view() het journaal', t => {
  const p = proef(t, { handelingLog: [{ pad: '/legacy' }] }); p.db.writable = false;
  const poort = p.save.audit.open('handelingLog');
  const telling = () => p.conn.prepare("SELECT COUNT(*) n FROM audit_meta WHERE naam='handelingLog'").get().n;
  assert.deepEqual([...poort.view()], [{ pad: '/legacy' }]);
  assert.equal(telling(), 0, 'standby migreert niet');
  p.db.writable = true; p.db.data = require('../server/db/sqlite').loadSqlite();
  assert.deepEqual([...poort.view()], [{ pad: '/legacy' }]);
  assert.equal(telling(), 1, 'de eerste view() na promotie opent het journaal');
  assert.deepEqual(p.lees('handelingLog'), [{ pad: '/legacy' }]);
});

test('lege bestaande opslag met audit-tabellen vereist herstel zonder publicatie', t => {
  const p = proef(t); p.conn.exec('DELETE FROM kv');
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM audit_meta').get().n, 0);
  assert.throws(() => require('../server/db/sqlite').loadSqlite(), { code: 'SQLITE_BRON_HERSTEL_NODIG' });
  assert.equal(p.db.data, null, 'de oude werkkopie blijft niet als toegelaten bron staan');
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM kv').get().n, 0);
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM audit_meta').get().n, 0);
});

test('begrotingsweigering van de auditpublicatie vindt vóór COMMIT plaats', t => {
  const p = proef(t, { handelingLog: Array.from({ length: 50002 }, (_, i) => ({ at: 'legacy', id: i })) });
  const begroting = require('../server/opzet/begroting');
  let actief = false;
  p.db.data = begroting.bewaak({ ...p.db.data }, { modus: 'weigeren', grens: 1, log() {}, handeling: { huidige: () => actief ? { pad: '/proef' } : null } });
  const h = p.handeling(); actief = true;
  assert.throws(() => h.noteer({ pad: '/nieuw', status: 200 }), /begroting/);
  assert.equal(p.lees('handelingLog').length, 50002);
  assert.equal(p.db.data.handelingLog.length, 50002);
  actief = false; h.noteer({ pad: '/nieuw', status: 200 });
  assert.equal(p.lees('handelingLog').length, 50000); assert.equal(p.lees('handelingLog')[0].pad, '/nieuw');
});

test('gepagineerde audit houdt uitgedeelde snapshots intact na append, wissing en cacheverdringing', t => {
  const legacy = Array.from({ length: 777 }, (_, i) => ({ pad: '/' + i, nested: { id: i } }));
  const p = proef(t, { handelingLog: legacy }); const h = p.handeling();
  const oud = p.db.data.handelingLog;
  const eerste = oud[0];
  assert.deepEqual(JSON.parse(JSON.stringify(oud)), legacy);
  assert.equal(oud.indexOf(eerste), 0, 'een uitgedeelde rij behoudt identiteit na volledige scan');
  assert.equal(Object.keys(oud).length, 777);
  assert.deepEqual(oud.filter(r => r.nested.id % 127 === 0).map(r => r.nested.id), [0, 127, 254, 381, 508, 635, 762]);
  const descriptor = Object.getOwnPropertyDescriptor(oud, '0');
  assert.deepEqual([descriptor.writable, descriptor.enumerable, descriptor.configurable], [false, true, true], 'een rij is als veld niet schrijfbaar');
  assert.throws(() => { descriptor.value.nested.id = 999; }, /alleen leesbaar/);
  assert.throws(() => { Object.getOwnPropertyDescriptor(oud[0], 'nested').value.id = 999; }, /alleen leesbaar/);
  h.noteer({ pad: '/nieuw', status: 200 });
  assert.equal(p.db.data.handelingLog.length, 778);
  assert.equal(p.db.data.handelingLog[1], eerste, 'append deelt dezelfde nog levende rij');
  assert.deepEqual(JSON.parse(JSON.stringify(oud)), legacy);
  p.db.data.handelingLog = []; p.save();
  assert.deepEqual(p.lees('handelingLog'), []);
  assert.deepEqual(JSON.parse(JSON.stringify(oud)), legacy);
  assert.equal(p.db.data.handelingLog.length, 0);
});

test('paginaopslag comprimeert werkelijk en decodeert slechts een begrensde leeswerkset', t => {
  const zlib = require('node:zlib'), inflate = zlib.inflateRawSync;
  let gelezen = 0;
  t.mock.method(zlib, 'inflateRawSync', (...args) => { gelezen++; return inflate(...args); });
  const binnen = deur.laad(), projectie = binnen(), bytesVan = p => binnen.proef.inhoud(p).bytes;
  const nieuw = Array.from({ length: 1024 }, (_, i) => ({ nr: i + 1,
    tekst: JSON.stringify({ nr: i + 1, pad: '/api/planning/state', methode: 'POST', status: 200, actor: 'synthetisch-' + i }) }));
  const snapshot = projectie.volgende(null, nieuw, 1), lijst = projectie.lijst(snapshot, false);
  assert.equal(Object.getOwnPropertyDescriptor(lijst, 'length').value, 1024);
  assert.equal(Reflect.ownKeys(lijst).length, 1025);
  for (let i = 0; i < snapshot.paginas.length; i++) {
    const tekst = '[' + nieuw.slice(i * 128, (i + 1) * 128).map(r => r.tekst).join(',') + ']';
    assert.deepEqual(bytesVan(snapshot.paginas[i]), zlib.deflateRawSync(tekst),
      'de compacte pagina bewaart exact dezelfde gecomprimeerde inhoud');
  }
  const payloadBytes = snapshot.paginas.reduce((n, p) => n + bytesVan(p).length, 0);
  const backingBytes = [...new Set(snapshot.paginas.map(p => bytesVan(p).buffer))]
    .reduce((n, b) => n + b.byteLength, 0);
  assert.equal(backingBytes, payloadBytes,
    'gesloten pagina\'s houden geen grote zlib-werkbuffer achter hun kleine payload vast');
  const bytes = backingBytes + snapshot.paginas.reduce((n, p) => n + p.nummers.length * 8, 0);
  assert.ok(bytes < Buffer.byteLength(JSON.stringify(nieuw)) / 2, 'werkelijk vastgehouden buffers en nummerindex meetellen');
  assert.equal(gelezen, 0, 'schrijven decodeert geen leespagina');
  for (let i = 0; i < 5; i++) assert.equal(lijst[i * 128].nr, i * 128 + 1);
  assert.equal(gelezen, 5);
  assert.equal(lijst[0].nr, 1); assert.equal(gelezen, 6, 'vijfde pagina verdringt de eerste');
  assert.equal(lijst[1].nr, 2); assert.equal(gelezen, 6, 'actieve pagina wordt hergebruikt');
  const later = projectie.volgende(snapshot, [{ nr: 1025, tekst: '{"nr":1025}' }], 130);
  assert.equal(projectie.lijst(later, false)[0].nr, 130);
  assert.equal(projectie.lijst(later, true)[0].nr, 1025);
  assert.equal(lijst[0].nr, 1, 'retentie verandert geen oude snapshot');
  assert.equal(projectie.lijst(projectie.volgende(later, [], null), false).length, 0);
  assert.deepEqual([...lijst], nieuw.map(r => JSON.parse(r.tekst)), 'ook de volledige oude snapshot blijft leesbaar');
  assert.equal(snapshot.paginas[0].bytes, undefined, 'de bytes staan niet op het pagina-object dat naar buiten gaat');
});

test('een door retentie kort blijvende staart houdt geen verdwenen referentiekeys vast', () => {
  const binnen = deur.laad(), p = binnen(), kaart = snap => binnen.proef.kaart(snap.staart); let s = null;
  for (let nr = 1; nr <= 300; nr++) {
    s = p.volgende(s, [{ nr, tekst: JSON.stringify({ nr }) }], Math.max(1, nr - 2));
    const lijst = p.lijst(s, false);
    assert.equal(lijst[lijst.length - 1].nr, nr);
    assert.deepEqual([...kaart(s).keys()], s.staart.nummers,
      'de actuele staart bewaart geen metadata van verwijderde rijen');
  }
  assert.equal(s.lengte, 3); assert.equal(kaart(s).size, 3);
  assert.deepEqual([...p.lijst(s, false)].map(r => r.nr), [298, 299, 300]);
});

test('staarttrim laat oude snapshots en reeds uitgedeelde rij-identiteit intact', () => {
  const binnen = deur.laad(), p = binnen(), kaart = snap => binnen.proef.kaart(snap.staart);
  const rij = nr => ({ nr, tekst: JSON.stringify({ nr, nested: { waarde: nr } }) });
  const oud = p.volgende(null, [rij(1), rij(2), rij(3)], 1);
  const oudeLijst = p.lijst(oud, false), verdwenen = oudeLijst[0], behouden = oudeLijst[1];
  let nieuw = p.volgende(oud, [rij(4)], 2);
  assert.notEqual(kaart(nieuw), kaart(oud), 'de oude snapshotkaart wordt niet opgeschoond');
  assert.equal(p.lijst(nieuw, false)[0], behouden);
  assert.deepEqual([...kaart(oud).keys()], [1, 2, 3]);
  for (let nr = 5; nr < 11; nr++) {
    nieuw = p.volgende(nieuw, [rij(nr)], nr - 2);
    assert.equal(p.lijst(nieuw, false).at(-1).nr, nr);
  }
  assert.equal(oudeLijst[0], verdwenen, 'cacheverdringing verandert de oude uitgedeelde rij niet');
  assert.equal(oudeLijst[1], behouden);
  assert.deepEqual([...oudeLijst].map(r => r.nr), [1, 2, 3]);
  assert.equal(kaart(nieuw).size, 3);
});

/* DE AFLEIDING PER RIJ (lijst[AFGELEID], server/db/audit-projectie.js). Een
   eigenaar rekent per rij iets uit -- de ketencontrole van het API-spoor een
   sha256 -- en de projectie onthoudt de uitkomst naast de pagina waar zij uit
   komt. Dat mag alleen omdat de tekst van een pagina nooit verandert EN een
   uitgedeelde rij uit de tekst van haar eigen pagina komt. De toetsen hieronder
   leggen vast wat daarvoor waar moet blijven: de afleiding volgt de lijst rij
   voor rij, iedere pagina wordt een keer uitgerekend, een andere inhoud is een
   ander pagina-object, `bereken` krijgt een verse rij, een worp onthoudt niets,
   `hoogstens` begrenst het werk per aanroep, de lijst deelt nooit de rij van
   een ander beeld uit, de afleiding geeft niets van de projectie uit handen,
   en een onthouden uitkomst telt alleen zolang de pagina dezelfde inhoud heeft. */
const { AFGELEID } = require('../server/db/audit-projectie');
const rijTekst = nr => ({ nr, tekst: JSON.stringify({ nr, pad: '/p/' + nr, diep: { n: nr } }) });
const reeks = (van, tot) => Array.from({ length: tot - van + 1 }, (_, i) => rijTekst(van + i));

test('afleiding volgt de lijst rij voor rij: na een toevoeging, na retentie midden in een pagina, en nieuwste-eerst', () => {
  const p = require('../server/db/audit-projectie')(), f = r => 'r' + r.nr;
  const zelfde = (snap, omgekeerd) => assert.deepEqual(p.lijst(snap, omgekeerd)[AFGELEID](f),
    [...p.lijst(snap, omgekeerd)].map(f));
  let s = p.volgende(null, reeks(1, 300), 1);
  zelfde(s, false); zelfde(s, true);
  s = p.volgende(s, reeks(301, 310), 1); zelfde(s, false);
  s = p.volgende(s, reeks(311, 400), 200); zelfde(s, false); zelfde(s, true);
  const na = p.lijst(s, false)[AFGELEID](f);
  assert.equal(na[0], 'r200', 'de rijen voor de retentiegrens tellen niet mee, ook al staan ze nog in de pagina');
  assert.equal(na.length, 201);
  assert.deepEqual(p.lijst(p.volgende(s, [], null), false)[AFGELEID](f), []);
});

test('iedere pagina wordt een keer uitgerekend; een toevoeging kost alleen de nieuwe staart, een andere functie alles', () => {
  const p = require('../server/db/audit-projectie')();
  let n = 0; const f = r => { n++; return r.nr; };
  let s = p.volgende(null, reeks(1, 300), 1);
  p.lijst(s, false)[AFGELEID](f); assert.equal(n, 300);
  p.lijst(s, false)[AFGELEID](f); p.lijst(s, true)[AFGELEID](f);
  assert.equal(n, 300, 'hetzelfde beeld kost geen rekenwerk meer, in welke richting ook');
  s = p.volgende(s, reeks(301, 301), 1); n = 0;
  assert.equal(p.lijst(s, false)[AFGELEID](f).at(-1), 301);
  assert.equal(n, 45, 'alleen de staart (44 oude rijen en de nieuwe) is een nieuw pagina-object');
  /* Het geheugen hangt aan de functie zelf: een andere functie rekent alles
     uit en krijgt haar EIGEN uitkomsten, nooit die van de eerste. */
  n = 0;
  assert.deepEqual(p.lijst(s, false)[AFGELEID](r => { n++; return 'g' + r.nr; }).slice(0, 2), ['g1', 'g2']);
  assert.equal(n, 301, 'een andere eigenaar deelt niets');
  n = 0; assert.deepEqual(p.lijst(s, false)[AFGELEID](f).slice(0, 2), [1, 2]);
  assert.equal(n, 0, 'en de eerste heeft het zijne nog');
});

test('een andere inhoud is een ander pagina-object: herbouwen en een voorlopig beeld erven geen afleiding van andere bytes', () => {
  const p = require('../server/db/audit-projectie')(), f = r => r.pad;
  const oud = p.volgende(null, reeks(1, 200), 1);
  assert.equal(p.lijst(oud, false)[AFGELEID](f)[4], '/p/5');
  const anders = reeks(1, 200); anders[4] = { nr: 5, tekst: JSON.stringify({ nr: 5, pad: '/vervalst' }) };
  const herbouwd = p.volgende(null, anders, 1); // zoals na een herschrijving: nieuw epoch, vanaf null
  assert.equal(p.lijst(herbouwd, false)[AFGELEID](f)[4], '/vervalst');
  assert.equal(p.lijst(oud, false)[AFGELEID](f)[4], '/p/5', 'het oude beeld houdt zijn eigen afleiding');
  /* Een voorlopige regel die wordt teruggedraaid, en daarna een ANDERE regel
     met hetzelfde nummer: beide bouwen op hetzelfde vastgelegde beeld. */
  const basis = p.volgende(null, reeks(1, 10), 1);
  p.lijst(basis, false)[AFGELEID](f);
  const voorlopig = p.volgende(basis, [{ nr: 11, tekst: '{"nr":11,"pad":"/teruggedraaid"}' }], 1);
  assert.equal(p.lijst(voorlopig, false)[AFGELEID](f).at(-1), '/teruggedraaid');
  const vast = p.volgende(basis, [{ nr: 11, tekst: '{"nr":11,"pad":"/vastgelegd"}' }], 1);
  assert.equal(p.lijst(vast, false)[AFGELEID](f).at(-1), '/vastgelegd');
});

test('bereken krijgt een verse rij: wat hij ermee doet raakt de leesprojectie niet', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 130), 1), false);
  const eerste = lijst[0], laatste = lijst[129]; // de gesloten pagina en de staart staan nu in de leeskopie
  lijst[AFGELEID](r => { r.pad = '/bedorven'; r.diep.n = -1; delete r.nr; return 1; });
  assert.deepEqual(eerste, { nr: 1, pad: '/p/1', diep: { n: 1 } });
  assert.deepEqual(laatste, { nr: 130, pad: '/p/130', diep: { n: 130 } });
  assert.deepEqual([...lijst].map(r => r.pad), reeks(1, 130).map(r => '/p/' + r.nr));
});

test('gooit bereken, dan is er van die pagina niets onthouden', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 140), 1), false);
  let n = 0, stuk = true;
  const f = r => { n++; if (stuk && r.nr === 135) throw new Error('stuk'); return r.nr; };
  assert.throws(() => lijst[AFGELEID](f), /stuk/);
  stuk = false; n = 0;
  assert.deepEqual(lijst[AFGELEID](f), reeks(1, 140).map(r => r.nr));
  assert.equal(n, 12, 'de gesloten pagina was af; de staart (129 tot en met 140) is helemaal opnieuw gedaan');
});

test('hoogstens begrenst het rekenwerk per aanroep en onthoudt wat gedaan is', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 600), 1), false); // vier gesloten pagina's en een staart van 88
  let n = 0; const f = r => { n++; return r.nr; };
  assert.equal(lijst[AFGELEID](f, 2), null); assert.equal(n, 256);
  assert.equal(lijst[AFGELEID](f, 2), null); assert.equal(n, 512);
  assert.deepEqual(lijst[AFGELEID](f, 2), reeks(1, 600).map(r => r.nr)); assert.equal(n, 600);
  assert.equal(lijst[AFGELEID](f, 0).length, 600, 'wat al klaar is, kost geen budget');
});

/* INVARIANT 2. Twee beelden die op hetzelfde vastgelegde beeld bouwen, kunnen
   onder hetzelfde rijnummer een andere regel dragen: de voorlopige regel van
   een bundel, en de regel die daarna werkelijk is vastgelegd. De
   identiteitskaart op rijnummer werd langs de hele staartlijn gedeeld, dus wie
   de voorlopige regel nog vasthield, kreeg hem ook uit het andere beeld. De
   rijen blijven hier bewust in handen: zo leeft de WeakRef die het lek droeg. */
test('de lijst deelt de rij van haar eigen pagina uit, ook als een ander beeld onder dat nummer iets anders droeg', () => {
  const p = require('../server/db/audit-projectie')(), f = r => r.pad;
  const regel = (nr, pad) => ({ nr, tekst: JSON.stringify({ nr, pad }) });
  const tien = letter => Array.from({ length: 10 }, (_, i) => regel(121 + i, '/' + letter + '/' + i));
  const paden = snap => [...p.lijst(snap, false)].map(f);
  const basis = p.volgende(null, reeks(1, 10), 1);
  const vooraf = p.lijst(basis, false)[3];
  const voorlopig = p.volgende(basis, [regel(11, '/teruggedraaid')], 1);
  const spook = p.lijst(voorlopig, false)[10];
  assert.equal(spook.pad, '/teruggedraaid');
  const vast = p.volgende(basis, [regel(11, '/vastgelegd')], 1);
  assert.equal(p.lijst(vast, false)[10].pad, '/vastgelegd', 'niet de regel die alleen in het andere beeld stond');
  assert.equal(p.lijst(voorlopig, false)[10], spook, 'het voorlopige beeld houdt zijn eigen rij');
  assert.equal(p.lijst(vast, false)[3], vooraf, 'wat voor de toevoeging is uitgedeeld, blijft dezelfde rij');
  assert.equal(p.lijst(voorlopig, false)[3], vooraf);
  /* Hetzelfde over de paginagrens: beide beelden sluiten een pagina van 128
     rijen waarvan de laatste acht verschillen, en houden twee rijen staart. */
  const kort = p.volgende(null, reeks(1, 120), 1);
  const a = p.volgende(kort, tien('a'), 1), vanA = [...p.lijst(a, false)];
  const b = p.volgende(kort, tien('b'), 1);
  assert.deepEqual(paden(b).slice(120), tien('b').map(r => JSON.parse(r.tekst).pad));
  assert.deepEqual(paden(a).slice(120), tien('a').map(r => JSON.parse(r.tekst).pad));
  const verder = p.volgende(b, [regel(131, '/b/10')], 1);
  assert.deepEqual(paden(verder).slice(120, 131).map(x => x.slice(0, 3)), Array(11).fill('/b/'));
  /* En daarmee zegt de afleiding (uit de tekst) hetzelfde als de lijst (wat de lezer krijgt). */
  for (const snap of [voorlopig, vast, a, b, verder]) assert.deepEqual(p.lijst(snap, false)[AFGELEID](f), paden(snap));
  assert.equal(vanA.length, 130); assert.equal(spook.nr, 11);
});

/* De eerste vorm gaf de aanroeper een eigen kaart mee en zette daar de
   pagina-objecten in: wie de lijst had, kon zo de bytes van een pagina
   vervangen zonder dat de onthouden controle het zag. Nu gaat er niets van de
   projectie mee naar buiten. */
test('de afleiding geeft niets van de projectie uit handen: geen pagina, geen leeskopie, geen geheugen van een ander', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false), uitgedeeld = new Set([...lijst]);
  const gekregen = [];
  const f = function (...args) { gekregen.push({ args, dit: this }); return args[0].nr; };
  lijst[AFGELEID](f);
  assert.equal(gekregen.length, 300);
  for (const g of gekregen) {
    assert.equal(g.args.length, 1, 'bereken krijgt de rij en verder niets');
    assert.equal(g.dit, undefined);
    assert.ok(!uitgedeeld.has(g.args[0]), 'en niet de rij die een lezer in handen heeft');
  }
  const gezien = [];
  const namaak = { get: (...a) => { gezien.push(a); }, set: (...a) => { gezien.push(a); }, has: (...a) => { gezien.push(a); return false; } };
  assert.throws(() => lijst[AFGELEID](namaak, r => r), /functie per rij/);
  assert.throws(() => p.lijst(p.volgende(null, [], 1), false)[AFGELEID](namaak), /functie per rij/, 'ook als er niets te rekenen valt');
  assert.deepEqual(gezien, [], 'een meegegeven kaart krijgt geen pagina-object aangereikt');
  /* Wat terugkomt is iedere keer een eigen rij, ook bij een beeld van een pagina. */
  const klein = p.lijst(p.volgende(null, reeks(1, 5), 1), false), g = r => r.nr;
  const uit = klein[AFGELEID](g); uit.length = 0; uit.push('bedorven');
  assert.deepEqual(klein[AFGELEID](g), [1, 2, 3, 4, 5]);
});

/* INVARIANT 1 WORDT NAGEREKEND, NIET GELOOFD. De oude ketencontrole las de
   bytes van iedere pagina bij iedere vraag; een pagina die in het geheugen was
   vervangen of beschadigd viel dus meteen op. Onthouden per pagina-object
   alleen zou dat kwijtraken. Naast iedere uitkomst staat daarom de sha256 van
   de inhoud. De toets grijpt hier via de toetsdeur in de inhoud van de
   pagina's; product-code kan dat niet, want een pagina draagt buiten de
   projectie alleen haar bevroren nummers. De afdruk blijft de verdediging
   tegen wat de deur hier nabootst: geheugen dat buiten iedere API om omvalt.
   Een gesloten pagina draagt ook de som van haar tekst: alleen andere bytes
   laten de lezer en de afleiding gooien; bytes en som samen (vervang()) zijn
   een samenhangend omgevallen inhoud, en die moet de afdruk zien. */
test('een onthouden uitkomst telt alleen zolang de inhoud van de pagina dezelfde afdruk geeft', () => {
  const binnen = deur.laad(), p = binnen(), inhoud = pg => binnen.proef.inhoud(pg);
  const s = p.volgende(null, reeks(1, 300), 1), lijst = p.lijst(s, false);
  let n = 0; const f = r => { n++; return r.pad; };
  assert.equal(lijst[AFGELEID](f)[4], '/p/5'); assert.equal(n, 300);
  n = 0; lijst[AFGELEID](f); assert.equal(n, 0, 'dezelfde inhoud: niets opnieuw gerekend');
  const anders = reeks(1, 128).map(r => r.tekst); anders[4] = JSON.stringify({ nr: 5, pad: '/in-ram-vervangen' });
  inhoud(s.paginas[0]).bytes = require('node:zlib').deflateRawSync('[' + anders.join(',') + ']');
  assert.throws(() => lijst[AFGELEID](f), /wijkt af van haar som/, 'andere bytes zonder hun som: de afleiding gooit');
  assert.throws(() => lijst[4], /wijkt af van haar som/, 'en de lezer krijgt een fout, geen andere rij');
  assert.equal(n, 0);
  deur.vervang(inhoud(s.paginas[0]), '[' + anders.join(',') + ']');
  assert.equal(lijst[AFGELEID](f)[4], '/in-ram-vervangen', 'de vervangen pagina is opnieuw gelezen');
  assert.equal(n, 128, 'en alleen die pagina');
  inhoud(s.paginas[1]).bytes.fill(0);
  assert.throws(() => lijst[AFGELEID](f), 'een beschadigde pagina laat de afleiding struikelen zoals de lijst zelf, in plaats van het oude antwoord te geven');
  const kort = p.volgende(null, reeks(1, 10), 1), korteLijst = p.lijst(kort, false);
  assert.equal(korteLijst[AFGELEID](f)[2], '/p/3');
  /* De staarttekst is bevroren. De deur legt er een onbevroren kopie met
     dezelfde inhoud onder: dezelfde inhoud is dezelfde afdruk, dus niets
     opnieuw gerekend. Verandert daarna een regel ter plekke in die kopie, dan
     telt dat: de afdruk gaat over de tekst en niet over het object. */
  const staart = inhoud(kort.staart);
  staart.tekst = [...staart.tekst];
  n = 0; assert.equal(korteLijst[AFGELEID](f)[2], '/p/3');
  assert.equal(n, 0, 'een kopie met dezelfde inhoud geeft dezelfde afdruk');
  staart.tekst[2] = JSON.stringify({ nr: 3, pad: '/in-ram-vervangen' });
  assert.equal(korteLijst[AFGELEID](f)[2], '/in-ram-vervangen', 'ook de staart telt mee in de afdruk');
  assert.equal(n, 10, 'en alleen de staart is opnieuw gerekend');
});

/* WAT DE PROJECTIE UIT HANDEN GEEFT, IS BEVROREN (tegenlezing van 17 december
   2026). auditMotor().snapshots() en een bundel geven het beeld mee. Via de
   identiteitskaart op de pagina (`refs`) pakte een andere module de ruwe rij
   die de lezer kreeg en veranderde haar; via `nummers` kreeg de lezer een rij
   twee keer; via `delen` en `lengte` sloeg de lezer een rij over; en via de
   bytes kon een pagina even vervalst en teruggezet worden, zodat de lezer de
   vervalste rij hield. De tekst bleef op het moment van de controle steeds
   gelijk, dus de onthouden controle keurde goed wat de oude, die de rijen van
   de lezer narekende, afkeurde. Al die wegen zijn hier dicht: een poging
   gooit, en daarna geven lijst en afleiding nog steeds hetzelfde. Sinds 18
   december 2026 draagt een beeld geen delen meer (zie DE DELEN BLIJVEN BINNEN
   hieronder): de pogingen via `delen` gaan nu over het beeld zelf en over
   zijn paginalijst, die de volgorde draagt. */
test('een pagina die de module uitgaat, draagt alleen bevroren nummers: geen rij, geen bytes, niets om te verleggen', () => {
  const p = require('../server/db/audit-projectie')(), f = r => r.pad;
  const s = p.volgende(null, reeks(1, 300), 1), lijst = p.lijst(s, false), omgekeerd = p.lijst(s, true);
  const voor = [...lijst].map(r => JSON.stringify(r)), vast = [lijst[5], lijst[200], lijst[299]];
  for (const o of [s, s.paginas, ...s.paginas, s.staart])
    assert.ok(Object.isFrozen(o), 'beeld, paginalijst en pagina zijn bevroren');
  assert.deepEqual(Reflect.ownKeys(s), ['paginas', 'staart', 'lengte'], 'een beeld draagt geen delen');
  for (const pg of [...s.paginas, s.staart]) {
    assert.deepEqual(Object.keys(pg), ['nummers'], 'een pagina draagt alleen haar nummers');
    assert.ok(Object.isFrozen(pg.nummers));
    assert.equal(pg.refs, undefined); assert.equal(pg.bytes, undefined); assert.equal(pg.tekst, undefined);
  }
  const pg = s.paginas[0];
  assert.throws(() => { pg.nummers[5] = pg.nummers[6]; }, TypeError, 'een nummer omleggen');
  assert.throws(() => { pg.nummers = Object.assign([...pg.nummers], { 5: pg.nummers[6] }); }, TypeError, 'of de hele rij nummers');
  assert.throws(() => { pg.refs = new Map(); }, TypeError, 'een eigen kaart ophangen');
  assert.throws(() => { pg.bytes = Buffer.alloc(8); }, TypeError, 'bytes ophangen');
  assert.throws(() => { s.staart.tekst = ['{"nr":1}']; }, TypeError, 'staarttekst ophangen');
  const nep = [{ pagina: s.paginas[1], begin: 1, vanaf: 0, einde: 127 }];
  assert.throws(() => { s.delen = nep; }, TypeError, 'een rij voor de lezer overslaan: het beeld neemt geen delen aan');
  assert.throws(() => Object.defineProperty(s, 'delen', { value: nep }), TypeError);
  assert.throws(() => Object.setPrototypeOf(s, { delen: nep }), TypeError, 'ook niet via een eigen prototype');
  assert.throws(() => { s.lengte -= 1; }, TypeError);
  assert.throws(() => { s.paginas.reverse(); }, TypeError, 'de volgorde van de pagina\'s omgooien');
  assert.throws(() => { s.paginas[0] = s.paginas[1]; }, TypeError);
  assert.throws(() => { s.staart = s.paginas[0]; }, TypeError);
  assert.throws(() => { s.paginas.push(s.paginas[0]); }, TypeError);
  assert.deepEqual([...lijst].map(r => JSON.stringify(r)), voor, 'de lezer krijgt nog wat er staat');
  assert.deepEqual([lijst[5], lijst[200], lijst[299]], vast, 'en dezelfde rijen');
  assert.deepEqual(lijst[AFGELEID](f), [...lijst].map(f), 'en de afleiding zegt hetzelfde als de lijst');
  assert.deepEqual(omgekeerd[AFGELEID](f), [...omgekeerd].map(f));
});

test('een andere projectie-instantie komt niet bij de inhoud of de rijen van deze', () => {
  const p = require('../server/db/audit-projectie')(), ander = require('../server/db/audit-projectie')();
  const s = p.volgende(null, reeks(1, 300), 1), lijst = p.lijst(s, false), vast = lijst[5];
  assert.throws(() => ander.lijst(s, false)[5], TypeError, 'de vorige vorm gaf hier via de gedeelde kaart de ruwe rij van de lezer');
  assert.throws(() => ander.lijst(s, false)[AFGELEID](r => r.nr), TypeError);
  assert.throws(() => ander.volgende(s, reeks(301, 301), 1), TypeError, 'en bouwt niet verder op haar staart');
  assert.throws(() => ander.vers(s.paginas[0]), TypeError);
  assert.equal(lijst[5], vast); assert.equal(vast.pad, '/p/6');
});

/* DE DELEN BLIJVEN BINNEN (18 december 2026). Een beeld droeg per pagina een
   bevroren deel ({ pagina, begin, vanaf, einde }); volgende() maakte en
   bevroor die bij iedere toevoeging voor iedere pagina opnieuw (391 bij
   50.000 regels). Nu draagt een beeld alleen paginas, staart en lengte. Een
   gesloten pagina heeft precies 128 rijen en retentie haalt alleen van de
   eerste pagina rijen af; van de delen blijft dus een getal over: waar het
   beeld in zijn eerste pagina begint. Dat staat in een WeakMap van de
   instantie. Wat hieronder vastligt:
     - het beeld heeft geen eigen veld voor de delen; beginVan geeft een
       getal, afdruk een tekst, vers verse rijen, volgende een bevroren beeld
       en lijst een lijst die naast haar rijen alleen length draagt;
     - een veld, getter of setter ERBIJ op Object.prototype of
       Array.prototype, voor iedere naam en iedere index uit de lijsten
       hieronder, wordt niet geroepen en verlegt geen rij: bouwen, groeien,
       sluiten, retentie, lezen, afleiden, de stukken en de bundel geven
       hetzelfde;
     - een beeld van een andere instantie en een nagemaakt beeld worden
       geweigerd door lijst, volgende, beginVan, de stukken en de bundel;
     - twee instanties door elkaar houden ieder hun eigen beelden;
     - bij iedere stap van een vol journaal kloppen lengte, begin en rijen. */
const stukkenMet = require('../server/db/audit-stukken'), vormen = require('../server/db/audit-vorm');
/* De bundel (server/db/audit-stage.js) los van de opslag: een projectie in
   stukken, een beeld van `rijen` in de cache, en stage() zoals
   ./audit-sqlite.js hem bouwt. */
function losseBundel(naam, rijen) {
  const kaal = require('../server/db/audit-projectie')(), projectie = stukkenMet(kaal);
  const { bereidResultaat } = require('../server/db/audit-publicatie');
  const beeld = projectie.volgende(null, rijen, rijen.length ? rijen[0].nr : null);
  // De lezing draagt haar beeld in de herkomst, zoals leesBinnen haar merkt.
  const waarde = projectie.merk(vormen.alleenLezen(vormen.pak(naam, projectie.lijst(beeld, vormen.eis(naam).omgekeerd), rijen.length, {})), beeld);
  const stage = require('../server/db/audit-stage')({ projectie, view: () => waarde,
    publiceerResultaat: (doel, w) => bereidResultaat(doel, w)() });
  const beeldVan = doos => projectie.van(doos.auditViews.get(naam))?.beeld;
  return { stage, kaal, projectie, beeld, waarde, beeldVan };
}
/* Alles wat de delen las: bouwen, groeien, een pagina sluiten, retentie in de
   eerste pagina en in de staart, een vol journaal dat schuift, lezen in beide
   richtingen, de afleiding, de stukken en de bundel. Geeft tekst terug, en
   bouwt die zonder push of indextoewijzing: een index-setter ERBIJ zou anders
   deze functie zelf vangen. `vast` hoort onder iedere haak gelijk te zijn;
   `afleiding` is onder een haak null (zij rekent dan niet). */
function delenloop() {
  const kaal = require('../server/db/audit-projectie')(), p = stukkenMet(kaal), f = r => r.nr;
  // Opgaven zonder prototype: een index ERBIJ op Object.prototype zou anders hier geroepen worden.
  const reeks = (van, tot) => Array.from({ __proto__: null, length: tot - van + 1 }, (_, i) => rijTekst(van + i));
  let vast = '', afleiding = '';
  const toon = s => {
    const heen = p.lijst(s, false), terug = p.lijst(s, true);
    const stukken = [heen, terug].map(l => stukkenMet.stukkenVan(l).map(st => [st.vanaf, st.einde, Boolean(st.sleutel), st.lees().map(f)]));
    vast += JSON.stringify([s.lengte, kaal.beginVan(s), s.paginas.length, s.staart ? s.staart.nummers.length : 0,
      Array.from({ __proto__: null, length: heen.length }, (_, i) => heen[i].nr), Array.from({ __proto__: null, length: terug.length }, (_, i) => terug[i].nr), [...heen].map(f), stukken]) + '|';
    afleiding += JSON.stringify([heen[AFGELEID](f), terug[AFGELEID](f)]) + '|';
  };
  let s = p.volgende(null, reeks(1, 300), 1); toon(s);   // twee pagina's en een staart
  s = p.volgende(s, reeks(301, 400), 200); toon(s);      // retentie midden in de eerste pagina, en een pagina sluit
  s = p.volgende(s, reeks(401, 401), 257); toon(s);      // de eerste pagina valt weg
  s = p.volgende(s, [], 399); toon(s);                   // alleen een korte staart
  s = p.volgende(s, [], null); toon(s);                  // leeg
  let t = null;                                          // vol op 300 regels: iedere toevoeging schuift
  for (let nr = 1; nr <= 440; nr++) { t = p.volgende(t, reeks(nr, nr), Math.max(1, nr - 299)); if (nr % 43 === 0) toon(t); }
  const b = losseBundel('apiSpoor', reeks(1, 260)), doos = {};   // de bundel: twee toevoegingen op een voorlopig beeld
  for (const pad of ['/a', '/b']) b.stage(doos, { type: 'append', naam: 'apiSpoor', maak: (top, n) => ({ nr: top.nr + 1, pad, n }), resultaat: {} });
  const na = doos.auditViews.get('apiSpoor').commandJournaal;
  vast += JSON.stringify([na.length, na[0].nr, na[259].nr, na[260].pad, na[261].pad, b.beeldVan(doos).lengte]);
  return { vast, afleiding };
}
const DEELNAMEN = ['delen', 'begin', 'vanaf', 'einde', 'pagina', 'paginas', 'staart', 'lengte', 'nummers', 'beginVan', 'eerste', 'alle'];
const DEELINDEXEN = ['0', '1', '2', '3', '4', '43', '44', '45', '70', '71', '72', '127', '128', '129', '255', '256', '299', '300', '391'];
const VALS = { delen: Object.freeze([Object.freeze({ pagina: null, begin: 1, vanaf: 0, einde: 1 })]), paginas: Object.freeze([]), nummers: Object.freeze([1]),
  pagina: Object.freeze({ nummers: Object.freeze([1]) }), staart: Object.freeze({ nummers: Object.freeze([1]) }), beginVan: () => 1 };

test('een beeld draagt geen delen: wat ervan over is staat binnen de instantie, en wat de projectie teruggeeft is niet te verleggen', () => {
  const p = require('../server/db/audit-projectie')();
  assert.deepEqual(Object.keys(p).sort(), ['afdruk', 'beginVan', 'lijst', 'vers', 'volgende'], 'de projectie geeft geen functie die delen uitdeelt');
  let s = p.volgende(null, reeks(1, 300), 1);
  assert.deepEqual(Reflect.ownKeys(s), ['paginas', 'staart', 'lengte']);
  assert.equal(p.beginVan(s), 0);
  s = p.volgende(s, reeks(301, 400), 200);
  assert.deepEqual(Reflect.ownKeys(s), ['paginas', 'staart', 'lengte'], 'ook met retentie midden in een pagina');
  assert.equal(Object.getPrototypeOf(s), Object.prototype);
  for (const k of ['delen', 'begin', 'vanaf', 'einde', 'pagina']) assert.equal(s[k], undefined, k);
  assert.equal(p.beginVan(s), 71, 'rij 200 staat op plek 71 van de pagina 129..256');
  assert.deepEqual([s.lengte, s.paginas.length, s.staart.nummers.length], [201, 2, 16]);
  for (const o of [s, s.paginas, ...s.paginas, s.staart, ...s.paginas.map(pg => pg.nummers), s.staart.nummers]) assert.ok(Object.isFrozen(o));
  for (const pg of [...s.paginas, s.staart]) assert.deepEqual(Reflect.ownKeys(pg), ['nummers']);
  // Wat de functies teruggeven: een getal, een tekst en verse rijen.
  const lijst = p.lijst(s, false), voor = [...lijst].map(r => JSON.stringify(r));
  assert.equal(typeof p.beginVan(s), 'number'); assert.equal(typeof p.afdruk(s.paginas[0]), 'string');
  const vers = p.vers(s.paginas[0]); vers[71].pad = '/verlegd'; vers.length = 0;
  assert.deepEqual([...lijst].map(r => JSON.stringify(r)), voor, 'een verse rij verleggen raakt de lijst niet');
  assert.equal(p.vers(s.paginas[0]).length, 128); assert.equal(p.beginVan(s), 71);
  // De lijst zelf draagt haar rijen en length, niets van het beeld.
  assert.deepEqual(Reflect.ownKeys(lijst).filter(k => !/^\d+$/.test(String(k))), ['length']);
  for (const k of ['delen', 'begin', 'paginas', 'staart', 'lengte']) assert.equal(lijst[k], undefined, k);
});

test('een veld, getter of setter ERBIJ voor een deelnaam of een index wordt door de projectie niet geroepen en verlegt geen rij', () => {
  const schoon = delenloop();
  assert.ok(schoon.vast.length > 20000 && !schoon.afleiding.includes('null'), 'zonder haak: alles gelezen en afgeleid');
  // Een leeg beeld heeft geen pagina om te rekenen: daar blijft het [].
  const nullen = schoon.afleiding.replace(/\[[^|]*\]/g, m => m === '[[],[]]' ? m : '[null,null]');
  for (const [protoNaam, proto] of [['Object.prototype', Object.prototype], ['Array.prototype', Array.prototype]]) {
    for (const k of [...DEELNAMEN, ...DEELINDEXEN]) {
      for (const soort of ['accessor', 'veld']) {
        const wie = protoNaam + '.' + k + ' als ' + soort, vals = Object.hasOwn(VALS, k) ? VALS[k] : 1;
        let geroepen = 0, uit;
        Object.defineProperty(proto, k, soort === 'veld' ? { configurable: true, writable: true, value: vals } : { configurable: true,
          get() { geroepen++; return vals; },
          set(v) { geroepen++; Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true }); } });
        try { uit = delenloop(); } finally { delete proto[k]; }
        assert.equal(geroepen, 0, wie + ': niet geroepen');
        assert.equal(uit.vast, schoon.vast, wie + ': dezelfde beelden, rijen, stukken en bundel');
        assert.equal(uit.afleiding, nullen, wie + ': de afleiding rekent niet onder een haak');
      }
    }
  }
  assert.equal(vormen.ongemoeid(), true);
  assert.deepEqual(delenloop(), schoon, 'en daarna weer alles, met de afleiding');
});

test('een beeld van een andere instantie of een nagemaakt beeld wordt niet aangenomen: lijst, volgende en beginVan weigeren, en de bundel leest het niet', () => {
  const P = require('../server/db/audit-projectie'), p = P(), ander = P(), weiger = { name: 'TypeError', message: 'Vreemd beeld.' };
  let s = p.volgende(null, reeks(1, 300), 1); s = p.volgende(s, reeks(301, 400), 200);
  const nrs = b => [...p.lijst(b, false)].map(r => r.nr), voor = nrs(s);
  const namaak = {
    'een kopie': { ...s },
    'een bevroren kopie': Object.freeze({ ...s }),
    'een rij korter': Object.freeze({ ...s, lengte: s.lengte - 1 }),
    'de pagina\'s omgekeerd': Object.freeze({ ...s, paginas: Object.freeze([...s.paginas].reverse()) }),
    'een pagina dubbel': Object.freeze({ ...s, paginas: Object.freeze([s.paginas[0], s.paginas[0]]) }),
    'zonder staart': Object.freeze({ ...s, staart: null }),
    'met eigen delen': Object.freeze({ ...s, delen: Object.freeze([Object.freeze({ pagina: s.paginas[1], begin: 1, vanaf: 0, einde: 127 })]) }),
    'een erfgenaam van het echte beeld': Object.create(s),
    'een Proxy om het echte beeld': new Proxy(s, {}),
    'een beeld van een andere instantie': ander.volgende(null, reeks(1, 300), 1)
  };
  for (const [naam, nep] of Object.entries(namaak)) {
    const pogingen = { lijst: () => p.lijst(nep, false), 'lijst nieuwste-eerst': () => p.lijst(nep, true), beginVan: () => p.beginVan(nep),
      volgende: () => p.volgende(nep, reeks(401, 401), 200), 'volgende zonder rijen': () => p.volgende(nep, [], 200),
      'de lijst in stukken': () => stukkenMet(p).lijst(nep, false) };
    for (const [wat, doe] of Object.entries(pogingen)) assert.throws(doe, weiger, naam + ': ' + wat);
    // Vanaf niets (minimum null) wordt het beeld niet gelezen: er komt een leeg beeld.
    assert.deepEqual(nrs(p.volgende(nep, reeks(1, 3), null)), [], naam + ': vanaf niets');
  }
  for (const doe of [() => ander.lijst(s, false), () => ander.beginVan(s), () => ander.volgende(s, reeks(401, 401), 200)])
    assert.throws(doe, weiger, 'en de andere instantie neemt het echte beeld niet aan');
  /* De bundel neemt zijn beeld niet uit de doos maar uit de herkomst van de
     voorlopige lezing die hij ziet (./audit-stukken.js, risico 3 van de
     rechter). Een nagemaakt of ander beeld op de doos, ook op de plek waar
     het vroeger stond (auditBeelden), wordt niet gelezen: iedere toevoeging
     landt op het echte beeld en de lezing is precies het model. Een
     voorlopige lezing van elders (zonder herkomst) geeft de volledige kopie,
     ook precies het model. Vroeger gooide de bundel hier en bleef het
     journaal geblokkeerd. */
  const b = losseBundel('apiSpoor', reeks(1, 300)), op = pad => ({ type: 'append', naam: 'apiSpoor', maak: top => ({ nr: top.nr + 1, pad }), resultaat: {} });
  const doos = {}; b.stage(doos, op('/echt'));
  const echt = b.beeldVan(doos), paden = () => [...doos.auditViews.get('apiSpoor').commandJournaal].map(r => r.pad), model = paden();
  let geraakt = 0;
  const spion = new Proxy(echt, { get(o, k) { geraakt++; return Reflect.get(o, k); }, getPrototypeOf() { geraakt++; return null; } });
  const nepen = [Object.freeze({ ...echt }), Object.freeze({ ...echt, lengte: 5 }), Object.create(echt), p.volgende(null, reeks(1, 301), 1), spion];
  for (const [k, nep] of nepen.entries()) {
    doos.auditBeelden = new Map([['apiSpoor', nep]]); doos.beeld = nep;
    b.stage(doos, op('/nep' + k)); model.push('/nep' + k);
    assert.deepEqual([doos.auditOps.length, paden()], [k + 2, model], 'nep ' + k + ': de toevoeging landt en de lezing is het model');
    assert.equal(b.beeldVan(doos).lengte, model.length, 'nep ' + k + ': op het echte beeld verder (de snelle weg)');
  }
  assert.equal(geraakt, 0, 'het beeld op de doos wordt niet gelezen');
  const vreemd = vormen.alleenLezen(vormen.pak('apiSpoor', [...doos.auditViews.get('apiSpoor').commandJournaal], model.length, {}));
  doos.auditViews.set('apiSpoor', vreemd); b.stage(doos, op('/kopie')); model.push('/kopie');
  assert.deepEqual([paden(), b.beeldVan(doos)], [model, undefined], 'een lezing zonder herkomst: de volledige kopie, en die heeft er ook geen');
  b.stage(doos, op('/weer')); model.push('/weer');
  assert.deepEqual([doos.auditOps.length, paden()], [nepen.length + 3, model]);
  // Het echte beeld is door geen van de pogingen aangeraakt en bouwt gewoon door.
  assert.deepEqual(nrs(s), voor); assert.equal(p.beginVan(s), 71);
  assert.deepEqual(nrs(p.volgende(s, reeks(401, 401), 201)), voor.slice(1).concat(401));
});

test('twee projecties door elkaar: ieder houdt zijn eigen beelden, zijn eigen begin en zijn eigen rijen', () => {
  const P = require('../server/db/audit-projectie'), a = P(), b = P(), weiger = { name: 'TypeError', message: 'Vreemd beeld.' };
  const anders = nr => ({ nr, tekst: JSON.stringify({ nr, pad: '/b/' + nr }) });
  let sa = null, sb = null;
  for (let nr = 1; nr <= 420; nr++) {
    sa = a.volgende(sa, [rijTekst(nr)], Math.max(1, nr - 199));   // a houdt 200 rijen
    sb = b.volgende(sb, [anders(nr)], Math.max(1, nr - 149));     // b houdt er 150, onder dezelfde nummers
    if (nr % 35) continue;
    const la = a.lijst(sa, false), lb = b.lijst(sb, true);
    assert.deepEqual([la.length, la[0].pad, la.at(-1).pad], [Math.min(nr, 200), '/p/' + Math.max(1, nr - 199), '/p/' + nr]);
    assert.deepEqual([lb.length, lb[0].pad, lb.at(-1).pad], [Math.min(nr, 150), '/b/' + nr, '/b/' + Math.max(1, nr - 149)]);
    for (const doe of [() => a.lijst(sb, false), () => b.lijst(sa, false), () => a.volgende(sb, [rijTekst(nr + 1)], 1), () => b.volgende(sa, [], 1),
      () => a.beginVan(sb), () => b.beginVan(sa)]) assert.throws(doe, weiger, 'bij ' + nr);
  }
  assert.deepEqual([a.beginVan(sa), b.beginVan(sb), sa.lengte, sb.lengte], [(420 - 200) % 128, (420 - 150) % 128, 200, 150]);
  assert.deepEqual([...a.lijst(sa, false)].map(r => r.pad), Array.from({ length: 200 }, (_, i) => '/p/' + (221 + i)));
  assert.deepEqual([...b.lijst(sb, false)].map(r => r.pad), Array.from({ length: 150 }, (_, i) => '/b/' + (271 + i)));
});

test('een vol journaal dat schuift: een gesloten pagina heeft precies 128 rijen, alleen de eerste pagina mist rijen, en lengte, begin en rijen kloppen bij iedere stap', () => {
  const p = require('../server/db/audit-projectie')(), HOUD = 300;
  let s = null;
  for (let nr = 1; nr <= 700; nr++) {
    const minimum = Math.max(1, nr - HOUD + 1), oud = s;
    s = p.volgende(oud, [rijTekst(nr)], minimum);
    assert.ok(s.paginas.every(pg => pg.nummers.length === 128), nr + ': een gesloten pagina heeft 128 rijen');
    assert.ok(s.staart ? s.staart.nummers.length < 128 : nr % 128 === 0, nr + ': de staart is korter');
    const eerste = s.paginas.length ? s.paginas[0] : s.staart, begin = p.beginVan(s);
    assert.equal(eerste.nummers[begin], minimum, nr + ': het beeld begint bij het minimum');
    assert.equal(s.lengte, nr - minimum + 1, nr + ': lengte');
    assert.equal(s.lengte, s.paginas.length * 128 + (s.staart ? s.staart.nummers.length : 0) - begin, nr + ': lengte, begin en pagina\'s passen op elkaar');
    const heen = p.lijst(s, false), terug = p.lijst(s, true);
    for (const i of [0, 1, 127 - begin, 128 - begin, 129 - begin, s.lengte >> 1, s.lengte - 2, s.lengte - 1]) {
      if (i < 0 || i >= s.lengte) continue;
      assert.equal(heen[i].nr, minimum + i, nr + ': plek ' + i + ' oudste eerst');
      assert.equal(terug[i].nr, nr - i, nr + ': plek ' + i + ' nieuwste eerst');
    }
    assert.equal(heen[s.lengte], undefined); assert.equal(terug[s.lengte], undefined);
    if (oud && nr % 97 === 0) assert.deepEqual([...p.lijst(oud, false)].map(r => r.nr), Array.from({ length: oud.lengte }, (_, i) => nr - oud.lengte + i), nr + ': het vorige beeld leest nog zijn eigen rijen');
  }
  assert.deepEqual([...p.lijst(s, false)].map(r => r.nr), Array.from({ length: HOUD }, (_, i) => 401 + i));
  assert.deepEqual(p.lijst(s, true)[AFGELEID](r => r.nr), Array.from({ length: HOUD }, (_, i) => 700 - i));
});

test('de bundel rekent het minimum van een voorlopig beeld met het begin uit de projectie: de retentie klopt bij iedere toevoeging', () => {
  const naam = 'apiSpoor', max = vormen.eis(naam).max;
  // De nummers beginnen niet bij 1, en het journaal raakt na drie toevoegingen vol.
  const b = losseBundel(naam, Array.from({ length: max - 3 }, (_, i) => ({ nr: i + 11, tekst: JSON.stringify({ n: i + 11 }) }))), doos = {};
  for (let k = 1; k <= 300; k++) {
    const uit = b.stage(doos, { type: 'append', naam, maak: (top, n) => ({ n: top.n + 1, totaal: n }), resultaat: {} });
    const lijst = doos.auditViews.get(naam).commandJournaal, beeld = b.beeldVan(doos);
    const laatste = max + 7 + k, eerste = Math.max(11, laatste - max + 1);
    assert.deepEqual([uit.n, uit.totaal, lijst.length, lijst[0].n, lijst.at(-1).n, beeld.lengte],
      [laatste, max - 4 + k, Math.min(max, max - 3 + k), eerste, laatste, Math.min(max, max - 3 + k)], 'toevoeging ' + k);
    const eerstePagina = beeld.paginas[0];
    assert.equal(eerstePagina.nummers[b.kaal.beginVan(beeld)], eerste, 'toevoeging ' + k + ': het voorlopige beeld begint bij de oudste rij die blijft');
  }
  assert.equal(b.kaal.beginVan(b.beeldVan(doos)), (300 - 3) % 128, 'het begin liep door een paginagrens');
  // Een klein journaal: het minimum komt uit de staart.
  const klein = losseBundel(naam, reeks(21, 30)), d2 = {};
  for (let k = 1; k <= 3; k++) klein.stage(d2, { type: 'append', naam, maak: top => ({ nr: top.nr + 1 }), resultaat: {} });
  assert.deepEqual(d2.auditViews.get(naam).commandJournaal.map(r => r.nr), Array.from({ length: 13 }, (_, i) => 21 + i));
  // Een leeg journaal: de eerste rij is haar eigen minimum.
  const leeg = losseBundel(naam, []), d3 = {};
  leeg.stage(d3, { type: 'append', naam, maak: (top, n) => ({ eerste: top === null, n }), resultaat: {} });
  assert.deepEqual([...d3.auditViews.get(naam).commandJournaal], [{ eerste: true, n: 0 }]);
});

/* EEN GESLOTEN PAGINA TELT 128 RIJEN (risico 2 van de rechter, 18 december
   2026). lees() in de projectie rekent een plek uit met precies 128 rijen per
   gesloten pagina en rijen onder het minimum alleen in de eerste pagina. De
   stukken (server/db/audit-stukken.js), waardoor de opslag en de bundel de
   projectie zien, rekenen dat na bij ieder beeld dat zij maken, en gooien als
   het niet klopt. Een kortere pagina laten ontstaan kan alleen door een
   ingebouwde te VERVANGEN (hier splice, alleen tijdens die ene aanroep), en dat
   valt buiten het dreigingsmodel; de toets laat zien dat de kale projectie dan
   een andere rij uitdeelt en dat de stukken in plaats daarvan gooien. */
test('een gesloten pagina die korter is dan 128 rijen, rijen die niet oplopen, of rijen onder het minimum voorbij de eerste pagina: volgende gooit, en de bundel krijgt geen beeld', () => {
  const P = require('../server/db/audit-projectie'), mis = /Auditbeeld klopt niet met OMVANG of het minimum/;
  const splice = Array.prototype.splice;
  const kort = doe => {
    Array.prototype.splice = function(...a) { const r = splice.apply(this, a); if (a[0] === 0 && a[1] === 128) r.length = 127; return r; };
    try { return doe(); } finally { Array.prototype.splice = splice; }
  };
  const nrs = (q, b) => [...q.lijst(b, false)].map(r => r?.nr);
  // De kale projectie zonder de controle: de plek na de korte pagina wijst naar een andere rij.
  const kaal = P(), fout = kort(() => kaal.volgende(null, reeks(1, 300), 1));
  assert.deepEqual([fout.paginas.map(pg => pg.nummers.length), kaal.lijst(fout, false)[127]?.nr], [[127, 127], undefined], 'zo zou de lezer het zien');
  const p = stukkenMet(P());
  assert.throws(() => kort(() => p.volgende(null, reeks(1, 300), 1)), mis, 'een korte pagina bij het opbouwen');
  let s = p.volgende(null, reeks(1, 127), 1);
  assert.throws(() => kort(() => p.volgende(s, reeks(128, 128), 1)), mis, 'een korte pagina die bij een toevoeging sluit');
  s = p.volgende(s, reeks(128, 128), 1);
  assert.deepEqual([s.paginas.length, s.staart, nrs(p, s)], [1, null, Array.from({ length: 128 }, (_, i) => i + 1)], 'zonder de vervanging sluit zij gewoon');
  // Rijen die niet na de laatste van het oude beeld oplopen.
  for (const nieuw of [reeks(128, 128), reeks(100, 100), [rijTekst(130), rijTekst(129)]])
    assert.throws(() => p.volgende(s, nieuw, 1), mis, 'nummers ' + nieuw.map(r => r.nr));
  assert.throws(() => p.volgende(null, [rijTekst(2), rijTekst(1)], 1), mis, 'ook in een nieuw beeld');
  assert.throws(() => p.volgende(p.volgende(null, reeks(1, 5), 1), reeks(5, 5), 1), mis, 'en in de staart');
  assert.throws(() => p.volgende(p.volgende(null, reeks(1, 256), 1), reeks(200, 200), 1), mis, 'en na twee pagina\'s zonder staart');
  // Vanaf niets (minimum null) telt het oude beeld niet: een leeg beeld, ook als de rijen niet na het oude oplopen.
  assert.equal(p.volgende(s, reeks(1, 3), null).lengte, 0, 'vanaf niets');
  // Rijen onder het minimum voorbij de eerste pagina: de kale projectie telt verkeerd.
  const telt = kaal.volgende(null, reeks(1, 300), 150);
  assert.notEqual(telt.lengte, 151, 'zo zou de lezer de lengte zien');
  assert.throws(() => p.volgende(null, reeks(1, 300), 150), mis, 'de tweede pagina begint onder het minimum');
  assert.throws(() => p.volgende(null, reeks(1, 140), 135), mis, 'de staart achter de enige pagina begint onder het minimum');
  assert.equal(p.volgende(null, reeks(1, 300), 100).lengte, 201, 'een deel van de eerste pagina mag');
  // Mist de eerste pagina al haar rijen, dan leest de lijst nog goed (zoals de kop van de stukken zegt).
  assert.deepEqual(nrs(p, p.volgende(null, reeks(1, 256), 129)), Array.from({ length: 128 }, (_, i) => 129 + i), 'de eerste pagina helemaal onder het minimum');
  assert.deepEqual(nrs(p, p.volgende(null, reeks(1, 140), 129)), Array.from({ length: 12 }, (_, i) => 129 + i), 'en met alleen een staart erachter');
  // Een tweede pagina die onder het minimum begint (van de kale projectie, door elkaar).
  const kaal2 = P(), p2 = stukkenMet(kaal2), wanorde = [...reeks(1, 128), rijTekst(50), ...reeks(130, 256)];
  const oud = kaal2.volgende(null, wanorde, 1);
  assert.throws(() => p2.volgende(oud, [], 100), mis, 'de tweede pagina begint onder het minimum');
  assert.throws(() => p2.volgende(oud, reeks(300, 300), 100), mis, 'ook met een rij erbij');
  // De bundel: gooit de toevoeging, dan krijgt de doos geen op, geen lezing en geen beeld.
  const op = pad => ({ type: 'append', naam: 'apiSpoor', maak: top => ({ nr: top.nr + 1, pad }), resultaat: {} });
  const b = losseBundel('apiSpoor', reeks(1, 127)), doos = {};
  assert.throws(() => kort(() => b.stage(doos, op('/kort'))), mis);
  assert.deepEqual([doos.auditOps.length, doos.auditViews.size, b.beeldVan(doos)], [0, 0, undefined], 'de bundel houdt niets vast');
  b.stage(doos, op('/heel'));
  assert.deepEqual([b.beeldVan(doos).paginas.length, doos.auditViews.get('apiSpoor').commandJournaal.length, doos.auditViews.get('apiSpoor').commandJournaal[127].pad], [1, 128, '/heel']);
});

/* HET BEGIN STAAT ZWAK. Waar een beeld in zijn eerste pagina begint, onthoudt
   de projectie in een WeakMap: een beeld dat niemand meer vasthoudt, houdt zij
   niet vast. Met een gewone Map bleef bij iedere toevoeging het beeld met zijn
   staart, tekst en rijkaart voor altijd in RAM. In een eigen proces met
   --expose-gc, zodat deze toets geen vlag van de rest verandert. */
test('een beeld dat niemand meer vasthoudt, houdt de projectie niet vast', () => {
  const bron = `const p = require('./server/db/audit-projectie')(), ruim = globalThis.gc;
    const rij = nr => ({ nr, tekst: JSON.stringify({ nr }) });
    let s = p.volgende(null, Array.from({ length: 300 }, (_, i) => rij(i + 1)), 1);
    const refs = [];
    for (let nr = 301; nr <= 340; nr++) { refs.push(new WeakRef(s)); s = p.volgende(s, [rij(nr)], nr - 299); }
    setImmediate(() => { ruim(); setImmediate(() => { ruim();
      console.log(JSON.stringify([refs.filter(r => r.deref()).length, p.lijst(s, false).length, p.beginVan(s)])); }); });`;
  const r = require('node:child_process').spawnSync(process.execPath, ['--expose-gc', '-e', bron],
    { cwd: require('node:path').join(__dirname, '..'), env: { ...process.env, NODE_ENV: 'test' }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout), [0, 300, 40], 'geen van de veertig oude beelden leeft nog; het laatste leest gewoon');
});

test('wat de afleiding onthoudt, is bevroren: wie de functie heeft, kan het geheugen lezen maar niet bijstellen', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 200), 1), false);
  const vat = r => ({ nr: r.nr, klopt: r.pad === '/p/' + r.nr });
  const uit = lijst[AFGELEID](vat);
  assert.ok(uit.every(v => Object.isFrozen(v)));
  assert.throws(() => { uit[5].klopt = false; }, TypeError);
  assert.throws(() => { uit[150].nr = 1; }, TypeError, 'ook in de staart');
  assert.deepEqual(lijst[AFGELEID](vat), [...lijst].map(vat), 'het onthouden antwoord is nog het nagerekende');
});

/* WAT CODE IN HET PROCES AAN EEN PROTOTYPE HANGT OF EVEN OMZET (aanval op de
   vorige herstelronde, december 2026). Drie wegen liepen nog om de bevroren
   pagina heen. Een getter `refs` op Object.prototype, terwijl een beeld werd
   gemaakt, gaf de nieuwe pagina's de rijkaart van de aanvaller: die kreeg
   iedere uitgedeelde rij in handen en kon de lezer een eigen object laten
   zien, terwijl de afleiding uit de tekst iets anders zei. Een getter `bytes`
   kreeg de inhoud van de staart en kon de tekst verwisselen. En een even
   omgezette Array.prototype.map zag bij een koude lezing de rijen die de lijst
   uitdeelt (probe lek8). Nu gaat de rijkaart als argument mee, heeft de inhoud
   geen prototype en loopt het uitdeelpad met een gewone lus. */
test('een getter op Object.prototype of een omgezette Array.prototype.map komt niet bij rijkaart, inhoud of uitgedeelde rij', () => {
  const p = require('../server/db/audit-projectie')(), f = r => r.pad;
  const met = (naam, get, doe) => {
    Object.defineProperty(Object.prototype, naam, { configurable: true, get });
    try { return doe(); } finally { delete Object.prototype[naam]; }
  };
  /* 1. Een vreemde rijkaart. */
  const vreemd = new Map();
  const s = met('refs', () => vreemd, () => p.volgende(null, reeks(1, 300), 1));
  const lijst = p.lijst(s, false), alle = [...lijst];
  assert.equal(vreemd.size, 0, 'de vreemde kaart kent geen enkele uitgedeelde rij');
  assert.deepEqual(lijst[AFGELEID](f), alle.map(f), 'en de lezer krijgt wat de afleiding narekent');
  assert.deepEqual(alle.map(r => r.nr), reeks(1, 300).map(r => r.nr));
  /* 2. De inhoud van de staart. */
  const kort = p.volgende(null, reeks(1, 10), 1), korteLijst = p.lijst(kort, false), gezien = [];
  met('bytes', function () { gezien.push(this); return undefined; }, () => korteLijst[AFGELEID](f));
  assert.deepEqual(gezien.filter(o => o && typeof o === 'object' && Object.hasOwn(o, 'tekst')), [], 'de getter ziet de staarttekst niet');
  /* 3. Een koude lezing en een koude afleiding onder een omgezette map. Een
     rij die al vastgehouden wordt, komt bij een koude lezing uit de rijkaart
     en niet uit wat de map teruggaf; daarom leest de toets ook rijen van een
     beeld waar in deze toets nog niemand iets uit las, in een gesloten pagina
     en in de staart (die laatste ving de vorige vorm van deel 3 niet). */
  const groot = p.lijst(p.volgende(null, reeks(1, 700), 1), false), vast = [groot[5], groot[300], groot[650]];
  // een nieuw beeld vanaf niets leegt de leeskopie: de volgende lezing is koud
  const onbekend = p.lijst(p.volgende(null, reeks(1, 700), 1), false);
  const echt = Array.prototype.map, buit = new Set();
  Array.prototype.map = function (...a) {
    const uit = echt.apply(this, a);
    for (let i = 0; i < this.length; i++) buit.add(this[i]);
    for (let i = 0; i < uit.length; i++) buit.add(uit[i]);
    return uit;
  };
  let opnieuw, nooitGelezen;
  try {
    opnieuw = [groot[5], groot[300], groot[650]]; groot[AFGELEID](r => r.nr);
    nooitGelezen = [onbekend[200], onbekend[650]];
  } finally { Array.prototype.map = echt; }
  assert.deepEqual(opnieuw, vast, 'de koude lezing gaf dezelfde rijen terug');
  assert.deepEqual(vast.filter(r => buit.has(r)), [], 'en de omgezette map heeft er geen gezien');
  assert.deepEqual(nooitGelezen.map(r => r.nr), [201, 651]);
  assert.deepEqual(nooitGelezen.filter(r => buit.has(r)), [], 'ook geen rij die nog niemand las, in een gesloten pagina of in de staart');
});

/* BIJ HET LADEN GEBONDEN, EN GEEN ARRAYMETHODE OP DE RIJEN (mutanten van de
   aanval op de vorige herstelronde, december 2026). Wie JSON.parse,
   crypto.hash, Object.freeze of Array.prototype.map even omzet terwijl een
   koude pagina wordt gelezen en nagerekend, wordt door de projectie niet
   aangeroepen: zij kreeg ze bij het laden, en uitdeelpad en afleiding lopen
   een lus. Een setter `_options` op Object.prototype (createHash zette die
   op ieder hashobject, probe hash-options) ziet de lezing niet: de afdruk is
   een enkele aanroep van de gebonden hash. De afleiding rekent met zo'n
   setter niet (een haak erbij: ongemoeid() is onwaar) en roept hem dus ook
   niet aan. */
test('een even omgezette JSON.parse, crypto.hash, Object.freeze of Array.prototype.map raakt koude lezing en afleiding niet', () => {
  const p = require('../server/db/audit-projectie')(), crypto = require('node:crypto'), f = r => ({ pad: r.pad });
  const lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false);
  const echt = [[JSON, 'parse'], [crypto, 'hash'], [Object, 'freeze'], [Array.prototype, 'map']].map(([o, k]) => [o, k, o[k]]);
  const geroepen = [], opties = [];
  for (const [o, k, fn] of echt) o[k] = function (...a) { geroepen.push(k); return fn.apply(this, a); };
  Object.defineProperty(Object.prototype, '_options', { configurable: true, set(v) {
    opties.push(this); Object.defineProperty(this, '_options', { value: v, writable: true, configurable: true });
  } });
  let rijen, geweigerd, uitkomst;
  try {
    rijen = [lijst[6], lijst[200], lijst[280]]; geweigerd = lijst[AFGELEID](f);
    delete Object.prototype._options; uitkomst = lijst[AFGELEID](f);
  } finally {
    for (const [o, k, fn] of echt) o[k] = fn;
    delete Object.prototype._options;
  }
  assert.deepEqual(geroepen, [], 'de projectie riep geen van de vier aan, ook niet in de staart');
  assert.equal(opties.length, 0, 'en maakte geen hashobject');
  assert.deepEqual(rijen.map(r => r.pad), ['/p/7', '/p/201', '/p/281']);
  assert.equal(geweigerd, null, 'met een setter erbij op Object.prototype rekent de afleiding niet');
  assert.deepEqual(uitkomst, [...lijst].map(f), 'zonder die setter, met de vier nog omgezet, wel');
  assert.ok(uitkomst.every(v => Object.isFrozen(v)), 'de uitkomst is bevroren');
});

/* EEN HAAK DIE ERBIJ HANGT TERWIJL EEN PAGINA VOOR HET EERST WORDT
   NAGEREKEND (aanval op de vierde herstelronde, december 2026, probe tojson).
   Een toJSON op Object.prototype, alleen tijdens de eerste controle van het
   API-spoor, liet de onthouden controle daarna "gewijzigd" blijven zeggen,
   terwijl de oude controle weer heel zei. afgeleid() onthoudt nu alleen als
   Object.prototype en Array.prototype voor EN na het rekenen hun stand bij het
   laden hebben (ongemoeid() in server/db/audit-vorm.js). Vier gevallen: een
   haak op elk van beide die het hele rekenwerk blijft hangen, een die bereken
   zelf halverwege ophangt (die ziet alleen de controle erna), en een die
   zichzelf bij de eerste aanroep weghaalt. Hangt de haak er al bij de
   aanroep, dan rekent de afleiding niet: null, en de aanroeper rekent zelf
   (ronde 6: ook geen haak die tijdens die aanroep wordt aangeroepen). Hangt
   hij pas halverwege, dan geldt de uitkomst voor die aanroep. Daarna is
   niets onthouden. */
test('een haak die tijdens het narekenen aan Object.prototype of Array.prototype hangt, laat geen uitkomst onthouden', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false);
  const zuiver = r => JSON.stringify({ pad: r.pad, nrs: [r.nr] }), verwacht = [...lijst].map(zuiver);
  const haak = (proto, eenmalig) => Object.defineProperty(proto, 'toJSON', { configurable: true, writable: true,
    value() { if (eenmalig) delete proto.toJSON; return 'x'; } });
  const gevallen = [['op Object.prototype', () => haak(Object.prototype)], ['op Array.prototype', () => haak(Array.prototype)],
    ['halverwege door bereken opgehangen', null], ['eenmalig, haalt zichzelf weg', () => haak(Object.prototype, true)]];
  for (const [naam, zet] of gevallen) {
    let ophangen = !zet;
    const f = r => { if (ophangen && r.nr === 3) { ophangen = false; haak(Object.prototype); } return zuiver(r); };
    let tijdens;
    try { if (zet) zet(); tijdens = lijst[AFGELEID](f); } finally { delete Object.prototype.toJSON; delete Array.prototype.toJSON; }
    if (zet) assert.equal(tijdens, null, naam + ': de afleiding rekent niet');
    else assert.ok(tijdens && JSON.stringify(tijdens) !== JSON.stringify(verwacht), naam + ': de haak raakte de uitkomst van die aanroep');
    assert.deepEqual(lijst[AFGELEID](f), verwacht, naam + ': en daarna is die niet onthouden');
  }
});

/* ZLIB IS NIET GEBONDEN (aanval op de vorige herstelronde, december 2026,
   probes zlib-onerror, zlib-index2 en lek10). inflateRawSync en
   deflateRawSync zetten handle.onerror op een vers zlib-handvat en duwen hun
   uitvoer in een array. Een setter `onerror` op Object.prototype kreeg zo het
   handvat en, met een eigen writeSync, de opgeslagen bytes en de uitgepakte
   tekst; een index-setter op Array.prototype kreeg een stuk van die tekst. Wie
   zo de tekst van een gesloten pagina verwisselde, liet de lezer een
   vervalste rij zien terwijl de onthouden afleiding de echte goedkeurde. Nu
   draagt een gesloten pagina de som van haar tekst en gooit vers() bij een
   andere uitkomst, en bij het uitpakken krijgt het handvat een kopie van de
   bytes: wat het daarin schrijft, raakt de pagina niet.

   De ronde daarna (probes toprim2, lek13 en persbytes) ging via dezelfde
   setter naar de gedeelde werkbuffer van zlib. Een eigen `copy` daarop krijgt
   de buffer die inflateRawSync of deflateRawSync TERUGGEEFT. Bij het
   uitpakken hing hij er een toString en Symbol.toPrimitive aan: de som liep
   over de echte bytes en parse las een vervalsing (deel 4). Bij het persen
   hing hij er een eigen `copy` aan, en pagina() kopieerde daarmee de
   OPGESLAGEN bytes (deel 5). De herstelling van ronde 5 nam som en parse over
   `'' + buffer`, en dat vroeg Symbol.toPrimitive via Object.prototype op
   (ronde 6, probes surrogaat en surrogaat-echt): zie de toets hieronder.
   Nu decodeert vers() met een TextDecoder die bij het laden is gemaakt: die
   leest de bytes zelf, zoekt op de buffer niets op en geeft altijd een goed
   gevormde string. Deel 4 krijgt zo de echte rij. pagina() kopieert zonder
   een methode op die buffer op te zoeken. Wie zo bij persen of uitpakken
   komt, ziet nog de tekst en een kopie van de bytes: zie WAAR DE GRENS LIGT
   in de projectie. */
test('wie zlib tijdens uitpakken of persen bijstuurt, laat de lezer een fout zien en nooit een andere rij', () => {
  const p = require('../server/db/audit-projectie')(), f = r => r.pad;
  const uitkomst = fn => { try { return { uit: fn() }; } catch (e) { return { fout: e.message }; } };
  const vervals = buf => { let n = 0; for (let i = buf.indexOf('"/p/'); i >= 0; i = buf.indexOf('"/p/', i + 1)) { buf.write('"/X/', i, 'latin1'); n++; } return n; };
  const viaHandvat = (doe, voor, na) => {
    let gedaan = 0;
    Object.defineProperty(Object.prototype, 'onerror', { configurable: true, set(v) {
      const handvat = this, writeSync = handvat.writeSync;
      Object.defineProperty(handvat, 'onerror', { value: v, writable: true, configurable: true });
      Object.defineProperty(handvat, 'writeSync', { configurable: true, value(flush, invoer, ...rest) {
        gedaan += voor(invoer);
        const r = writeSync.call(handvat, flush, invoer, ...rest);
        gedaan += na(invoer, rest[2]); // rest: in_off, in_len, out, out_off, out_len
        return r;
      } });
    } });
    try { return [doe(), gedaan]; } finally { delete Object.prototype.onerror; }
  };
  /* 1. Uitpakken: het handvat vervalst de uitvoer en schrijft daarna in zijn invoer. */
  const lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false), eerst = lijst[AFGELEID](f);
  p.volgende(null, reeks(1, 2), 1); // een nieuw beeld vanaf niets leegt de leeskopie: de volgende lezing is koud
  const [een, gezien] = viaHandvat(() => uitkomst(() => lijst[6].pad), () => 0, (invoer, uit) => { invoer.fill(0); return vervals(uit); });
  assert.ok(gezien > 0, 'de aanval liep: het handvat zag de rijen en verving ze');
  assert.match(String(een.fout), /wijkt af van haar som/, 'de lezer krijgt een fout en geen vervalste rij');
  assert.equal(lijst[6].pad, '/p/7', 'het handvat schreef in een kopie: de pagina leest daarna gewoon');
  assert.deepEqual(lijst[AFGELEID](f), eerst);
  /* 2. Uitpakken: een index-setter op Array.prototype ziet een stuk van een grote pagina. */
  const vul = 'x'.repeat(250), dik = Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify({ nr: i + 1, pad: '/p/' + (i + 1), vul }) }));
  const groot = p.lijst(p.volgende(null, dik, 1), false), grootEerst = groot[AFGELEID](f);
  p.volgende(null, reeks(1, 2), 1);
  let stukken = 0;
  const KEYS = ['1', '2', '3', '4'];
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; },
    set(v) { if (Buffer.isBuffer(v)) stukken += vervals(v); Object.defineProperty(this, k, { value: v, writable: true, enumerable: true, configurable: true }); } });
  let twee;
  try { twee = uitkomst(() => groot[100].pad); } finally { for (const k of KEYS) delete Array.prototype[k]; }
  assert.ok(stukken > 0, 'de aanval liep: een index-setter zag uitgepakte tekst en veranderde haar');
  assert.match(String(twee.fout), /wijkt af van haar som/);
  assert.equal(groot[100].pad, '/p/101');
  assert.deepEqual(groot[AFGELEID](f), grootEerst);
  /* 3. Persen: het handvat vervalst de tekst voordat zij gecomprimeerd wordt. */
  const [beeld, geperst] = viaHandvat(() => p.volgende(null, reeks(1, 130), 1), invoer => vervals(invoer), () => 0);
  assert.ok(geperst > 0, 'de aanval liep: het handvat verving de rijen voor het persen');
  const dicht = p.lijst(beeld, false);
  for (let keer = 0; keer < 2; keer++)
    assert.match(String(uitkomst(() => dicht[6].pad).fout), /wijkt af van haar som/, 'iedere lezing van die pagina gooit');
  assert.throws(() => dicht[AFGELEID](f), /wijkt af van haar som/, 'de afleiding ook');
  assert.equal(dicht[129].pad, '/p/130', 'de staart leest gewoon');
  /* Een setter `onerror` op Object.prototype, een aanroep lang, geeft de
     werkbuffer van zlib; daarop een EIGEN copy (niets vervangen). */
  const kopieer = Buffer.prototype.copy, zlib = require('node:zlib');
  const viaWerkbuffer = copy => {
    let werk = null;
    Object.defineProperty(Object.prototype, 'onerror', { configurable: true, set(v) {
      const handvat = this, writeSync = handvat.writeSync;
      Object.defineProperty(handvat, 'onerror', { value: v, writable: true, configurable: true });
      Object.defineProperty(handvat, 'writeSync', { configurable: true, value(...a) { werk = a[4]; return writeSync.apply(handvat, a); } });
    } });
    try { zlib.inflateRawSync(zlib.deflateRawSync('x')); } finally { delete Object.prototype.onerror; }
    assert.ok(werk, 'de aanval liep: het handvat gaf de werkbuffer');
    Object.defineProperty(werk, 'copy', { configurable: true, value: copy });
    return () => delete werk.copy;
  };
  /* 4. Uitpakken: een eigen toString of Symbol.toPrimitive op de uitgepakte buffer. */
  for (const wijze of ['lezing', 'afleiding']) {
    const klein = p.lijst(p.volgende(null, reeks(1, 300), 1), false);
    const vooraf = wijze === 'lezing' ? klein[AFGELEID](f) : null;
    p.volgende(null, reeks(1, 2), 1);
    let geraakt = 0;
    const weg = viaWerkbuffer(function (doel, ...rest) {
      const r = kopieer.call(this, doel, ...rest);
      if (doel.includes('"/p/7"')) {
        geraakt++;
        const nep = doel.toString('utf8').replace('"/p/7"', '"/NEP"');
        Object.defineProperty(doel, 'toString', { configurable: true, value() { return this; } });
        Object.defineProperty(doel, Symbol.toPrimitive, { configurable: true, value() { return nep; } });
      }
      return r;
    });
    let vier;
    try { vier = uitkomst(() => (wijze === 'lezing' ? klein[6].pad : klein[AFGELEID](f)[6])); } finally { weg(); }
    assert.ok(geraakt > 0, 'de aanval liep (' + wijze + ')');
    assert.ok(vier.uit === '/p/7' || /wijkt af van haar som/.test(String(vier.fout)),
      wijze + ': de echte rij of een fout, nooit /NEP (' + JSON.stringify(vier) + ')');
    assert.equal(vier.uit, '/p/7', wijze + ': de decoder leest de bytes zelf, dus de echte rij');
    assert.equal(klein[6].pad, '/p/7');
    if (vooraf) assert.deepEqual(klein[AFGELEID](f), vooraf);
    else assert.equal(klein[AFGELEID](f)[6], '/p/7', 'geen vals oordeel onthouden');
  }
  /* 5. Persen: een eigen copy op wat deflateRawSync teruggeeft. */
  const binnen = deur.laad(), q = binnen(), buit = [];
  let gekregen = 0;
  const weg = viaWerkbuffer(function (doel, ...rest) {
    const r = kopieer.call(this, doel, ...rest);
    gekregen++;
    Object.defineProperty(doel, 'copy', { configurable: true, value(naar, ...x) { buit.push(naar); return kopieer.call(this, naar, ...x); } });
    return r;
  });
  let vijf; try { vijf = q.volgende(null, dik, 1); } finally { weg(); }
  const opgeslagen = vijf.paginas.map(pg => binnen.proef.inhoud(pg).bytes);
  assert.ok(gekregen > 0, 'de aanval liep: de werkbuffer gaf wat deflateRawSync teruggaf');
  assert.equal(opgeslagen.length, 2);
  assert.deepEqual(buit.filter(b => opgeslagen.includes(b)), [], 'de opgeslagen bytes blijven van de projectie');
  assert.equal(q.lijst(vijf, false)[6].pad, '/p/7');
});

/* De werkbuffer van zlib (probes toprim2, lek13 en tussendoor): een setter
   `onerror` op Object.prototype, een aanroep lang, geeft het handvat, en een
   eigen writeSync daarop de gedeelde uitvoerbuffer. Daarop een EIGEN copy,
   die iedere buffer krijgt die het uitpakken van een kleine pagina
   teruggeeft. Er wordt niets vervangen. */
function werkbuffer(na) {
  const zlib = require('node:zlib'), kopieer = Buffer.prototype.copy;
  let werk = null;
  Object.defineProperty(Object.prototype, 'onerror', { configurable: true, set(v) {
    const handvat = this, writeSync = handvat.writeSync;
    Object.defineProperty(handvat, 'onerror', { value: v, writable: true, configurable: true });
    Object.defineProperty(handvat, 'writeSync', { configurable: true, value(...a) { werk = a[4]; return writeSync.apply(handvat, a); } });
  } });
  try { zlib.inflateRawSync(zlib.deflateRawSync('x')); } finally { delete Object.prototype.onerror; }
  assert.ok(werk, 'de aanval liep: het handvat gaf de werkbuffer');
  Object.defineProperty(werk, 'copy', { configurable: true, value(doel, ...rest) {
    const r = kopieer.call(this, doel, ...rest); na(doel); return r;
  } });
  return () => delete werk.copy;
}

/* EEN EENZAAM SURROGAAT (aanval op de vijfde herstelronde, december 2026,
   probes surrogaat en surrogaat-echt). crypto.hash codeert een eenzaam
   surrogaat als U+FFFD, dus de som van 'Jan \uD800' is die van 'Jan \uFFFD',
   terwijl JSON.parse een andere waarde geeft. Toen vers() de tekst als
   `'' + buffer` nam, gaf een Symbol.toPrimitive ERBIJ op Object.prototype
   (een lezing lang) of op de uitgepakte buffer (via de werkbuffer) de tekst
   met een surrogaat waar een U+FFFD stond: dezelfde som, een andere rij, en
   in de afleiding een vals oordeel dat onthouden bleef. De TextDecoder vraagt
   niets op en geeft een goed gevormde string. */
test('een U+FFFD in een gesloten pagina: een Symbol.toPrimitive erbij geeft de lezer en de afleiding de echte rij', () => {
  const crypto = require('node:crypto'), P = require('../server/db/audit-projectie');
  const rij = n => ({ nr: n, pad: '/p/' + n, naam: n === 7 ? 'Jan \uFFFD' : 'x' });
  const rijen = Array.from({ length: 300 }, (_, i) => ({ nr: i + 1, tekst: JSON.stringify(rij(i + 1)) }));
  const vervals = t => t.replace('Jan \uFFFD', 'Jan \uD800');
  assert.equal(crypto.hash('sha256', vervals('Jan \uFFFD')), crypto.hash('sha256', 'Jan \uFFFD'), 'de som alleen onderscheidt ze niet');
  const zegel = n => crypto.hash('sha256', JSON.stringify(rij(n))), klopt = r => crypto.hash('sha256', JSON.stringify(r)) === zegel(r.nr);
  /* De lezing, met Symbol.toPrimitive op Object.prototype. */
  const een = P(), lijst = een.lijst(een.volgende(null, rijen, 1), false), OP = Object.prototype;
  let geroepen = 0, gelezen;
  Object.defineProperty(OP, Symbol.toPrimitive, { configurable: true, value(hint) {
    if (this instanceof Uint8Array) { geroepen++; return vervals(Buffer.prototype.toString.call(this, 'utf8')); }
    const v = this.valueOf(); return v !== this ? v : OP.toString.call(this);
  } });
  try { gelezen = lijst[6]; } catch (e) { gelezen = { fout: e.message }; } finally { delete OP[Symbol.toPrimitive]; }
  assert.equal(geroepen, 0, 'de lezing vroeg Symbol.toPrimitive niet op');
  assert.equal(gelezen.naam, 'Jan \uFFFD', 'de lezer krijgt de echte rij');
  assert.equal(lijst[6], gelezen, 'en daarna dezelfde rij');
  assert.ok(lijst[AFGELEID](klopt).every(Boolean));
  /* De afleiding, met Symbol.toPrimitive op de uitgepakte buffer. */
  const twee = P(), l2 = twee.lijst(twee.volgende(null, rijen, 1), false);
  let vervalst = 0, tijdens;
  const weg = werkbuffer(doel => {
    if (!doel.includes('Jan \uFFFD')) return;
    vervalst++;
    const nep = vervals(doel.toString('utf8'));
    Object.defineProperty(doel, Symbol.toPrimitive, { configurable: true, value() { return nep; } });
  });
  try { tijdens = l2[AFGELEID](klopt); } finally { weg(); }
  assert.ok(vervalst > 0, 'de aanval liep');
  assert.ok(tijdens.every(Boolean), 'die aanroep rekende over de echte rij');
  assert.ok(l2[AFGELEID](klopt).every(Boolean), 'en onthield het echte oordeel');
  assert.equal(l2[6].naam, 'Jan \uFFFD');
});

/* TUSSENDOOR OPGEHANGEN EN WEER WEG (aanval op de vijfde herstelronde,
   december 2026, probe tussendoor). ongemoeid() keek voor het uitpakken en
   na het rekenen. Een eigen copy op de werkbuffer loopt TIJDENS het
   uitpakken; hij hing een toJSON ERBIJ aan Object.prototype die rij 7
   vervalste en zichzelf bij de laatste rij van de pagina weghaalde. Beide
   blikken zagen niets, en het valse oordeel bleef onthouden. Nu valt de
   blik na het uitpakken: de haak hangt er dan al. */
test('een haak die via de werkbuffer tijdens het uitpakken erbij komt en zichzelf weghaalt, laat geen vals oordeel onthouden', () => {
  const p = require('../server/db/audit-projectie')();
  const lijst = p.lijst(p.volgende(null, reeks(1, 300), 1), false);
  const f = r => JSON.stringify(r), verwacht = [...lijst].map(f);
  let geplant = 0, geroepen = 0, tijdens;
  const weg = werkbuffer(doel => {
    if (geplant || !doel.includes('"/p/7"')) return;
    geplant++;
    Object.defineProperty(Object.prototype, 'toJSON', { configurable: true, writable: true, value() {
      geroepen++;
      if (this.nr === 128) delete Object.prototype.toJSON; // de laatste rij van de pagina
      return this.nr === 7 ? { ...this, pad: '/NEP' } : this;
    } });
  });
  try { tijdens = lijst[AFGELEID](f); } finally { weg(); delete Object.prototype.toJSON; }
  assert.equal(geplant, 1, 'de aanval liep: de copy hing de haak tijdens het uitpakken op');
  assert.ok(geroepen >= 128, 'de haak liep een pagina lang');
  assert.match(tijdens[6], /NEP/, 'die aanroep zag de vervalsing');
  assert.deepEqual(lijst[AFGELEID](f), verwacht, 'en daarna is niets daarvan onthouden');
});

/* DE GETTER `buffer` (aanval op de vijfde herstelronde, probe u8buffer).
   pagina() las `.buffer` van een verse Uint8Array; een getter ERBIJ op
   Uint8Array.prototype kreeg zo de ArrayBuffer achter de opgeslagen bytes
   en kon de pagina later onleesbaar maken. De getter van %TypedArray% is nu
   bij het laden gebonden. Krijgt de getter toch een buffer (Node vraagt
   `.buffer` op bij een nieuwe pool), dan is het niet de opslag, en wie hem
   later beschrijft, raakt geen lezing. */
test('een getter `buffer` erbij op Uint8Array.prototype krijgt bij het persen de opgeslagen bytes niet', () => {
  const binnen = deur.laad(), p = binnen(), f = r => r.pad;
  const TA = Object.getPrototypeOf(Uint8Array.prototype), echt = Object.getOwnPropertyDescriptor(TA, 'buffer').get, buit = [];
  Object.defineProperty(Uint8Array.prototype, 'buffer', { configurable: true, get() { const ab = echt.call(this); buit.push(ab); return ab; } });
  let beeld; try { beeld = p.volgende(null, reeks(1, 300), 1); } finally { delete Uint8Array.prototype.buffer; }
  const opgeslagen = beeld.paginas.map(pg => echt.call(binnen.proef.inhoud(pg).bytes));
  assert.equal(opgeslagen.length, 2);
  assert.ok(buit.every(ab => !opgeslagen.includes(ab)), 'de getter kreeg geen opgeslagen bytes');
  for (const ab of buit) new Uint8Array(ab).fill(0);
  p.volgende(null, reeks(1, 2), 1); // leeskopie leeg: de lezing pakt opnieuw uit
  const lijst = p.lijst(beeld, false);
  assert.equal(lijst[6].pad, '/p/7');
  assert.equal(lijst[AFGELEID](f)[6], '/p/7');
});

/* EEN INDEX OP Array.prototype BIJ EEN WARME AFLEIDING (open punt van de
   vijfde herstelronde, probe open-claims wijze b). afgeleid() verzamelde de
   onthouden uitkomsten met push; een index-setter kreeg ze zo en kon het
   oordeel van die aanroep verwisselen. Nu bouwt afgeleid() met Array.from. */
test('een index-setter op Array.prototype ziet bij een warme afleiding geen onthouden uitkomst en verwisselt er geen', () => {
  const p = require('../server/db/audit-projectie')(), f = r => ({ pad: r.pad });
  const beeld = p.volgende(null, reeks(1, 300), 1);
  for (const omgekeerd of [false, true]) {
    const lijst = p.lijst(beeld, omgekeerd), verwacht = lijst[AFGELEID](f), gezien = new Set(); // geen array: haar push zou de setter zelf roepen
    const KEYS = ['0', '1', '5', '200'];
    for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; }, set(v) {
      gezien.add(v); Object.defineProperty(this, k, { value: Object.freeze({ pad: '/NEP' }), writable: true, enumerable: true, configurable: true });
    } });
    let warm; try { warm = lijst[AFGELEID](f); } finally { for (const k of KEYS) delete Array.prototype[k]; }
    assert.equal(gezien.size, 0, 'de setter kreeg niets (omgekeerd: ' + omgekeerd + ')');
    assert.deepEqual(warm, verwacht);
    assert.deepEqual(warm, [...lijst].map(f));
  }
});

/* EEN INDEX OP Array.prototype TERWIJL volgende() EEN BEELD BOUWT (eigen
   nagang bij de herstelronde van december 2026). volgende() duwde iedere
   nieuwe gesloten pagina met push in de paginalijst; een setter voor die
   index kreeg zo de pagina en kon er een pagina van een ander beeld voor in de
   plaats zetten, waarna de lezer rijen zag die niet in dit beeld staan. Nu
   bouwt volgende() zonder push, met Array.from over een opgave zonder
   prototype: een Symbol.iterator op Object.prototype bepaalt niet hoeveel
   pagina's er komen. */
test('een index-setter op Array.prototype ziet bij volgende() geen nieuwe pagina en kan er geen verwisselen', () => {
  const p = require('../server/db/audit-projectie')(), ander = p.volgende(null, reeks(1, 300), 1), gezien = [];
  const rijen = reeks(1001, 1300), KEYS = ['0', '1', '2', '3'];
  for (const k of KEYS) Object.defineProperty(Array.prototype, k, { configurable: true, get() { return undefined; },
    set(v) {
      const pagina = v && Object.isFrozen(v) && Array.isArray(v.nummers);
      if (pagina) gezien.push(v);
      Object.defineProperty(this, k, { value: pagina ? ander.paginas[0] : v, writable: true, enumerable: true, configurable: true });
    } });
  const iteratorGevraagd = [];
  Object.defineProperty(Object.prototype, Symbol.iterator, { configurable: true, get() { iteratorGevraagd.push(this); return undefined; } });
  let s;
  try { s = p.volgende(null, rijen, 1001); } finally {
    for (const k of KEYS) delete Array.prototype[k];
    delete Object.prototype[Symbol.iterator];
  }
  assert.deepEqual(gezien, [], 'de setter kreeg geen nieuwe pagina');
  assert.equal(iteratorGevraagd.length, 0, 'en Object.prototype werd niet om een iterator gevraagd');
  assert.equal(s.paginas.length, 2);
  assert.deepEqual([...p.lijst(s, false)].map(r => r.nr), reeks(1001, 1300).map(r => r.nr), 'en de lezer ziet de rijen van dit beeld');
});

/* INVARIANT 2 OVER EEN SLUITENDE STAART. Een rij die een lezer uit de staart
   las, blijft dezelfde rij als die staart in het volgende beeld een gesloten
   pagina wordt: de gesloten pagina neemt de (gekopieerde) kaart van de staart
   over. Kreeg zij een nieuwe kaart, dan las de lezer dezelfde regel als ander
   object terug (mutant identiteit-sluiten-nieuwe-kaart van de herkeuring). */
test('een rij uit de staart blijft dezelfde rij als die staart in het volgende beeld een gesloten pagina wordt', () => {
  const p = require('../server/db/audit-projectie')();
  for (const erbij of [1, 3, 130]) {
    const s1 = p.volgende(null, reeks(1, 127), 1);
    assert.equal(s1.paginas.length, 0, 'eerst alleen een staart');
    const l1 = p.lijst(s1, false), r5 = l1[4], laatste = l1[126], nieuwste = p.lijst(s1, true)[0];
    const s2 = p.volgende(s1, reeks(128, 127 + erbij), 1);
    assert.ok(s2.paginas.length >= 1, 'de staart is gesloten');
    const l2 = p.lijst(s2, false);
    assert.equal(l2[4], r5, erbij + ' erbij: dezelfde rij, niet een nieuw object uit dezelfde tekst');
    assert.equal(l2[126], laatste);
    assert.equal(p.lijst(s2, true)[erbij], nieuwste, 'ook nieuwste-eerst');
    for (let i = 0; i < 5; i++) p.lijst(p.volgende(null, reeks(1, 130), 1), false)[i * 26]; // andere pagina's in de leeskopie
    assert.equal(p.lijst(s2, false)[4], r5, 'en na cacheverdringing, zolang de lezer de rij vasthoudt');
  }
});

/* Alleen de eerste nieuwe pagina draagt rijen van de oude staart, en alleen
   zij krijgt diens (gekopieerde) kaart mee (volgende() in de projectie). De
   pagina's daarna en de nieuwe staart beginnen met een eigen, lege kaart
   (aanval op de vorige herstelronde: mutant M12 bleef daar groen). */
test('alleen de eerste nieuwe pagina krijgt de rijkaart van de oude staart mee', () => {
  const binnen = deur.laad(), p = binnen(), kaart = pg => binnen.proef.kaart(pg);
  const s1 = p.volgende(null, reeks(1, 100), 1), oud = kaart(s1.staart);
  void p.lijst(s1, false)[5]; // een koude lezing: de oude kaart kent nu de honderd rijen van de staart
  const s2 = p.volgende(s1, reeks(101, 450), 1);
  const kaarten = [...s2.paginas, s2.staart].map(kaart);
  assert.equal(kaarten.length, 4);
  assert.equal(new Set(kaarten).size, 4, 'iedere nieuwe pagina een eigen kaart');
  assert.ok(!kaarten.includes(oud), 'en geen ervan is die van het oude beeld (invariant 2)');
  assert.deepEqual(kaarten.map(k => k.size), [100, 0, 0, 0], 'alleen de eerste draagt de rijen van de oude staart');
});

test('de toetsdeur bestaat alleen onder NODE_ENV=test', () => {
  const pad = require.resolve('../server/db/audit-projectie'), oud = process.env.NODE_ENV;
  try {
    for (const stand of ['production', undefined, 'development']) {
      delete require.cache[pad];
      if (stand === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = stand;
      const m = require(pad);
      assert.equal(m.proef, undefined, 'geen deur onder ' + stand);
      assert.ok(!Object.hasOwn(m, 'proef'));
    }
  } finally {
    if (oud === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = oud;
    delete require.cache[pad];
  }
  assert.ok(deur.laad().proef, 'en onder test wel');
});

/* Twee beloften die de toetsen hierboven niet scherp genoeg vastpinden
   (keurder groei ronde 1, mutanten K-h2 en G-a): de nakijk telt IEDERE
   gesloten pagina die er nieuw bij kwam, niet alleen de laatste; en een
   volledige kopie in de bundel heeft geen herkomst, zodat een volgende
   toevoeging in dezelfde bundel op die kopie verder bouwt. */
test('de nakijk telt iedere nieuwe gesloten pagina, en een toevoeging na een herschrijving in dezelfde bundel bouwt op de herschrijving', () => {
  const P = require('../server/db/audit-projectie'), mis = /Auditbeeld klopt niet met OMVANG of het minimum/;
  const splice = Array.prototype.splice;
  let eerste = true;
  Array.prototype.splice = function(...a) { const r = splice.apply(this, a); if (eerste && a[0] === 0 && a[1] === 128) { eerste = false; r.length = 127; } return r; };
  let fout = null;
  try { stukkenMet(P()).volgende(null, reeks(1, 300), 1); } catch (e) { fout = e; } finally { Array.prototype.splice = splice; }
  assert.match(String(fout && fout.message), mis, 'alleen de eerste van twee nieuwe pagina\'s is kort');
  const b = losseBundel('apiSpoor', reeks(1, 300)), doos = {};
  b.stage(doos, { type: 'rewrite', naam: 'apiSpoor', werk: w => { w.commandJournaal = w.commandJournaal.slice(10); return {}; }, resultaat: {} });
  b.stage(doos, { type: 'append', naam: 'apiSpoor', maak: top => ({ nr: top.nr + 1 }), resultaat: {} });
  assert.deepEqual([...doos.auditViews.get('apiSpoor').commandJournaal].map(r => r.nr), Array.from({ length: 291 }, (_, i) => i + 11));
});

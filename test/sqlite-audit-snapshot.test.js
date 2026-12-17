'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const proef = require('./lib/audit-rijen-fixture');
function setup(t) {
  const p = proef(t); p.handeling(); p.api();
  let poll;
  t.mock.method(global, 'setInterval', fn => { poll = fn; return { unref() {} }; });
  const sqlite = require('../server/db/sqlite'); sqlite.startSqliteSync();
  const schrijf = n => {
    const r = p.kind(`const p=require('./server/db');p.db.data=require('./server/db/sqlite').loadSqlite();
      const h=require('./server/lib/handelingsspoor')({db:p.db,save:p.save});
      const j=require('./server/kern/command/journaal').maakJournaal({db:p.db,save:p.save,crypto:require('crypto'),auditOpslag:p.save.audit.open('apiSpoor')});
      p.bijeen(()=>{p.db.data.ander.waarde=${n};p.save();h.noteer({pad:'/${n}',status:200});j.noteer({actor:'a',actie:'${n}'});});`);
    assert.equal(r.status, 0, r.stderr);
  };
  const proto = Object.getPrototypeOf(p.conn.prepare('SELECT 1'));
  return { ...p, sqlite, proto, poll: () => poll(), schrijf };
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

test('initiële load hydrateert KV en audit uit dezelfde SQLite-snapshot', t => {
  const p = setup(t); p.schrijf(2);
  const all = p.proto.all; let geraakt = false;
  t.mock.method(p.proto, 'all', function(...args) {
    const r = all.apply(this, args);
    if (!geraakt && r.some(x => x.key === 'ander')) { geraakt = true; p.schrijf(3); }
    return r;
  });
  const data = p.sqlite.loadSqlite(); assert.ok(geraakt); zelfde(data, 2);
  zelfde(p.sqlite.loadSqlite(), 3);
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

test('lege audit-tabellen onderdrukken de null/fallback-uitkomst van een lege opslag niet', t => {
  const p = proef(t); p.conn.exec('DELETE FROM kv');
  assert.equal(p.conn.prepare('SELECT COUNT(*) n FROM audit_meta').get().n, 0);
  assert.equal(require('../server/db/sqlite').loadSqlite(), null);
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
  const pad = require.resolve('../server/db/audit-projectie'); delete require.cache[pad];
  const projectie = require(pad)();
  const nieuw = Array.from({ length: 1024 }, (_, i) => ({ nr: i + 1,
    tekst: JSON.stringify({ nr: i + 1, pad: '/api/planning/state', methode: 'POST', status: 200, actor: 'synthetisch-' + i }) }));
  const snapshot = projectie.volgende(null, nieuw, 1), lijst = projectie.lijst(snapshot, false);
  assert.equal(Object.getOwnPropertyDescriptor(lijst, 'length').value, 1024);
  assert.equal(Reflect.ownKeys(lijst).length, 1025);
  for (let i = 0; i < snapshot.paginas.length; i++) {
    const tekst = '[' + nieuw.slice(i * 128, (i + 1) * 128).map(r => r.tekst).join(',') + ']';
    assert.deepEqual(snapshot.paginas[i].bytes, zlib.deflateRawSync(tekst),
      'de compacte pagina bewaart exact dezelfde gecomprimeerde inhoud');
  }
  const payloadBytes = snapshot.paginas.reduce((n, p) => n + p.bytes.length, 0);
  const backingBytes = [...new Set(snapshot.paginas.map(p => p.bytes.buffer))]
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
  delete require.cache[pad];
});

test('een door retentie kort blijvende staart houdt geen verdwenen referentiekeys vast', () => {
  const p = require('../server/db/audit-projectie')(); let s = null;
  for (let nr = 1; nr <= 300; nr++) {
    s = p.volgende(s, [{ nr, tekst: JSON.stringify({ nr }) }], Math.max(1, nr - 2));
    const lijst = p.lijst(s, false);
    assert.equal(lijst[lijst.length - 1].nr, nr);
    assert.deepEqual([...s.staart.refs.keys()], s.staart.nummers,
      'de actuele staart bewaart geen metadata van verwijderde rijen');
  }
  assert.equal(s.lengte, 3); assert.equal(s.staart.refs.size, 3);
  assert.deepEqual([...p.lijst(s, false)].map(r => r.nr), [298, 299, 300]);
});

test('staarttrim laat oude snapshots en reeds uitgedeelde rij-identiteit intact', () => {
  const p = require('../server/db/audit-projectie')();
  const rij = nr => ({ nr, tekst: JSON.stringify({ nr, nested: { waarde: nr } }) });
  const oud = p.volgende(null, [rij(1), rij(2), rij(3)], 1);
  const oudeLijst = p.lijst(oud, false), verdwenen = oudeLijst[0], behouden = oudeLijst[1];
  let nieuw = p.volgende(oud, [rij(4)], 2);
  assert.notEqual(nieuw.staart.refs, oud.staart.refs, 'de oude snapshotkaart wordt niet opgeschoond');
  assert.equal(p.lijst(nieuw, false)[0], behouden);
  assert.deepEqual([...oud.staart.refs.keys()], [1, 2, 3]);
  for (let nr = 5; nr < 11; nr++) {
    nieuw = p.volgende(nieuw, [rij(nr)], nr - 2);
    assert.equal(p.lijst(nieuw, false).at(-1).nr, nr);
  }
  assert.equal(oudeLijst[0], verdwenen, 'cacheverdringing verandert de oude uitgedeelde rij niet');
  assert.equal(oudeLijst[1], behouden);
  assert.deepEqual([...oudeLijst].map(r => r.nr), [1, 2, 3]);
  assert.equal(nieuw.staart.refs.size, 3);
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
   de inhoud; de toets grijpt hier zelf in de pagina's, wat product-code niet
   kan (een pagina-object gaat de module niet uit). */
test('een onthouden uitkomst telt alleen zolang de inhoud van de pagina dezelfde afdruk geeft', () => {
  const zlib = require('node:zlib'), p = require('../server/db/audit-projectie')();
  const s = p.volgende(null, reeks(1, 300), 1), lijst = p.lijst(s, false);
  let n = 0; const f = r => { n++; return r.pad; };
  assert.equal(lijst[AFGELEID](f)[4], '/p/5'); assert.equal(n, 300);
  n = 0; lijst[AFGELEID](f); assert.equal(n, 0, 'dezelfde inhoud: niets opnieuw gerekend');
  const anders = reeks(1, 128).map(r => r.tekst); anders[4] = JSON.stringify({ nr: 5, pad: '/in-ram-vervangen' });
  s.paginas[0].bytes = zlib.deflateRawSync('[' + anders.join(',') + ']');
  assert.equal(lijst[AFGELEID](f)[4], '/in-ram-vervangen', 'de vervangen pagina is opnieuw gelezen');
  assert.equal(n, 128, 'en alleen die pagina');
  s.paginas[1].bytes.fill(0);
  assert.throws(() => lijst[AFGELEID](f), 'een beschadigde pagina laat de afleiding struikelen zoals de lijst zelf, in plaats van het oude antwoord te geven');
  const kort = p.volgende(null, reeks(1, 10), 1), korteLijst = p.lijst(kort, false);
  assert.equal(korteLijst[AFGELEID](f)[2], '/p/3');
  kort.staart.tekst[2] = JSON.stringify({ nr: 3, pad: '/in-ram-vervangen' });
  assert.equal(korteLijst[AFGELEID](f)[2], '/in-ram-vervangen', 'ook de staart telt mee in de afdruk');
});

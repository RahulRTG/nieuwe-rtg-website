/* Binnenkomen: de vervanger en de nieuwe docent.

   De beloftes die hier hard worden gemaakt:

   - een vervanger krijgt de klas, wat er vandaag speelt en het materiaal, plus
     wat eerdere lessen erover schreven -- en verder NIETS. Geen zorgdossier,
     geen incidenten, geen leerlingdossier;
   - de briefing zegt zelf wat er niet in staat. Een vervanger die denkt dat hij
     alles ziet, gaat ervan uit dat er niets speelt;
   - een waarneming verloopt vanzelf. Een overname zonder einde is een tweede
     vaste leraar via de achterdeur;
   - een nieuwe docent krijgt hoogstens vijf stappen, afgeleid uit de stand van
     zaken, en er wordt niet bijgehouden hoe ver hij is.
   Draai los: node --experimental-sqlite --test test/instap.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path');
const { startServer, stop, stopNet } = require('./helper');
const { HUISREGELS, stappenVan } = require('../server/school/instap');
const { loopt, totWanneer, zonderDocent, MAX_DAGEN } = require('../server/school/waarneming');

let srv, base, sch, leraar, inval, klas, gezin, kind, kindToken, nieuw;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-instap-'));
const fnd = (pad, body) => fetch(base + (pad.startsWith('/api/') ? pad : '/api/foundation' + pad), { method: 'POST',
  headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
  .then(async r => ({ status: r.status, body: await r.json().catch(() => ({})) }));
const kl = (pad, body) => fnd(pad, Object.assign({ klasCode: klas.code,
  personeelToken: leraar.personeelToken, schoolCode: sch.schoolCode }, body || {}));

test.before(async () => {
  srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP } });
  base = srv.base;
  sch = (await fnd('/api/foundation/school/school/maak', { naam: 'De Brug', plaats: 'Gouda' })).body;
  const kantoor = await fetch(base + '/api/office/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'RTG-OFFICE' }) }).then(r => r.json());
  await fetch(base + '/api/office/school/decide', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + kantoor.token },
    body: JSON.stringify({ code: sch.schoolCode, action: 'goedkeuren' }) });
  nieuw = async (naam) => {
    const p = (await fnd('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam, rol: 'leraar' })).body;
    await fnd('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken,
      personeelId: p.personeelId, akkoord: true });
    return p;
  };
  leraar = await nieuw('Meester Joris');
  inval = await nieuw('Invaller Kim');
  klas = (await fnd('/api/foundation/school/leraar/klas/maak', { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken,
    naam: '7B', trap: 'po', fase: 'po-g7' })).body;

  gezin = (await fnd('/api/foundation/gezin/maak', { gezinsnaam: 'Familie Brug', naam: 'Ouder Brug', pin: '4321' })).body;
  kind = (await fnd('/api/foundation/gezin/profiel/maak', { code: gezin.code, token: gezin.token, naam: 'Joep', rol: 'kind', groep: 'kind' })).body;
  kindToken = (await fnd('/api/foundation/gezin/profiel/kies', { gezinscode: gezin.gezinscode, profielId: kind.profiel.id })).body.token;
  await fnd('/api/foundation/school/koppel', { code: gezin.code, token: gezin.token, klasCode: klas.code, profielId: kind.profiel.id });
  await fnd('/api/foundation/school/uitnodiging/antwoord', { code: gezin.code, token: kindToken, klasCode: klas.code, akkoord: true });
});
test.after(() => { stop(srv && srv.child); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {} });

/* De regel zelf, los. Via de API is een verlopen waarneming niet te maken --
   je kunt er geen datum in het verleden aan geven -- dus zou een toets die
   alleen door de machine heen loopt nooit merken dat de vervaldatum wordt
   genegeerd. Daarom staat de regel op een plek en wordt hij hier nagerekend. */
test('een verlopen waarneming geeft geen toegang meer', () => {
  const nu = '2026-08-19T12:00:00.000Z';
  assert.equal(loopt({ id: 'a', tot: '2026-09-01T00:00:00.000Z' }, nu), true);
  assert.equal(loopt({ id: 'a', tot: '2026-08-18T00:00:00.000Z' }, nu), false, 'een afgelopen waarneming geeft nog toegang');
  assert.equal(loopt(null, nu), false);
  // waarnemingen van voor deze regel dragen geen datum en blijven staan tot iemand ze stopt
  assert.equal(loopt({ id: 'a' }, nu), true);
  // en de bovengrens is negentig dagen, hoeveel je ook vraagt
  const ver = new Date(totWanneer(3650, Date.parse(nu))) - Date.parse(nu);
  assert.equal(Math.round(ver / 86400000), MAX_DAGEN);
});

test('een waarneming verloopt vanzelf, en dat staat erbij', async () => {
  const o = await fnd('/api/foundation/school/klas/overname', { schoolCode: sch.schoolCode,
    personeelToken: inval.personeelToken, klasCode: klas.code });
  assert.equal(o.status, 200);
  assert.ok(o.body.waarnemer.tot, 'een overname zonder einde is een tweede vaste leraar via de achterdeur');
  assert.ok(o.body.waarnemer.tot > new Date().toISOString());
  assert.match(o.body.uitleg, /stopt dan vanzelf/i);

  // en langer dan drie maanden kan niet, ook niet als je erom vraagt
  const lang = await fnd('/api/foundation/school/klas/overname', { schoolCode: sch.schoolCode,
    personeelToken: inval.personeelToken, klasCode: klas.code, dagen: 3650 });
  const dagen = (new Date(lang.body.waarnemer.tot) - Date.now()) / 86400000;
  assert.ok(dagen <= 91, 'een waarneming van tien jaar: ' + Math.round(dagen) + ' dagen');
});

test('de vervanger krijgt de les en het materiaal, en verder niets', async () => {
  await kl('/school/huiswerk/maak', { titel: 'Procenten', doel: 'rekenen.g7.procenten',
    deadline: new Date().toISOString().slice(0, 10) });
  await kl('/school/les/rond-af', { bevestigd: true, door: 'Meester Joris', doelen: ['rekenen.g7.procenten'],
    werkte: 'eerst met een strook van honderd hokjes', liepVast: 'het woord "van" in "20% van"' });

  const b = await fnd('/api/foundation/school/vervanging/briefing', { klasCode: klas.code, personeelToken: inval.personeelToken });
  assert.equal(b.status, 200, 'de waarnemer komt er niet in: ' + JSON.stringify(b.body).slice(0, 120));
  assert.equal(b.body.klas.naam, '7B');
  assert.ok(b.body.namen.includes('Joep'), 'zonder naam kan een vervanger niemand aanspreken');
  assert.ok(b.body.materiaal.length >= 1, 'het materiaal van vandaag hoort erbij');
  assert.ok(b.body.materiaal[0].les.length > 20);
  assert.ok(b.body.materiaal[0].uitleg.length >= 1, 'juist een vervanger heeft aan een tweede uitleg wat');

  // Teaching Memory: wat de vaste leraar over deze stof opschreef
  assert.equal(b.body.eerder.length, 1);
  assert.match(b.body.eerder[0].werkte, /strook van honderd/);
  assert.equal(b.body.eerder[0].door, 'Meester Joris');

  /* De Child Context Firewall, gemeten op de VORM van de briefing en niet op
     losse woorden: die laatste manier struikelt over het veld dat juist zegt
     wat er niet in staat. Dit is de hele briefing; er een zorgveld bij zetten
     laat deze toets zakken. */
  assert.deepEqual(Object.keys(b.body).sort(),
    ['eerder', 'klas', 'materiaal', 'namen', 'nietHierin', 'ok', 'uitleg', 'vandaag', 'waarnemer'],
    'de vorm van de briefing is veranderd; kijk of er iets bij zit dat een vervanger niet hoort te zien');
  assert.deepEqual(Object.keys(b.body.klas).sort(), ['code', 'fase', 'leerlingen', 'naam']);
  // en de briefing zegt zelf wat er niet in staat: zonder die zin denkt een
  // vervanger dat hij alles ziet, en dus dat er niets speelt
  assert.ok(b.body.nietHierin.includes('het zorgdossier'));
  assert.ok(b.body.nietHierin.includes('incidenten'));
  assert.match(b.body.uitleg, /bewust niet/i);
});

test('de nieuwe docent krijgt hoogstens vijf dingen, uit de stand van zaken', async () => {
  const nieuw = (await fnd('/api/foundation/school/personeel/aanmeld', { schoolCode: sch.schoolCode, naam: 'Juf Sanne', rol: 'leraar' })).body;

  // nog niet goedgekeurd: dan is dat het eerste dat er staat
  const wacht = (await fnd('/api/foundation/school/personeel/start', { schoolCode: sch.schoolCode, personeelToken: nieuw.personeelToken })).body;
  assert.match(wacht.stappen[0].wat, /goedkeuring/i);
  assert.ok(wacht.stappen.length <= 5);

  await fnd('/api/foundation/school/personeel/besluit', { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken,
    personeelId: nieuw.personeelId, akkoord: true });
  const na = (await fnd('/api/foundation/school/personeel/start', { schoolCode: sch.schoolCode, personeelToken: nieuw.personeelToken })).body;

  // wat af is valt weg: de goedkeuring staat er niet meer
  assert.equal(na.stappen.filter(s => /goedkeuring/i.test(s.wat)).length, 0);
  assert.match(na.stappen[0].wat, /nog niet op een klas/i, 'zonder klas is dat het eerste');
  for (const s of na.stappen) assert.ok(s.waarom.length > 20, 'elke stap zegt waarom hij er staat');

  // de drie huisregels staan erbij, en het zijn er drie
  assert.equal(na.huisregels.length, 3);
  assert.deepEqual(na.huisregels, HUISREGELS);
  assert.match(na.huisregels.join(' '), /geen wedstrijd/i);

  // en er wordt niet bijgehouden hoe ver iemand is
  assert.doesNotMatch(JSON.stringify(na), /voltooid|voortgang|\d\s*van de 5|percentage/i);
  const twee = (await fnd('/api/foundation/school/personeel/start', { schoolCode: sch.schoolCode, personeelToken: nieuw.personeelToken })).body;
  assert.deepEqual(na.stappen, twee.stappen, 'de lijst wordt uitgerekend en niet bewaard');
});

/* "Vijf dingen, niet vijfhonderd" is geen afkapgrens maar een EIGENSCHAP: er
   kunnen er maar vijf tegelijk waar zijn. Een afkapgrens bij vijf zou verbergen
   dat er een zesde bijkwam; deze toets loopt alle standen langs en rekent het
   na. Er een stap bij zetten laat hem dus zakken, en dat is de bedoeling. */
test('over alle standen zijn het er nooit meer dan vijf', () => {
  let grootste = 0;
  for (const actief of [true, false])
    for (const klassen of [0, 1, 3])
      for (const hulp of [0, 2])
        for (const zonderPresentie of [[], ['5A'], ['5A', '5B']]) {
          const rij = stappenVan({ actief, klassen, hulp, zonderPresentie });
          grootste = Math.max(grootste, rij.length);
          for (const s of rij) assert.ok(s.wat && s.waarom, 'een stap zonder reden');
        }
  assert.equal(grootste, 5, 'er kunnen nu ' + grootste + ' dingen tegelijk waar zijn; vijf is de belofte');

  // en wat af is valt weg: goedgekeurd en met een klas is de lijst korter
  const net = stappenVan({ actief: false, klassen: 0, hulp: 0, zonderPresentie: [] });
  const later = stappenVan({ actief: true, klassen: 2, hulp: 0, zonderPresentie: [] });
  assert.ok(later.length < net.length + 1);
  assert.equal(net.filter(s => /goedkeuring/i.test(s.wat)).length, 1);
  assert.equal(later.filter(s => /goedkeuring/i.test(s.wat)).length, 0);
});

/* Een invaller die weg is, is overal weg. De poort van de klas keek naar de einddatum; het belkanaal
   met de gezinnen, de belgegevens, zijn beginscherm en zijn werkdruk deden dat niet, en het dashboard
   telde hem door. De tijd loopt hier echt: de server start opnieuw met de klok vooruit. */
test('na de einddatum staat een invaller overal buiten, en de school weet dat de klas niemand heeft', async () => {
  const beheer = { schoolCode: sch.schoolCode, beheerToken: sch.beheerToken };
  const later = async dagen => { await stopNet(srv.child);
    srv = await startServer({ env: { SMTP_URL: '', RTG_DATA_DIR: TMP, RTG_KLOK: '+' + dagen + 'd' } }); base = srv.base; };
  const invaller = async () => {
    const i = { schoolCode: sch.schoolCode, personeelToken: inval.personeelToken, klasCode: klas.code };
    const stand = async (pad, b) => (await fnd('/school/' + pad, { ...i, ...b })).status;
    const kanaal = await fetch(base + '/api/foundation/school/belkanaal/ticket', { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + inval.personeelToken }, body: JSON.stringify({ klasCode: klas.code }) });
    return { poort: await stand('klas'), bellen: await stand('bel', { naar: gezin.code, kind: 'ring' }), belgegevens: await stand('ice'), kanaal: kanaal.status,
      klassen: (await fnd('/school/personeel/start', i)).body.klassen.length, werk: (await fnd('/school/belasting/mij', i)).body.klassen };
  };
  const school = async () => { const d = (await fnd('/school/dashboard', beheer)).body;
    return { loopt: d.docenten.vervangingenLopend, let: d.waarschuwingen.filter(w => w.soort === 'vervanging').map(w => w.tekst) }; };
  const opDeKlas = async () => { const team = (await kl('/school/klas/team')).body.waarnemer, kaart = (await kl('/school/klas')).body.waarnemer,
    briefing = (await kl('/school/vervanging/briefing')).body.waarnemer; return [team, kaart, briefing].map(w => w && w.naam); };

  const inzetten = () => fnd('/school/hr/vervanging', { ...beheer, klasCode: klas.code, personeelId: inval.personeelId, dagen: 20 });
  const zet = await inzetten(); assert.equal(zet.status, 200, JSON.stringify(zet.body));
  const tot = zet.body.waarnemer.tot.slice(0, 10), binnen = await invaller();
  assert.deepEqual(binnen, { poort: 200, bellen: 200, belgegevens: 200, kanaal: 200, klassen: 1, werk: 1 });
  assert.deepEqual(await opDeKlas(), ['Invaller Kim', 'Invaller Kim', 'Invaller Kim']);
  assert.equal((await fnd('/school/hr/afwezig', { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken, soort: 'ziek' })).status, 200);
  assert.deepEqual(await school(), { loopt: 1, let: [] }, 'de eigen leraar is ziek en de klas heeft een invaller');

  await later(18);
  assert.equal((await invaller()).poort, 200);
  assert.deepEqual(await school(), { loopt: 1, let: ['De vervanging van klas 7B loopt tot ' + tot + '; daarna heeft de klas geen docent. Verlengen kan bij Personeelszaken.'] });

  await later(21);
  assert.deepEqual(await invaller(), { poort: 403, bellen: 403, belgegevens: 403, kanaal: 403, klassen: 0, werk: 0 });
  assert.deepEqual(await opDeKlas(), [null, null, null]);
  assert.deepEqual(await school(), { loopt: 0, let: ['Klas 7B heeft nu geen docent: de vervanging liep tot ' + tot + '. Een vervanger zet u in bij Personeelszaken.'] });
  assert.equal((await kl('/school/les/start')).body.onlineLes.leraar, 'Meester Joris', 'de online les noemt hem ook niet meer');

  // is de leraar beter, dan is er niets te melden; en duurt het langer, dan is opnieuw inzetten genoeg
  assert.equal((await fnd('/school/hr/afwezig', { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken, soort: 'beter' })).status, 200);
  assert.deepEqual(await school(), { loopt: 0, let: [] });
  await later(0); assert.equal((await inzetten()).status, 200); assert.equal((await invaller()).kanaal, 200);

  // de invaller moet er zelf ook zijn, en wie zich terugmeldt is er dezelfde dag weer
  const meldt = async (wie, soort, extra) => { const r = await fnd('/school/hr/afwezig', { schoolCode: sch.schoolCode, personeelToken: wie.personeelToken, soort, ...extra });
    assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body.verlof; };
  await meldt(leraar, 'ziek'); await meldt(inval, 'ziek'); await meldt(inval, 'ziek');   // twee keer gedrukt
  const niemand = { loopt: 0, let: ['Klas 7B heeft nu geen docent: ook de vervanger is er niet. Een vervanger zet u in bij Personeelszaken.'] };
  assert.deepEqual(await school(), niemand);
  await meldt(inval, 'beter'); assert.deepEqual(await school(), { loopt: 1, let: [] });
  await meldt(leraar, 'beter');

  // een verlof zonder einddatum loopt door tot de leraar zelf zegt dat hij er weer is
  const verlof = await meldt(leraar, 'verlof', { toelichting: 'bij mijn vader' });
  assert.equal((await fnd('/school/hr/verlof/besluit', { ...beheer, personeelId: leraar.personeelId, verlofId: verlof.id, besluit: 'toegekend' })).status, 200);
  assert.equal((await fnd('/school/hr/overzicht', beheer)).body.vandaagUit, 1);
  await fnd('/school/personeel/toegang/intrek', { ...beheer, personeelId: inval.personeelId });
  assert.deepEqual(await school(), niemand, 'de invaller is van school');
  await meldt(leraar, 'beter'); assert.deepEqual(await school(), { loopt: 0, let: [] });
  assert.equal((await fnd('/school/hr/overzicht', beheer)).body.vandaagUit, 0);
  assert.equal((await fnd('/school/hr/afwezig', { schoolCode: sch.schoolCode, personeelToken: leraar.personeelToken, soort: 'beter' })).status, 404);
});

test('stoppen noemt de klas, en een belkanaal dat nog open staat levert dan niets meer af', async () => {
  const i = await nieuw('Invaller Noor'), ik = { schoolCode: sch.schoolCode, personeelToken: i.personeelToken };
  const over = await fnd('/school/klas/overname', { ...ik, klasCode: klas.code });
  assert.match(over.body.uitleg, /Eerder stoppen kan met dezelfde klascode/);
  const { ticket } = await (await fetch(base + '/api/foundation/school/belkanaal/ticket', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + i.personeelToken }, body: JSON.stringify({ klasCode: klas.code }) })).json();
  const kanaal = await fetch(base + '/api/foundation/school/belkanaal?klasCode=' + klas.code + '&ticket=' + ticket);
  let gelezen = ''; const klaar = (async () => { for await (const stuk of kanaal.body) gelezen += Buffer.from(stuk); })();
  const belt = async kind => (await fnd('/school/bel', { klasCode: klas.code, code: gezin.code, token: gezin.token, naar: 'leraar', kind })).body.bezorgd;
  assert.equal(await belt('ring'), 1);

  assert.deepEqual((await fnd('/school/klas/overname-stop', { ...ik, klasCode: klas.code })).body, { ok: true, klas: '7B', gestopt: true });
  assert.deepEqual((await kl('/school/klas/overname-stop')).body, { ok: true, klas: '7B', gestopt: false }, 'er nam niemand meer waar');
  assert.equal(await belt('hangup'), 0, 'de invaller hoort dit gezin niet meer');
  await klaar;                                       // de server sluit het kanaal
  assert.match(gelezen, /"kind":"ring"/); assert.doesNotMatch(gelezen, /hangup/);
});

test('een klas mist alleen een docent als het hele team weg is en vervanging nodig is', () => {
  const vandaag = new Date().toISOString().slice(0, 10), over = d => new Date(Date.now() + d * 86400000).toISOString();
  const klasMet = (leraren, waarnemer) => [{ code: 'K1', naam: 'Groep 3', leraren: leraren.map(id => ({ id })), waarnemer }];
  const verlof = (...rijen) => ({ verlof: rijen.map(v => ({ soort: 'ziek', van: vandaag, tot: null, ...v })) });
  const dag = d => over(d).slice(0, 10), hier = { status: 'actief' };
  const beeld = (klassen, hr, wie) => zonderDocent(klassen, { hr, personeel: { a: hier, b: hier, z: hier, ...wie } });
  const mist = (...x) => beeld(...x).length;

  assert.equal(mist(klasMet(['a']), { a: verlof({}) }), 1);
  assert.equal(mist(klasMet(['a', 'b']), { a: verlof({}) }), 0, 'een collega van het vaste team staat er gewoon');
  assert.equal(mist(klasMet(['a', 'b']), { a: verlof({}), b: verlof({ soort: 'verlof', status: 'toegekend' }) }), 1);
  assert.equal(mist(klasMet(['a']), { a: verlof({ soort: 'verlof', status: 'ingediend' }) }), 0, 'een aanvraag is nog geen verlof');
  assert.equal(mist(klasMet(['a']), { a: verlof({ vervangingNodig: false }) }), 0);
  assert.equal(mist(klasMet([]), {}), 0); assert.equal(mist(klasMet(['a']), undefined), 0);
  // een lopende waarneming: pas vlak voor het einde, en alleen als de leraar er dan nog niet is
  const w = d => ({ id: 'z', naam: 'Kim', tot: d && over(d) });
  assert.deepEqual([w(10), w(2), w(null)].map(x => mist(klasMet(['a'], x), { a: verlof({}) })), [0, 1, 0]);
  assert.equal(mist(klasMet(['a'], w(2)), { a: verlof({ tot: dag(1) }) }), 0, 'dan is de leraar al terug');

  // wie van school is, is er niet; en een waarnemer die er zelf niet is, telt niet
  const weg = d => ({ status: 'ingetrokken', ingetrokkenAt: over(d) });
  assert.deepEqual([mist(klasMet(['a']), {}, { a: weg(-5) }), mist(klasMet(['a', 'b']), {}, { a: weg(-5) }), mist(klasMet(['onbekend']), {})], [1, 0, 1]);
  assert.equal(mist(klasMet(['a'], w(10)), {}, { a: weg(-5) }), 0);
  for (const [hr, wie] of [[{ z: verlof({}) }], [{ z: verlof({ vervangingNodig: false }) }], [{}, { z: weg(-1) }]]) {
    const [r, ...rest] = beeld(klasMet(['a'], w(10)), { a: verlof({}), ...hr }, wie);
    assert.deepEqual([r.loopt, r.vervangerWeg, r.tot, rest.length], [false, true, null, 0]);
    assert.equal(mist(klasMet(['a'], w(10)), hr, wie), 0, 'de eigen leraar staat er gewoon');
  }

  // beter gemeld is vandaag weer aan het werk; een andere regel die nog loopt, blijft gelden
  assert.equal(mist(klasMet(['a']), { a: verlof({ tot: vandaag, beterAt: over(0) }) }), 0);
  assert.equal(mist(klasMet(['a']), { a: verlof({ tot: vandaag, beterAt: over(0) }, { soort: 'verlof', status: 'toegekend' }) }), 1);

  // een oude einddatum hoort er alleen bij als het team er sindsdien niet is
  const tot = (...rijen) => beeld(klasMet(['a'], w(-30)), { a: verlof(...rijen) })[0].tot;
  assert.deepEqual([tot({ van: dag(-40) }), tot({}), tot({}, { van: dag(-40), tot: dag(-25) })], [dag(-30), null, null]);
  assert.equal(beeld(klasMet(['a'], w(-30)), {}, { a: weg(-40) })[0].tot, dag(-30));
  assert.equal(beeld(klasMet(['a'], w(-30)), {}, { a: weg(-5) })[0].tot, null);
});

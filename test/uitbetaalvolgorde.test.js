/* Eerst staat de boeking vast, dan pas hoort de bank ervan (kern/betaalopdracht/
   aanbieden.js en inzending.js). De proef met een echte PostgreSQL en een
   verzoek dat botst staat in test/uitbetaalvolgorde.pg.test.js. */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const context = require('../server/db/verzoekcontext');
const basis = { soort: 'sepa-uit', centen: 5000, bron: 'NL00RTG0000000001', bestemming: 'NL91ABNA0417164300', ledgerRef: 'BB-1' };

function wereld({ rail, inBundel, max = 3 } = {}) {
  const w = { data: {}, t: 1_000_000, gebeld: [], terug: 0, klachten: [] };
  w.bouw = () => {
    w.op = require('../server/kern/betaalopdracht')({ d: () => w.data, save() { context.noteerSave(); }, crypto, nu: () => w.t,
      inBundel, maxPogingen: max, backoffMs: [10], log: { warn: (b) => w.klachten.push(b) },
      railInzenden: async o => { w.gebeld.push(o.idemSleutel); return rail ? rail(w, o) : { id: 'R' + w.gebeld.length, status: 'ingepland' }; } });
    w.op.registreerTeruggang('sepa-uit', async () => { w.terug++; return { ok: true, boeking: { id: 'T' } }; });
  };
  w.bouw();
  return w;
}
const tik = () => new Promise(r => setImmediate(r));

test('in een open verzoek belt niemand de rail; pas na de vastlegging', async () => {
  const w = wereld(), ctx = context.nieuw(null);
  let id;
  await context.voer(ctx, async () => {
    const o = w.op.maak(basis); id = o.id;
    assert.equal((await w.op.dienIn(o)).status, 'GEBOEKT', 'het antwoord zegt wat er dan waar is');
  });
  await tik();
  assert.deepEqual(w.gebeld, [], 'het verzoek staat nog niet vast');
  context.draaiNaCommit(ctx); context.sluit(ctx);
  await tik(); await tik();
  assert.equal(w.gebeld.length, 1);
  assert.equal(w.op.vind(id).status, 'INGEDIEND');
});

test('een verzoek dat niet doorgaat heeft de bank nooit gebeld', async () => {
  const w = wereld(), ctx = context.nieuw(null);
  await context.voer(ctx, async () => { await w.op.dienIn(w.op.maak(basis)); });
  context.sluit(ctx);
  await tik(); await tik();
  assert.deepEqual(w.gebeld, []);
});

test('in een open bundel blijft de opdracht liggen voor de ronde', async () => {
  let open = true;
  const w = wereld({ inBundel: () => open });
  const o = w.op.maak(basis);
  assert.equal((await w.op.dienIn(o)).status, 'GEBOEKT');
  assert.deepEqual(w.gebeld, []);
  open = false;
  assert.equal((await w.op.ronde()).gelukt, 1);
  assert.equal(w.op.vind(o.id).status, 'INGEDIEND');
});

test('de beurt staat vast voordat de rail iets hoort, en is van een tegelijk', async () => {
  const w = wereld({ rail: async (w) => {
    const rij = w.data.betaalOpdrachten[0];
    assert.ok(rij.beurt && rij.pogingen === 1, 'de poging staat er al');
    await w.op.dienIn(rij.id);          // een ander proces probeert het ook
    assert.equal((await w.op.ronde()).gedaan, 0);
    return { id: 'R1', status: 'ingepland' };
  } });
  const o = w.op.maak(basis);
  await w.op.dienIn(o);
  assert.equal(w.gebeld.length, 1);
  assert.equal(w.op.vind(o.id).beurt, undefined, 'de beurt is terug');
});

test('een crash midden in de inzending telt als onbekend: daarna komt er geen geld terug op een gok', async () => {
  let dood = true;
  const w = wereld({ max: 2, rail: () => dood ? new Promise(() => {})
    : Promise.reject(Object.assign(new Error('onbereikbaar'), { nietVerstuurd: true })) });
  const o = w.op.maak(basis);
  w.op.dienIn(o); await tik(); await tik();
  assert.equal(w.gebeld.length, 1);
  w.data = JSON.parse(JSON.stringify(w.data)); w.bouw(); dood = false;   // herstart
  assert.equal((await w.op.ronde()).gedaan, 0, 'zolang de beurt loopt, belt niemand nog eens');
  for (let i = 0; i < 3; i++) { w.t += 400000; await w.op.ronde(); }
  const na = w.op.vind(o.id);
  assert.equal(na.status, 'ONBEKEND', 'de eerste poging kan zijn aangekomen');
  assert.equal(w.terug, 0);
  assert.equal(new Set(w.gebeld).size, 1, 'elke poging droeg dezelfde sleutel');
});

test('sluit iemand de opdracht terwijl de rail antwoordt, dan blijft dat besluit staan', async () => {
  const w = wereld({ rail: async w => { w.data.betaalOpdrachten[0].status = 'TERUGGEBOEKT'; return { id: 'R1', status: 'ingepland' }; } });
  const o = w.op.maak(basis);
  await w.op.dienIn(o);
  assert.equal(w.op.vind(o.id).status, 'TERUGGEBOEKT');
  assert.ok(w.klachten.some(k => /intussen al was gesloten/.test(k)), 'en het valt op');
});

test('met de hand opnieuw: de nieuwe referentie van de rail wordt bewaard, zodat de webhook hem vindt', async () => {
  let keer = 0;
  const w = wereld({ max: 1, rail: async () => { if (++keer === 1) throw Object.assign(new Error('x'), { nietVerstuurd: true }); return { id: 'NIEUW', status: 'ingepland' }; } });
  w.op.registreerTeruggang('dicht', async () => ({ error: 'grootboek dicht' }));
  const o = w.op.maak({ ...basis, soort: 'dicht' });
  assert.equal((await w.op.dienIn(o)).status, 'MISLUKT');
  await w.op.dienIn(o.id);
  assert.equal(w.op.vindOpSettlement('NIEUW').id, o.id);
});

test('naVastleggen: een herhaling biedt niets aan en leest de stand van nu; een fout maakt het antwoord niet onwaar', async () => {
  const { naVastleggen } = require('../server/kern/betaalopdracht/aanbieden');
  const w = wereld(), o = w.op.maak(basis), r = { ok: true, opdrachtId: o.id, opdrachtStatus: 'GEBOEKT' };
  assert.equal((await naVastleggen(w.op, { ...r, herhaald: true })).opdrachtStatus, 'GEBOEKT');
  assert.equal(w.gebeld.length, 0);
  assert.equal((await naVastleggen(w.op, r)).opdrachtStatus, 'INGEDIEND');
  assert.equal((await naVastleggen(w.op, { ...r, herhaald: true })).opdrachtStatus, 'INGEDIEND');
  const nee = { status: 402, error: 'te weinig' };
  assert.equal(await naVastleggen(w.op, nee), nee);
  const oud = console.warn; console.warn = () => {};
  try { assert.deepEqual(await naVastleggen({ dienIn: async () => { throw new Error('opslag'); } }, r), r); } finally { console.warn = oud; }
});

/* ---------- misschien verstuurd: vragen, niet nog eens versturen ---------- */
const UUR = 3600000;
function metNavraag(antwoord, rail) {
  const w = wereld({ max: 2, rail });
  w.vragen = 0;
  w.bouw = () => {
    w.op = require('../server/kern/betaalopdracht')({ d: () => w.data, save() {}, crypto, nu: () => w.t, maxPogingen: 2, backoffMs: [10],
      log: { warn: b => w.klachten.push(b) }, railInzenden: async o => { w.gebeld.push(o.idemSleutel); return rail(w, o); },
      railNavragen: async o => { w.vragen++; return antwoord(w, o); } });
    w.op.registreerTeruggang('sepa-uit', async () => { w.terug++; return { ok: true, boeking: { id: 'T' } }; });
  };
  w.bouw();
  return w;
}
const kwijt = async () => { throw new Error('time-out'); };
const genomen = async () => ({ id: 'R1', status: 'processing' });

test('wat de rail heeft aangenomen, wordt nooit opnieuw verstuurd, hoe vaak de ronde ook loopt', async () => {
  const w = wereld({ rail: genomen });
  const o = w.op.maak(basis);
  await w.op.dienIn(o);
  for (let i = 0; i < 50; i++) { w.t += UUR; await w.op.ronde(); }
  await w.op.dienIn(o.id);                       // ook niet met de hand
  assert.equal(w.gebeld.length, 1);
  assert.equal(w.op.vind(o.id).status, 'INGEDIEND');
});

test('de bank betaalt en de melding komt nooit: de ronde vraagt het na en sluit hem met het bewijs', async () => {
  const w = metNavraag(w => ({ bekend: true, id: 'R1', status: w.t > 1_000_000 + 2 * UUR ? 'betaald' : 'open', centen: 5000, valuta: 'eur' }), genomen);
  const o = w.op.maak(basis);
  await w.op.dienIn(o);
  for (let i = 0; i < 60; i++) { w.t += 600000; await w.op.ronde(); }
  const na = w.op.vind(o.id);
  assert.equal(na.status, 'AFGEWIKKELD');
  assert.equal(na.uitspraken.at(-1).echtheid, 'DIRECT_API');
  assert.equal(w.gebeld.length, 1);
  assert.ok(w.vragen < 10, 'met oplopende tussenpozen, niet elke ronde: ' + w.vragen);
});

test('antwoord kwijt: eerst vragen. Kent de rail hem, dan gaat er geen tweede opdracht uit', async () => {
  const w = metNavraag(() => ({ bekend: true, id: 'R9', status: 'processing' }), kwijt);
  const o = w.op.maak(basis);
  await w.op.dienIn(o); w.t += 1000; await w.op.ronde();
  assert.equal(w.gebeld.length, 1);
  assert.deepEqual([w.op.vind(o.id).status, w.op.vind(o.id).settlementRef], ['INGEDIEND', 'R9']);
});

test('navraag: mislukt geeft het geld een keer terug; een ander bedrag wordt een verschil; "ken ik niet" doet niets met het geld', async () => {
  const loop = async antwoord => { const w = metNavraag(() => antwoord, genomen), o = w.op.maak(basis);
    await w.op.dienIn(o); for (let i = 0; i < 4; i++) { w.t += 7 * UUR; await w.op.ronde(); } return [w.op.vind(o.id), w]; };
  let [o, w] = await loop({ bekend: true, id: 'R1', status: 'failed' });
  assert.deepEqual([o.status, w.terug], ['TERUGGEBOEKT', 1]);
  [o, w] = await loop({ bekend: true, id: 'R1', status: 'paid', centen: 5001, valuta: 'eur' });
  assert.deepEqual([o.status, w.terug, o.verschil.gezien.centen], ['ONBEKEND', 0, 5001]);
  for (const a of [{ bekend: false }, null]) { [o, w] = await loop(a); assert.deepEqual([o.status, w.terug, w.gebeld.length], ['INGEDIEND', 0, 1]); }
});

test('het geheugen van een rail is eindig: na de veilige tijd gaat een onzekere opdracht niet meer weg', async () => {
  const w = wereld({ max: 9, rail: kwijt });
  const o = w.op.maak(basis);
  await w.op.dienIn(o);
  w.t += 21 * UUR; await w.op.ronde();           // de server stond een nacht uit
  assert.equal(w.gebeld.length, 1);
  assert.equal(w.op.vind(o.id).status, 'ONBEKEND');
  assert.equal(w.terug, 0);
});

/* ---------- het afschrift van de bank ernaast ---------- */
test('het afschrift: klopt, sluitbaar, dubbel, verschil, retour, onbekend en ontbrekend, en er verandert niets', async () => {
  const w = wereld();
  const maak = (n, status) => { const o = w.op.maak({ ...basis, ledgerRef: 'L' + n }); o.status = status; o.klaarAt = w.t; return o; };
  const af = maak(1, 'AFGEWIKKELD'), open = maak(2, 'ONBEKEND'), fout = maak(3, 'INGEDIEND'), mist = maak(4, 'AFGEWIKKELD'), terug = maak(5, 'TERUGGEBOEKT');
  const voor = JSON.stringify(w.data);
  const r = (ref, centen, valuta = 'EUR') => ({ ref, centen, valuta, datum: '1970-01-01' });
  const u = w.op.vergelijkAfschrift([r(af.id, -5000), r('L2', -5000), r(open.id, -5000), r(fout.id, -4999), r(terug.id, -5000),
    r(af.id, 5000), r('HUUR', -100), r('klant', 900)], { vanaf: '1970-01-01', tot: '1970-01-02' });
  assert.equal(u.klopt, 1);
  assert.deepEqual(u.sluitbaar.map(x => [x.id, x.uitspraak, x.providerRef]), [[open.id, 'uitgevoerd', 'L2']]);
  assert.deepEqual(u.dubbel.map(x => x.id), [open.id, terug.id], 'twee keer afgeschreven, en betaald na een terugboeking');
  assert.deepEqual(u.verschil.map(x => x.id), [fout.id]);
  assert.deepEqual(u.retour.map(x => x.id), [af.id]);
  assert.deepEqual(u.onbekend.map(x => x.ref), ['HUUR']);
  assert.deepEqual(u.ontbreekt.map(x => x.id), [mist.id]);
  assert.equal(u.sluit, false);
  assert.equal(JSON.stringify(w.data), voor, 'lezen sluit niets');
  assert.equal(w.op.vergelijkAfschrift([]).sluit, true);
});

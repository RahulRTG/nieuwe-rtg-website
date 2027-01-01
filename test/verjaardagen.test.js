/* Integratietests voor Verjaardagen & wensen (RTFoundation-gezin): het
   verjaardagenboek (aankomend gesorteerd), de wensenlijst met het verrassings-
   slot (reserveren, en de jarige ziet dat NIET), en het cadeaupotje. Dicht voor
   gasten. Draai los: node --test test/verjaardagen.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { startServer } = require('./helper');

let BASE;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtf-verjaardagen-'));
let child;

function api(pad, body) {
  return fetch(BASE + '/api/foundation' + pad, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {})
  });
}
const json = r => r.json();
const overzicht = (code, token) => fetch(BASE + '/api/foundation/gezin/' + code + '/verjaardagen', { headers: { Authorization: 'Bearer ' + token } }).then(json);

test('een leeg overzicht legt geen verjaardagenopslag aan', () => {
  const g = { profielen: { ouder: { naam: 'Ouder', rol: 'ouder' } } };
  const voor = JSON.stringify(g);
  let lees;
  require('../server/foundation/gasten/verjaardagen')({
    router: { post() {}, get(pad, fn) { lees = fn; } },
    familieVan: () => ({ g, p: { id: 'ouder', rol: 'ouder' } }),
    save() { assert.fail('een leesverzoek mag niet opslaan'); }
  });
  let beeld;
  lees({}, { json(r) { beeld = r; } });
  assert.deepEqual(beeld.mensen, []);
  assert.deepEqual(beeld.koppelbaar, [{ pid: 'ouder', naam: 'Ouder' }]);
  assert.equal(JSON.stringify(g), voor, 'overzicht heeft een lege la gemaakt');
});

test.before(async () => {
  ({ child, base: BASE } = await startServer({ env: { RTG_DATA_DIR: TMP, SMTP_URL: '' }, wachtPad: '/api/foundation/health' }));
});

test('het leesbeeld bewaart bron, jaarwisseling en verrassingsgrens', () => {
  const beeldVan = require('../server/foundation/gasten/verjaardagen-beeld');
  const g = { profielen: { kind: { naam: 'Noor', rol: 'kind' }, ouder: { naam: 'Ouder', rol: 'ouder' }, gast: { naam: 'Gast', rol: 'gast' } } };
  const v = { mensen: [{ id: 'm', naam: 'Noor', pid: 'kind', door: 'ouder', dag: 1, maand: 1, jaar: 2015 }],
    wensen: [{ id: 'w', voorId: 'm', tekst: 'Step', door: 'kind', geclaimdDoor: 'ouder' }],
    potjes: { m: { doel: 100, bijdragen: [{ pid: 'ouder', bedrag: 25.25 }, { pid: 'kind', bedrag: 4.75 }] } } };
  const voor = JSON.stringify({ g, v });
  const kalender = { jaar: 2026, maand: 12, dagVanMaand: 31 };
  const kind = beeldVan({ g, p: { id: 'kind' } }, v, false, kalender);
  const ouder = beeldVan({ g, p: { id: 'ouder' } }, v, true, kalender);
  assert.equal(kind.mensen[0].opDatum, '2027-01-01');
  assert.equal(kind.mensen[0].dagenTot, 1);
  assert.equal(kind.mensen[0].wordt, 12);
  assert.deepEqual(kind.mensen[0].wensen[0], { id: 'w', tekst: 'Step', doorMij: true, geclaimd: false, doorMijGeclaimd: false, claimerNaam: '' });
  assert.equal(kind.mensen[0].pot, null);
  assert.equal(kind.mensen[0].kanWeg, false);
  assert.equal(ouder.mensen[0].kanWeg, true);
  assert.equal(ouder.mensen[0].wensen[0].claimerNaam, 'Ouder');
  assert.deepEqual(ouder.mensen[0].pot, { doel: 100, totaal: 30, aantal: 2, mijnInleg: 25.25 });
  assert.deepEqual(kind.koppelbaar, [{ pid: 'ouder', naam: 'Ouder' }]);
  ouder.mensen[0].wensen[0].tekst = 'gewijzigd';
  assert.equal(JSON.stringify({ g, v }), voor);
});
test.after(() => {
  if (child) try { child.kill('SIGKILL'); } catch (e) {}
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
});

async function gezin() {
  const g = await json(await api('/gezin/maak', { gezinsnaam: 'Feest', naam: 'Ouder', pin: '2468' }));
  const kind = await json(await api('/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Noor', rol: 'kind' }));
  const kt = (await json(await api('/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: kind.profiel.id }))).token;
  const gast = await json(await api('/gezin/profiel/maak', { code: g.code, token: g.token, naam: 'Oma', rol: 'gast' }));
  const gt = (await json(await api('/gezin/profiel/kies', { gezinscode: g.gezinscode, profielId: gast.profiel.id }))).token;
  return { code: g.code, gezinscode: g.gezinscode, token: g.token, kindId: kind.profiel.id, kt, gt };
}
// Alle proefverjaardagen komen uit dezelfde dag van de huiskalender.
function verjaardagOver(vandaag, dagen) {
  /* De verjaardagenlaag rekent op de kalender van het huis (Amsterdam), niet
     op de tijdzone van de CI-runner. Tussen 23:00 UTC en lokale middernacht
     is `new Date()` op Linux nog gisteren en zou deze proef onbedoeld vandaag
     invoeren. Gebruik daarom exact hetzelfde kalendercontract als de bron. */
  const tz = require('../server/kern/tijdzone');
  const d = tz.plusDagen(vandaag, dagen);
  return { dag: Number(d.slice(8, 10)), maand: Number(d.slice(5, 7)) };
}

test('verjaardagsvolgorde blijft juist op nieuwjaar en over kalendergrenzen', () => {
  const beeldVan = require('../server/foundation/gasten/verjaardagen-beeld');
  const s = { g: { profielen: {} }, p: { id: 'ouder' } };
  for (const [vandaag, morgen, later] of [
    ['2026-12-30', '2026-12-31', '2027-01-01'],
    ['2026-12-31', '2027-01-01', '2027-01-02'],
    ['2027-01-01', '2027-01-02', '2027-01-03'],
    ['2028-02-28', '2028-02-29', '2028-03-01']
  ]) {
    const [jaar, maand, dagVanMaand] = vandaag.split('-').map(Number);
    const v = { mensen: [
      { id: 'later', naam: 'Tante An', ...verjaardagOver(vandaag, 2) },
      { id: 'morgen', naam: 'Opa Piet', jaar: 1950, ...verjaardagOver(vandaag, 1) }
    ], wensen: [], potjes: {} };
    const beeld = beeldVan(s, v, true, { jaar, maand, dagVanMaand });
    assert.deepEqual(beeld.mensen.map(m => [m.naam, m.dagenTot, m.opDatum]),
      [['Opa Piet', 1, morgen], ['Tante An', 2, later]], vandaag);
    assert.equal(beeld.mensen[0].wordt, Number(morgen.slice(0, 4)) - 1950);
  }
  const nieuwjaar = beeldVan(s, { mensen: [
    { id: 'morgen', naam: 'Opa Piet', dag: 2, maand: 1 },
    { id: 'vandaag', naam: 'Tante An', dag: 1, maand: 1 }
  ], wensen: [], potjes: {} }, true, { jaar: 2027, maand: 1, dagVanMaand: 1 });
  assert.deepEqual(nieuwjaar.mensen.map(m => [m.naam, m.dagenTot, m.vandaag]),
    [['Tante An', 0, true], ['Opa Piet', 1, false]]);
});

test('het boek: mensen toevoegen, leeftijd berekenen, en op aankomend sorteren', async () => {
  const G = await gezin();
  const vandaag = require('../server/kern/tijdzone').datumIn();
  const m = verjaardagOver(vandaag, 1), later = verjaardagOver(vandaag, 2);
  // Later eerst invoeren: zonder sortering moet deze proef ook echt zakken.
  assert.equal((await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: 'Tante An', ...later })).status, 200);
  assert.equal((await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: 'Opa Piet', dag: m.dag, maand: m.maand, jaar: 1950 })).status, 200);
  // ongeldige datum wordt geweigerd
  assert.equal((await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: 'Fout', dag: 40, maand: 2 })).status, 400);
  assert.equal((await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: '', dag: 3, maand: 3 })).status, 400);

  const d = await overzicht(G.code, G.token);
  assert.equal(d.mensen.length, 2);
  // Opa Piet (morgen) staat vooraan; hij wordt de juiste leeftijd
  assert.equal(d.mensen[0].naam, 'Opa Piet');
  assert.equal(d.mensen[0].dagenTot, 1);
  assert.equal(d.mensen[1].naam, 'Tante An');
  assert.equal(d.mensen[1].dagenTot, 2);
  // hij wordt de leeftijd horend bij het jaar van de eerstvolgende verjaardag
  assert.equal(d.mensen[0].wordt, Number(d.mensen[0].opDatum.slice(0, 4)) - 1950);
  // koppelbaar: gezinsleden die nog niet in het boek staan (geen gast)
  assert.ok(d.koppelbaar.some(k => k.naam === 'Ouder') && d.koppelbaar.some(k => k.naam === 'Noor'));
  assert.ok(!d.koppelbaar.some(k => k.naam === 'Oma'), 'de gast is niet koppelbaar');
});

test('wensen met verrassings-slot: reserveren voorkomt dubbel, de jarige ziet het niet', async () => {
  const G = await gezin();
  // koppel het kind aan een persoon in het boek, zodat wij "surprise-hiding" kunnen testen
  const p = await json(await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: 'Noor', dag: 5, maand: 6, pid: G.kindId }));
  const pid = p.persoon.id;
  // het kind zet zelf een wens op zijn lijst
  assert.equal((await api('/gezin/verjaardag/wens', { code: G.code, token: G.kt, voorId: pid, tekst: 'Een step' })).status, 200);
  // de ouder reserveert de wens (ik regel dit)
  let d = await overzicht(G.code, G.token);
  const wens = d.mensen.find(x => x.id === pid).wensen[0];
  assert.equal((await api('/gezin/verjaardag/wens/claim', { code: G.code, token: G.token, wensId: wens.id, claim: true })).status, 200);
  // de ouder ziet dat het gereserveerd is (door haarzelf)
  d = await overzicht(G.code, G.token);
  const wOuder = d.mensen.find(x => x.id === pid).wensen[0];
  assert.ok(wOuder.doorMijGeclaimd && wOuder.geclaimd);
  // het kind (de jarige) ziet NIET dat het gereserveerd is -- verrassing bewaard
  const dk = await overzicht(G.code, G.kt);
  const wKind = dk.mensen.find(x => x.id === pid).wensen[0];
  assert.equal(wKind.geclaimd, false, 'de jarige ziet geen reservering');
  assert.ok(dk.mensen.find(x => x.id === pid).benIkDeJarige);
  // het kind kan zijn eigen wens niet reserveren
  assert.equal((await api('/gezin/verjaardag/wens/claim', { code: G.code, token: G.kt, wensId: wens.id, claim: true })).status, 403);
  // een tweede reserveerder botst
  const kind2 = await json(await api('/gezin/profiel/maak', { code: G.code, token: G.token, naam: 'Sam', rol: 'kind' }));
  const k2 = (await json(await api('/gezin/profiel/kies', { gezinscode: G.gezinscode, profielId: kind2.profiel.id }))).token;
  assert.equal((await api('/gezin/verjaardag/wens/claim', { code: G.code, token: k2, wensId: wens.id, claim: true })).status, 400);
  // de ouder geeft vrij, dan kan de ander wel
  await api('/gezin/verjaardag/wens/claim', { code: G.code, token: G.token, wensId: wens.id, claim: false });
  assert.equal((await api('/gezin/verjaardag/wens/claim', { code: G.code, token: k2, wensId: wens.id, claim: true })).status, 200);
});

test('het cadeaupotje: samen inleggen, totaal en mijn-inleg; de jarige ziet het niet', async () => {
  const G = await gezin();
  const p = await json(await api('/gezin/verjaardag/persoon', { code: G.code, token: G.token, naam: 'Noor', dag: 5, maand: 6, pid: G.kindId }));
  const pid = p.persoon.id;
  await api('/gezin/verjaardag/potje/doel', { code: G.code, token: G.token, persoonId: pid, doel: 100 });
  await api('/gezin/verjaardag/potje/bijdrage', { code: G.code, token: G.token, persoonId: pid, bedrag: 30 });
  // een leeg/negatief bedrag telt niet
  assert.equal((await api('/gezin/verjaardag/potje/bijdrage', { code: G.code, token: G.token, persoonId: pid, bedrag: 0 })).status, 400);
  const d = await overzicht(G.code, G.token);
  const pot = d.mensen.find(x => x.id === pid).pot;
  assert.equal(pot.totaal, 30);
  assert.equal(pot.doel, 100);
  assert.equal(pot.mijnInleg, 30);
  // de jarige (het kind) ziet geen potje
  const dk = await overzicht(G.code, G.kt);
  assert.equal(dk.mensen.find(x => x.id === pid).pot, null, 'de jarige ziet het cadeaupotje niet');
});

test('verjaardagen zijn dicht voor gasten en voor een verkeerd token', async () => {
  const G = await gezin();
  assert.equal((await api('/gezin/verjaardag/persoon', { code: G.code, token: G.gt, naam: 'x', dag: 1, maand: 1 })).status, 403);
  assert.equal((await fetch(BASE + '/api/foundation/gezin/' + G.code + '/verjaardagen', { headers: { Authorization: 'Bearer ' + G.gt } })).status, 403);
  assert.equal((await fetch(BASE + '/api/foundation/gezin/' + G.code + '/verjaardagen', { headers: { Authorization: 'Bearer nep' } })).status, 403);
});

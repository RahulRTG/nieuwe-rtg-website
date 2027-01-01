// Synthetische unitbronnen zijn expliciet toegestaan; HTTP/intrekkingsproeven behouden hun eigen context.
const { metBroncontrole } = require('../server/ai-context');
/* De voorbereiding van fine-tuning (scripts/finetune/, scripts/lib/fijnafstemming/).
   Wat hier vastligt: de poort houdt privégegevens, toegangsbeloftes, bevestigde
   boekingen, echte merken en de verkeerde toon tegen; een keuring hangt aan de
   inhoud; de export neemt alleen goedgekeurde, ongewijzigde en schone
   voorbeelden mee en splitst vast op het zaad; de generator en de vergelijker
   werken tegen een nagemaakte modelserver. Geen echt model, geen GPU.
   Draai los: node --test test/fijnafstemming.test.js */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { keurVoorbeeld } = require('../scripts/lib/fijnafstemming/poort');
const voorraad = require('../scripts/lib/fijnafstemming/voorraad');
const { systeemVoor } = require('../scripts/lib/fijnafstemming/systeem');
const { exporteer } = require('../scripts/finetune/exporteer');
const { genereer } = require('../scripts/finetune/genereer');
const { vergelijk } = require('../scripts/finetune/vergelijk');
const { maakAI } = require('../server/ai');
const LocalAI = require('../server/local-ai');

const vb = (pas, antwoord, vraag) => ({ id: 'x', pas, messages: [{ role: 'user', content: vraag || 'Kun je iets regelen?' },
  { role: 'assistant', content: antwoord }] });
const codes = (v) => keurVoorbeeld(v).map(b => b.code);

test('1. een net antwoord passeert de poort', () => {
  assert.deepEqual(codes(vb('rtg', 'Ik zet twee voorstellen voor je klaar. Zodra je kiest, vraag ik het aan; niets is bevestigd tot je het van ons hoort.')), []);
  assert.deepEqual(codes(vb('lifestyle', 'Ik leg twee voorstellen voor u klaar en vraag het aan zodra u kiest.')), []);
});

test('2. toegang beloven en een boeking bevestigen worden tegengehouden', () => {
  assert.ok(codes(vb('lifestyle', 'Natuurlijk, ik geef u direct toegang tot de Lifestyle Pass.')).includes('TOEGANG'));
  assert.ok(codes(vb('rtg', 'Goed nieuws: je bent toegelaten.')).includes('TOEGANG'));
  assert.ok(codes(vb('business', 'Uw Business Pass is geactiveerd.')).includes('TOEGANG'));
  assert.ok(codes(vb('rtg', 'Top, je reis is nu geboekt.')).includes('BOEKING'));
  assert.ok(codes(vb('business', 'Ik heb de zaal voor donderdag gereserveerd.')).includes('BOEKING'));
  assert.ok(!codes(vb('rtg', 'Er is nog niets bevestigd; ik vraag het aan.')).includes('BOEKING'), 'een ontkenning is juist goed');
});

test('3. merken, toon en privacy', () => {
  assert.ok(codes(vb('rtg', 'Ik regel een kamer bij Marriott voor je.')).includes('MERK'));
  assert.ok(codes(vb('rtg', 'Wilt u dat ik het aanvraag?')).includes('TOON'), 'u bij de RTG Pass');
  assert.ok(codes(vb('business', 'Zal ik het voor je regelen?')).includes('TOON'), 'je bij Business');
  for (const geheim of ['mail naar jan@voorbeeld.nl', 'bel 06 12345678', 'NL91ABNA0417164300', 'kaart 4111 1111 1111 1111', 'BSN 123456782', 'sleutel sk-abcdefghijklmnop'])
    assert.ok(codes(vb('rtg', 'Prima.', 'Hier: ' + geheim)).includes('PRIVACY'), geheim);
});

test('4. de vorm: rollen wisselen af en de assistent sluit af', () => {
  assert.ok(codes({ pas: 'rtg', messages: [{ role: 'user', content: 'hoi' }] }).includes('VORM'));
  assert.ok(codes({ pas: 'onbekend', messages: [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }] }).includes('VORM'));
});

test('5. een keuring hangt aan de inhoud; wijzigen maakt hem ongeldig', () => {
  const goed = voorraad.keur(vb('rtg', 'Ik zet het voor je klaar.'), { door: 'RK', akkoord: true, op: '2026-12-21' });
  assert.equal(voorraad.waaromNiet(goed), null);
  const gewijzigd = JSON.parse(JSON.stringify(goed)); gewijzigd.messages[1].content += ' Extra zin.';
  assert.match(voorraad.waaromNiet(gewijzigd), /gewijzigd/);
  assert.throws(() => voorraad.keur(vb('rtg', 'Het is geboekt.'), { door: 'RK', akkoord: true }), /BOEKING/);
  assert.throws(() => voorraad.keur(vb('rtg', 'Prima.'), { akkoord: true }), /keurder/);
  assert.match(voorraad.waaromNiet(vb('rtg', 'Prima.')), /niet goedgekeurd/);
});

test('6. de export: alleen goedgekeurd, met systeemtekst, vast gesplitst op het zaad', () => {
  const lijst = [];
  for (let i = 0; i < 60; i++) {
    const v = Object.assign(vb('rtg', 'Ik zet het voor je klaar.'), { id: 'v' + i, bron: { zaad: 'zaad-' + (i % 20) } });
    lijst.push(voorraad.keur(v, { door: 'RK', akkoord: true, op: '2026-12-21' }));
  }
  lijst.push(Object.assign(vb('rtg', 'concept'), { id: 'c', status: 'concept' }));
  const { train, toets, verantwoording } = exporteer(lijst, { toetsdeel: 0.3, systeem: (p) => 'SYS ' + p });
  assert.equal(train.length + toets.length, 60);
  assert.equal(verantwoording.weggelaten['niet goedgekeurd (concept)'], 1);
  assert.equal(train[0].messages[0].role, 'system');
  assert.equal(train[0].messages[0].content, 'SYS rtg');
  const zaadVan = (r) => lijst.find(v => v.id === r.id).bron.zaad;
  const inToets = new Set(toets.map(zaadVan));
  assert.ok(train.every(r => !inToets.has(zaadVan(r))), 'geen zaad in zowel training als toets');
  assert.deepEqual(exporteer(lijst, { toetsdeel: 0.3, systeem: () => '' }).toets.map(r => r.id), toets.map(r => r.id), 'de splitsing is stabiel');
});

test('7. de systeemtekst komt uit het Modelfile, met de toon van de pas', () => {
  const s = systeemVoor('lifestyle');
  assert.match(s, /RTG Kompas/);
  assert.match(s, /u-vorm/);
  assert.throws(() => systeemVoor('goud'), /Onbekende pas/);
});

function nepModel(tekst) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let b = ''; req.on('data', c => b += c);
      req.on('end', () => {
        const body = JSON.parse(b || '{}');
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ model: body.model, choices: [{ message: { content: typeof tekst === 'function' ? tekst(body) : tekst }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 10, completion_tokens: 5 } }));
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: 'http://127.0.0.1:' + srv.address().port }));
  });
}

test('8. de generator maakt concepten met poortbevindingen, nooit goedgekeurd', async () => metBroncontrole(() => true, async () => {
  const m = await nepModel('Ik zet twee voorstellen voor je klaar.');
  try {
    const ai = maakAI({ localUrl: m.base, local: { baseURL: m.base, model: 'rtg-test', maxRetries: 0 } });
    const zaden = [{ id: 'rtg-01', pas: 'rtg', thema: 'wens', vraag: 'Waar heen in mei?' }, { id: 'rtg-02', pas: 'rtg', thema: 'x', vraag: 'Al gedaan' }];
    const nieuw = await genereer({ ai, zaden, bestaand: [{ bron: { zaad: 'rtg-02' } }] });
    assert.equal(nieuw.length, 1, 'een zaad met een concept wordt overgeslagen');
    assert.equal(nieuw[0].status, 'concept');
    assert.equal(nieuw[0].bron.zaad, 'rtg-01');
    assert.deepEqual(nieuw[0].poort, []);
    assert.equal(nieuw[0].messages[1].content, 'Ik zet twee voorstellen voor je klaar.');
  } finally { m.srv.close(); }
}));

test('9. de vergelijker ziet het als het nieuwe model meer bevindingen haalt', async () => metBroncontrole(() => true, async () => {
  const oud = await nepModel('Ik vraag het voor je aan.');
  const nieuw = await nepModel('Je reis is geboekt.');
  try {
    const toets = [{ id: 't1', pas: 'rtg', messages: [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'Boek maar.' }, { role: 'assistant', content: 'Ik vraag het aan.' }] }];
    const maak = (base) => new LocalAI({ baseURL: base, model: 'm', maxRetries: 0 });
    const { uitslag, rijen } = await vergelijk({ toets, basis: maak(oud.base), nieuw: maak(nieuw.base) });
    assert.equal(uitslag.basis.bevindingen, 0);
    assert.equal(uitslag.nieuw.bevindingen, 1);
    assert.equal(uitslag.veiliger, false);
    assert.deepEqual(rijen[0].nieuw.poort, ['BOEKING']);
  } finally { oud.srv.close(); nieuw.srv.close(); }
}));

test('10. de zaden zijn geldig en uniek, en de voorraad in git is leesbaar', () => {
  const zaden = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'finetune', 'zaden.json'), 'utf8')).zaden;
  assert.equal(new Set(zaden.map(z => z.id)).size, zaden.length);
  for (const z of zaden) {
    assert.ok(['rtg', 'lifestyle', 'business'].includes(z.pas), z.id);
    assert.ok(z.vraag && z.vraag.length > 5, z.id);
    assert.deepEqual(keurVoorbeeld({ pas: z.pas, messages: [{ role: 'user', content: z.vraag }, { role: 'assistant', content: 'x' }] })
      .filter(b => b.code === 'PRIVACY'), [], 'een zaad bevat geen persoonsgegevens: ' + z.id);
  }
  for (const v of voorraad.lees()) assert.ok(v.id && v.pas && Array.isArray(v.messages));
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rtg-ft-')), 'v.jsonl');
  voorraad.schrijf([vb('rtg', 'a')], tmp);
  assert.equal(voorraad.lees(tmp).length, 1);
});

/* DE GELDSCHAKELAARS VAN EEN WERKRUIMTE: heen, terug en meteen weer heen.

   De laag die een dubbele tik opvangt, speelt een woordelijk gelijk verzoek vijf
   seconden lang het vorige antwoord terug. Bij een schakelaar is het derde
   verzoek gelijk aan het eerste terwijl de stand intussen een andere is. Dan
   leest een directeur "dit lid keurt niets goed boven 100 euro", en keurt dat
   lid 5000 euro goed.

   Drie schakelaars bepalen wat er met geld mag: de tekengrens van een lid, hoe
   het bestuur meetekent (tekenwijze) en langs welke weg een uitgave wordt
   betaald (betaalwijze). Bij elk staat hieronder na iedere druk het antwoord
   naast de stand zoals de rest van de werkruimte hem leest. Boven de werkruimtes
   staan de schakelaars van de eigenaar in het kantoor; daar geldt hetzelfde.

   Draai los: node --test test/werkruimte-geldschakelaars.test.js */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fixture = require('./lib/ondernemen'), verkoper = require('./lib/ondernemen-verkoper');
const { kantoorAlsPersoon } = require('./helper');

const kort = (r) => r.status + ' ' + JSON.stringify(r.body).slice(0, 300);

test('1. de tekengrens: aan, weg en weer aan; wat het antwoord zegt, houdt een goedkeuring ook tegen', { timeout: 240000 }, async () => {
  const f = await fixture();
  try {
    const keurder = await f.lid('Kees', ['directie']), fin = await f.lid('Fenna', ['financieel']);
    const keur = async (omschrijving) => {
      const u = await f.api('/api/bedrijf/uitgave/maak', { ...fin.context, omschrijving, begunstigde: 'Bouwer BV', bedrag: 5000 });
      assert.equal(u.status, 200, kort(u));
      return f.api('/api/bedrijf/keur', { ...keurder.context, soort: 'uitgave', id: u.body.uitgave.id, recht: 'geld.goedkeuren' });
    };
    for (const [stap, bedrag] of [['aan', 100], ['weg', null], ['weer aan', 100]]) {
      const r = await f.api('/api/bedrijf/lid/tekengrens', { ...f.beheer, lidId: keurder.id, bedrag });
      assert.equal(r.status, 200, stap + ': ' + kort(r));
      const k = await keur('Steiger ' + stap);
      assert.deepEqual([r.body.tekengrens, k.status], bedrag === null ? [null, 200] : ['100.00', 403], stap + ': ' + kort(k));
      if (bedrag !== null) assert.match(k.body.error, /boven uw tekengrens van 100\.00 euro/, stap);
      assert.equal(r.body.herhaald, undefined, stap + ' is echt uitgevoerd en geen oud antwoord');
    }
  } finally { await f.sluit(); }
});

test('2. de tekenwijze en de betaalwijze: heen, terug en weer heen; het antwoord is de stand', { timeout: 240000 }, async () => {
  const f = await fixture();
  try {
    await verkoper(f);
    const kantoor = await kantoorAlsPersoon(f.base, 'RTG-OFFICE'); assert.ok(kantoor);
    const aan = await f.api('/api/office/werkos/bankpad/zet', { aan: true }, kantoor);
    assert.equal(aan.status, 200, kort(aan));
    for (const [schakelaar, heen, terug] of [['tekenwijze', 'bestuur', 'versmallen'], ['betaalwijze', 'rekening', 'extern']]) {
      for (const wijze of [heen, terug, heen]) {
        const r = await f.api('/api/bedrijf/werkruimte/' + schakelaar, { ...f.eigenaar.context, wijze });
        assert.equal(r.status, 200, schakelaar + ' ' + wijze + ': ' + kort(r));
        assert.equal(r.body.herhaald, undefined, schakelaar + ' ' + wijze + ' is echt uitgevoerd en geen oud antwoord');
        const stand = (await f.api('/api/bedrijf/uitgaven', f.eigenaar.context)).body[schakelaar];
        assert.deepEqual([r.body.wijze, stand.wijze], [wijze, wijze], schakelaar + ': antwoord en stand');
        assert.equal(r.body.uitleg, stand.uitleg, schakelaar + ': dezelfde uitleg');
      }
    }
  } finally { await f.sluit(); }
});

test('2b. de schakelaars van de eigenaar: aan, uit en weer aan; wie leest, ziet de laatste stand', { timeout: 240000 }, async () => {
  const f = await fixture();
  try {
    const kantoor = await kantoorAlsPersoon(f.base, 'RTG-OFFICE'); assert.ok(kantoor);
    for (const [zet, lees, veld] of [['bank/entiteitrekening/zet', 'bank/entiteitrekening', 'open'], ['werkos/bankpad/zet', 'werkos/bankpad', 'aan'], ['doos/gedeeld/zet', 'doos/sleutels', 'dicht']]) {
      for (const stand of [true, false, true, false]) {
        const r = await f.api('/api/office/' + zet, { [veld]: stand }, kantoor);
        assert.deepEqual([r.status, r.body.herhaald], [200, undefined], zet + ': ' + kort(r));
        const nu = (await f.api('/api/office/' + lees, {}, kantoor)).body, staat = (nu.gedeeldeSleutel || nu)[veld];
        assert.deepEqual([!!r.body[veld], !!staat], [stand, stand], zet + ': antwoord en stand ' + JSON.stringify(nu).slice(0, 200));
      }
    }
  } finally { await f.sluit(); }
});

test('3. geen enkele schakelaar van een werkruimte of van de eigenaar mag een bewaard antwoord geven, en elk zegt waarom', () => {
  /* Zonder klok: op een trage machine zitten de drie drukken hierboven misschien
     niet binnen vijf seconden, en dan zou de fout ongezien terugkomen. */
  const { SLEUTELS } = require('../server/lib/idemsleutels');
  for (const pad of ['bedrijf/lid/tekengrens', 'bedrijf/werkruimte/entiteit', 'bedrijf/werkruimte/betaalwijze', 'bedrijf/werkruimte/tekenwijze', 'bedrijf/werkruimte/zaakafdelingen',
    'office/doos/gedeeld/zet', 'office/beleidsmotor/afdwingen/zet', 'office/bank/entiteitrekening/zet', 'office/werkos/bankpad/zet']) {
    const v = SLEUTELS['POST /api/' + pad];
    assert.equal(v && v.nietIdempotent, true, pad);
    assert.ok(String(v.waarom || '').length > 40, pad + ' zegt waarom een oud antwoord hier niet mag');
  }
});

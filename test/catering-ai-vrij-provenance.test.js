/* De allergie-uitwijk mag nooit als een onherkenbaar chefantwoord worden
   bewaard. Deze kleine routeproef injecteert een kapotte aanbieder én een
   nog aanwezige aanbieder in de strikte stand: in beide gevallen blijft alleen
   de gelabelde regelkaart over. Draai los:
   node --test test/catering-ai-vrij-provenance.test.js */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const monteerCatering = require('../server/routes/supplier/events/catering');

const ALT_IDEE = { noten: ['krokant van pompoenpitten'] };
const REGEL_HERKOMST = {
  ai: false, modus: 'regels', bron: 'allergie-regelkaart', handmatig: true, chefControleNodig: true
};

function maakRoute(anthropic) {
  let allergieAlternatief;
  let bewaard = 0;
  const events = [{
    id: 'event-1', name: 'Proefavond', catering: { mode: 'menu', itemIds: [] },
    allergies: [{ id: 'allergeen-1', allergen: 'noten', count: 2, alternative: null }]
  }];
  const app = {
    post(pad, ...handlers) {
      if (pad === '/api/supplier/event/allergy/alt') allergieAlternatief = handlers.at(-1);
    }
  };
  monteerCatering({
    anthropic, app,
    eventsZaak: { ALT_IDEE, cateringDishes: () => [{ name: 'Proefgerecht', allergens: ['noten'] }],
      eventCovers: () => 2, runItem: () => ({}), sortRunsheet: () => {} },
    crypto: { randomBytes: () => ({ toString: () => 'id' }) },
    logActivity: () => {}, managerOnly: () => true,
    save: () => { bewaard++; },
    sseToSupplier: () => {}, supplierAuth: () => {}
  });
  assert.equal(typeof allergieAlternatief, 'function', 'de alternatiefroute is gemount');

  return {
    events,
    bewaard: () => bewaard,
    async vraagAlternatief() {
      let status = 200;
      let body;
      const req = {
        body: { id: 'event-1', allergyId: 'allergeen-1' },
        actor: { id: 'kok-1' },
        supplier: { code: 'PROEF', name: 'Proefkeuken', events }
      };
      const res = {
        status(code) { status = code; return this; },
        json(antwoord) { body = antwoord; return this; }
      };
      await allergieAlternatief(req, res);
      return { status, body };
    }
  };
}

async function metAiVrij(waarde, werk) {
  const oud = process.env.RTG_AI_UIT;
  if (waarde == null) delete process.env.RTG_AI_UIT;
  else process.env.RTG_AI_UIT = waarde;
  try { return await werk(); }
  finally {
    if (oud == null) delete process.env.RTG_AI_UIT;
    else process.env.RTG_AI_UIT = oud;
  }
}

test('providerfout bewaart alleen de regelkaart met handmatige chefcontrole', { concurrency: false }, async () => {
  let aanroepen = 0;
  const route = maakRoute({ messages: { create: async () => {
    aanroepen++;
    throw new Error('provider tijdelijk niet bereikbaar');
  } } });

  await metAiVrij(null, async () => {
    const r = await route.vraagAlternatief();
    assert.equal(r.status, 200);
    assert.equal(aanroepen, 1, 'de normale route mocht de provider proberen');
    assert.deepEqual(r.body.alternative.herkomst, REGEL_HERKOMST);
    assert.deepEqual(r.body.event.allergies[0].alternative.herkomst, REGEL_HERKOMST,
      'de opgeslagen variant kan niet van haar bron worden losgemaakt');
    assert.equal(r.body.ai, false);
    assert.equal(r.body.modus, 'regels');
    assert.equal(r.body.bron, 'allergie-regelkaart');
    assert.equal(r.body.handmatig, true);
    assert.match(r.body.alternative.desc, /geen veiligheidsbevestiging.*chef.*controle/i);
    assert.equal(route.bewaard(), 1);
  });
});

test('RTG_AI_UIT slaat ook een nog aanwezige provider over', { concurrency: false }, async () => {
  let aanroepen = 0;
  const route = maakRoute({ messages: { create: async () => {
    aanroepen++;
    return { content: [{ type: 'text', text: '{"name":"modelgerecht","desc":"modeltekst"}' }] };
  } } });

  await metAiVrij('1', async () => {
    const r = await route.vraagAlternatief();
    assert.equal(r.status, 200);
    assert.equal(aanroepen, 0, 'de strikte stand voert geen modelinference uit');
    assert.deepEqual(r.body.alternative.herkomst, REGEL_HERKOMST);
    assert.doesNotMatch(r.body.alternative.name, /modelgerecht/i);
  });
});

'use strict';
// Expliciete toestemming voor de synthetische bron; bestaande HTTP-controles blijven gelden.
const { metBroncontrole } = require('../server/ai-context');
const test = require('node:test');
const assert = require('node:assert/strict');
test('3. een bestaande coachgeschiedenis blijft intact bij modeluitval en de harde AI-vrije stand', async () => {
  const { maakBijles } = require('../server/kern/bijles');
  const oudeStand = process.env.RTG_AI_UIT;
  process.env.RTG_AI_UIT = '0';
  const opslag = {};
  let bewaard = 0, aangeroepen = 0, antwoord = 'Probeer eerst 8 + 2.';
  const motor = maakBijles({ winkel: () => opslag, save: () => { bewaard++; },
    schoon: tekst => String(tekst || '').trim(),
    anthropic: { messages: { create: async () => {
      aangeroepen++;
      if (antwoord instanceof Error) throw antwoord;
      return { content: [{ text: antwoord }] };
    } } }
  });
  try {
    assert.equal((await metBroncontrole(() => true, () => motor.vraag({ sleutel: 'kind', tekst: 'Hoe reken ik 8 + 5?' }))).ai, true);
    const gevuld = motor.gesprek('kind');
    assert.equal(gevuld.beurten.length, 2);
    assert.deepEqual(gevuld.beurten.map(b => [b.rol, b.tekst]), [
      ['user', 'Hoe reken ik 8 + 5?'], ['rahul', 'Probeer eerst 8 + 2.']
    ]);
    assert.equal(bewaard, 1);
    const voor = structuredClone(opslag);
    for (antwoord of [new Error('provider niet bereikbaar'), '']) {
      for (const sleutel of ['kind', 'ouder']) {
        const uit = await metBroncontrole(() => true, () => motor.vraag({ sleutel, tekst: 'Deze onbeantwoorde vraag niet bewaren.' }));
        assert.equal(uit.bewaarAlsCoachbeurt, false);
        assert.deepEqual(opslag, voor, 'ook in het geheugen mag een mislukte modelbeurt niets achterlaten');
        assert.equal(bewaard, 1);
      }
    }
    process.env.RTG_AI_UIT = '1';
    const aanroepenVoor = aangeroepen;
    antwoord = 'Mag niet worden gebruikt.';
    assert.equal((await metBroncontrole(() => true, () => motor.vraag({ sleutel: 'kind', tekst: 'Een vrije vraag zonder AI.' }))).handmatig, true);
    assert.equal(aangeroepen, aanroepenVoor);
    assert.deepEqual(motor.gesprek('kind'), gevuld);
    assert.deepEqual(motor.gesprek('ouder').beurten, [], 'de ouder leest niet de daadwerkelijk gevulde kindgeschiedenis');
    assert.deepEqual(opslag, voor, 'alleen lezen maakt ook geen leeg dossier');
    assert.equal(bewaard, 1);
  } finally {
    if (oudeStand === undefined) delete process.env.RTG_AI_UIT;
    else process.env.RTG_AI_UIT = oudeStand;
  }
});

function motorFixture() {
  const opslag = {}; let binnen, vrij, invoer, oproepen = 0;
  const gestart = new Promise(r => { binnen = r; });
  const wacht = new Promise(r => { vrij = r; });
  const motor = require('../server/kern/bijles').maakBijles({ winkel: () => opslag, save() {},
    schoon: v => String(v || ''), anthropic: { messages: { async create(v) {
      invoer = v; oproepen++; binnen(); await wacht;
      return { content: [{ text: 'Late uitleg' }] };
    } } } });
  return { motor, gestart, vrij, invoer: () => invoer, oproepen: () => oproepen };
}
test('wissen tijdens een bijlesantwoord stopt opslag en uitlevering', async () => {
  const f = motorFixture();
  const bezig = metBroncontrole(() => true, () => f.motor.vraag({ sleutel: 'kind', tekst: 'Een vraag' }));
  const geweigerd = assert.rejects(bezig, { code: 'AI_CONTEXT_GEWIJZIGD' });
  await f.gestart; f.motor.wisGesprek('kind'); f.vrij();
  await geweigerd;
  assert.deepEqual(f.motor.gesprek('kind').beurten, []);
});
test('automatische profielnaam gaat niet naar de bijlesprovider', async () => {
  const f = motorFixture();
  const bezig = metBroncontrole(() => true, () => f.motor.vraag({ sleutel: 'kind', naam: 'PRIVE-NAAM', tekst: 'Een vraag' }));
  await f.gestart; f.vrij(); await bezig;
  assert.doesNotMatch(f.invoer().system, /PRIVE-NAAM/);
});

test('vraagontvangst bindt invoer en verdwijnt met het gesprek', async () => {
  const f = motorFixture();
  const invoer = { sleutel: 'kind', tekst: 'Een vraag', herhaal: 'ontvangst-123' };
  const eerste = metBroncontrole(() => true, () => f.motor.vraag(invoer));
  await f.gestart;
  const tweede = metBroncontrole(() => true, () => f.motor.vraag(invoer));
  f.vrij();
  const a = await eerste;
  assert.deepEqual(await tweede, a);
  assert.equal(f.oproepen(), 1);
  assert.equal(f.motor.gesprek('kind').beurten.length, 2);
  assert.deepEqual(await metBroncontrole(() => true, () => f.motor.vraag(invoer)), a);
  await assert.rejects(metBroncontrole(() => true, () => f.motor.vraag({ ...invoer, tekst: 'Andere vraag' })), { status: 409 });
  f.motor.wisGesprek('kind');
  assert.deepEqual(f.motor.gesprek('kind').beurten, []);
  assert.equal((await metBroncontrole(() => true, () => f.motor.vraag(invoer))).ai, true);
  assert.equal(f.motor.gesprek('kind').beurten.length, 2);
});

test('wachtende herhaling hercontroleert haar eigen bevoegdheid', async () => {
  const { inContext } = require('../server/ai-context');
  const f = motorFixture();
  const invoer = { sleutel: 'kind', tekst: 'Een vraag', herhaal: 'ontvangst-wacht' };
  const eerste = metBroncontrole(() => true, () => f.motor.vraag(invoer));
  await f.gestart;
  let geldig = true;
  const req = { session: { key: 'kind' }, documentAuthority: () => geldig };
  const tweede = inContext({ req }, () => metBroncontrole(() => true, () => f.motor.vraag(invoer)));
  const afgewezen = assert.rejects(tweede, { code: 'AI_BEVOEGDHEID_INGETROKKEN' });
  geldig = false; f.vrij();
  assert.equal((await eerste).ai, true);
  await afgewezen;
  assert.equal(f.oproepen(), 1);
});

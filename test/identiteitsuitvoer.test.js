'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const maak = require('../server/kern/identiteit/identiteitsuitvoer');
const contextVan = (authority = () => true) => { authority.ververs = async () => authority(); return { authority }; };

test('uitvoer vraagt uitsluitend de eigenaar om de aangemelde persoon', async () => {
  const namen = { 'user-1': { Valk: 'Eigen etiket' }, 'user-2': { Valk: 'GEHEIM-ANDER' } };
  const sleutels = [];
  const bron = value => key => { sleutels.push(key); return value; };
  const uitvoer = maak({ kern: {
    naamlaag: { delen: { uitvoer: bron([]) }, kaartVoor: key => { sleutels.push(key); return namen[key]; } },
    metierBewijs: { mijnToestemmingen: bron({ toestemmingen: [] }) },
    rtgid: { inzage: bron({ status: 200, sessies: [], machtigingen: [] }) },
    toestellen: { lijst: bron([]) },
    commercieel: { standVan: bron({ soorten: [] }), geschiedenisVan: bron({ geschiedenis: [] }) }
  } });
  const uit = await uitvoer('user-1', contextVan());
  assert.equal(sleutels.length, 7);
  assert.ok(sleutels.every(key => key === 'user-1'));
  assert.deepEqual(uit.ontbrekendeBronnen, []);
  assert.equal(uit.volledig, false, 'een begrensde projectie is geen volledig dossier');
  assert.doesNotMatch(JSON.stringify(uit), /GEHEIM-ANDER/);
  uit.bronnen.eigenNamen.gegevens.Valk = 'Gewijzigd';
  assert.equal(namen['user-1'].Valk, 'Eigen etiket');
});

test('ontbrekende bron, foutantwoord en uitzondering blijven zichtbaar zonder foutinhoud', async () => {
  const uit = await maak({ kern: {
    naamlaag: { kaartVoor() { throw new Error('GEHEIM-DIAGNOSE'); } },
    rtgid: { inzage: async () => ({ status: 503, error: 'GEHEIM-DIAGNOSE' }) }
  } })('user-1', contextVan());
  assert.equal(uit.ontbrekendeBronnen.length, 7);
  assert.doesNotMatch(JSON.stringify(uit), /GEHEIM-DIAGNOSE/);
  for (const bron of Object.values(uit.bronnen)) {
    assert.equal(bron.beschikbaar, false);
    assert.equal('gegevens' in bron, false);
  }
});

test('sessie-intrekking tijdens bronlezing stopt verdere bronnen en alle uitlevering', async () => {
  let geldig = true, volgendeGelezen = false;
  const lees = maak({ kern: {
    naamlaag: { async kaartVoor() { geldig = false; return { Valk: 'PRIVE-NAAM' }; } },
    metierBewijs: { mijnToestemmingen() { volgendeGelezen = true; return {}; } }
  } });
  const uit = await lees('user-1', contextVan(() => geldig));
  assert.equal(uit.status, 401);
  assert.equal(volgendeGelezen, false);
  assert.doesNotMatch(JSON.stringify(uit), /PRIVE-NAAM/);
  assert.equal((await lees('user-1')).status, 401);
});

for (const variant of ['ingetrokken', 'storing', 'onbekend', 'vervang-authority', 'vervang-ververs', 'ontbreekt', 'ongeldig'])
test('uitvoer stopt op gedeelde broncontrole: ' + variant, async () => {
  let geldig = true, volgende = 0, gelezen = 0;
  const context = contextVan();
  context.authority.ververs = async () => {
    if (!geldig && variant === 'storing') throw Error('PRIVE-DIAGNOSE');
    if (!geldig && variant === 'onbekend') return undefined;
    return geldig;
  };
  if (variant === 'ontbreekt') delete context.authority.ververs;
  if (variant === 'ongeldig') context.authority.ververs = true;
  const uitvoer = maak({ kern: { naamlaag: {
    delen: { uitvoer: async () => {
      gelezen++;
      if (variant === 'vervang-authority') context.authority = contextVan().authority;
      else if (variant === 'vervang-ververs') context.authority.ververs = async () => true;
      else geldig = false;
      return { naam: 'PRIVE-NAAM' };
    } }, kaartVoor: () => { volgende++; return {}; }
  } } });
  const uit = await uitvoer('user-1', context);
  assert.equal(uit.status, 401, 'geen uitvoer zonder oorspronkelijke actuele bevoegdheid');
  assert.equal(volgende, 0, 'geen volgende persoonlijke bron na geweigerde controle');
  assert.equal(gelezen, ['ontbreekt', 'ongeldig'].includes(variant) ? 0 : 1);
  assert.doesNotMatch(JSON.stringify(uit), /PRIVE-/);
});

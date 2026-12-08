/* De deterministische samensteller. Geen model, geen geheime mensscore en geen
   toegangsmutatie: alleen een stabiele presentatie van reeds toegestane apps. */
'use strict';

const GOAL_CAPABILITIES = Object.freeze({
  dagelijks_leven: ['leven', 'berichten', 'sociaal', 'geldcommand'],
  reizen: ['reizen', 'ov', 'flits'],
  talent_ontwikkelen: ['connect', 'library', 'podium'],
  ondernemen: ['onderneming', 'werkos', 'commerce'],
  werken_en_leren: ['loopbaan', 'werkos', 'connect'],
  ondersteuning: ['foundationzorg', 'leven', 'berichten'],
  bijdragen: ['connect', 'podium', 'sociaal']
});

function maak({ catalog, preferences, contextRef, subjectRef, authorityRevision, catalogVersion, now, hash }) {
  const p = preferences;
  const perId = new Map(catalog.map(x => [x.id, x]));
  const punten = new Map(catalog.map((x, i) => [x.id, 1000 - i]));
  const prioriteit = new Map(catalog.map(x => [x.id, 0]));
  const reasons = new Map(catalog.map(x => [x.id, 'available']));
  for (const doel of p.goals) for (const id of GOAL_CAPABILITIES[doel] || []) if (perId.has(id)) {
    punten.set(id, (punten.get(id) || 0) + 10000);
    prioriteit.set(id, (prioriteit.get(id) || 0) + 10);
    reasons.set(id, 'active_goal');
  }
  for (const id of p.pinnedCapabilities) if (perId.has(id)) {
    punten.set(id, (punten.get(id) || 0) + 100000);
    prioriteit.set(id, (prioriteit.get(id) || 0) + 100);
    reasons.set(id, 'user_selected');
  }
  const verborgen = new Set(p.hiddenSuggestions);
  const volgorde = [...catalog].sort((a, b) => (punten.get(b.id) - punten.get(a.id)) || a.id.localeCompare(b.id));
  // Per verzoek groeperen: geen gedeelde cache van personen of bevoegdheden.
  // De eerdere comparator filterde de hele catalogus bij elke vergelijking.
  const perWereld = new Map(), wereldScore = new Map();
  for (const c of volgorde) {
    if (verborgen.has(c.id)) continue;
    if (!perWereld.has(c.world)) perWereld.set(c.world, []);
    perWereld.get(c.world).push({ id: c.id, name: c.name, url: c.url, reason: reasons.get(c.id) });
    wereldScore.set(c.world, (wereldScore.get(c.world) || 0) + (prioriteit.get(c.id) || 0));
  }
  const worldOrder = [...p.worldOrder];
  if (p.worldOrderMode === 'auto') worldOrder.sort((a, b) =>
    (wereldScore.get(b) || 0) - (wereldScore.get(a) || 0) || p.worldOrder.indexOf(a) - p.worldOrder.indexOf(b));
  const worlds = worldOrder.map(world => ({
    id: world,
    capabilities: perWereld.get(world) || []
  })).filter(w => w.capabilities.length);
  const basis = { schemaVersion: 1, subjectRef, contextRef, catalogVersion,
    preferenceVersion: p.revision || 0, authorityRevision, layout: p.layout,
    goals: [...p.goals], worlds, availableCatalog: true, catalogComplete: false };
  return { ...basis, compositionVersion: 'c_' + hash(JSON.stringify(basis)).slice(0, 16), generatedAt: now() };
}

module.exports = { GOAL_CAPABILITIES, maak };

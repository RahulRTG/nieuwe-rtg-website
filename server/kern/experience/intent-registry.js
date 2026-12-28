/* De platformbrede woordenlijst voor acties. Surfaces, Search en Rahul mogen
   alleen een versie uit dit register aanbieden. De handler blijft bij de
   runtime-adapter; metadata en bevoegdheid staan hier op één plek. */
'use strict';

const { diepBevries } = require('./contract');
const { kopie } = require('./canon');

const livingWorld = Object.fromEntries(Object.keys(require('../living-world/actions').definitions).map(action => {
  const id = 'living-world.' + action;
  return [id, { id, version: 1, runtime: 'living-world', worlds: ['living', 'travel', 'work'],
    required: [], optional: [], confirmation: 'REQUIRED', authority: ['living-world.act'],
    evidence: 'REQUIRED', consequence: 'DOMAIN_TRUTH' }];
}));
const DEFINITIES = diepBevries({
  __proto__: null,
  'workos.command.execute': {
    id: 'workos.command.execute', version: 1, runtime: 'workos.command', internal: true,
    worlds: ['work'], required: [], optional: ['bedoeling', 'regelsVersie', 'regelVoorstel'], confirmation: 'REQUIRED',
    authority: ['workos.command.execute'], evidence: 'REQUIRED', consequence: 'DOMAIN_TRUTH'
  },
  'network.plan.save': {
    id: 'network.plan.save', version: 1, runtime: 'mall.lists',
    worlds: ['living', 'travel', 'work', 'foundation'],
    required: ['title', 'choices'], optional: [], confirmation: 'REQUIRED',
    authority: ['network.plan.save'], evidence: 'REQUIRED', consequence: 'DOMAIN_TRUTH'
  },
  ...livingWorld,
  'attention.acknowledge': {
    id: 'attention.acknowledge', version: 1, runtime: 'experience.attention',
    worlds: ['living', 'travel', 'work', 'foundation'],
    required: ['attentionId'], optional: [], confirmation: 'REQUIRED',
    authority: ['attention.acknowledge'], evidence: 'REQUIRED',
    consequence: 'EXPERIENCE_STATE'
  },
  'schedule.item.create': {
    id: 'schedule.item.create', version: 1, runtime: 'agenda',
    worlds: ['living', 'travel', 'work', 'foundation'],
    required: ['title', 'date'], optional: ['time', 'note'], confirmation: 'REQUIRED',
    authority: ['schedule.item.create'], evidence: 'REQUIRED',
    consequence: 'DOMAIN_TRUTH'
  }
});

function haal(intent, version) {
  const d = DEFINITIES[String(intent || '')];
  return d && Number(version || 1) === d.version ? d : null;
}

function publiek() { return Object.values(DEFINITIES).filter(d => !d.internal).map(kopie); }

module.exports = { DEFINITIES, haal, publiek };

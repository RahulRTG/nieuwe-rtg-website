/* The social owner decides whether a pair is connected. Callers must supply
   current authoritative collections; a contact never grants object access. */
'use strict';
const actief = c => !!(c && c.status === 'accepted' && (!c.voogdWacht || c.voogdWacht.length === 0));
const geblokkeerd = (blocks, a, b) => blocks.some(x => (x.door === a && x.doel === b) || (x.door === b && x.doel === a));
function overdracht(data, a, b) {
  if (!a || !b || a === b || !Array.isArray(data.connections) || !Array.isArray(data.blocks) ||
      !data.connectionBlocks || typeof data.connectionBlocks !== 'object' || Array.isArray(data.connectionBlocks)) return false;
  if (geblokkeerd(data.blocks, a, b) || data.connectionBlocks[a]?.[b] || data.connectionBlocks[b]?.[a]) return false;
  return actief(data.connections.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a)));
}
module.exports = { actief, geblokkeerd, overdracht };

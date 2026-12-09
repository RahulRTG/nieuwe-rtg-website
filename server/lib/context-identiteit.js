/* Stabiele contextidentiteit, zonder domeinlezingen, opslag of autorisatie.
   De aanroeper kiest bindings en scope; dit object verleent geen bevoegdheid. */
'use strict';
const { hash, kopie } = require('./experience-canon');

function contextBasis(crypto, key, world, type, label, bindings, authorityScope) {
  const b = bindings || {};
  const actor = 'actor_' + hash(crypto, String(key || '')).slice(0, 20);
  return Object.freeze({
    id: 'ctx_' + hash(crypto, { world, type, actor, bindings: b }).slice(0, 20),
    world, type, label: String(label || world), bindings: kopie(b),
    authorityScope: Object.freeze([...authorityScope])
  });
}

module.exports = contextBasis;

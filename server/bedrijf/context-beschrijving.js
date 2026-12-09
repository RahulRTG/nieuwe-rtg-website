/* WerkOS bezit de beschrijving van zijn werkruimte en lidmaatschap.
   De broker activeert die pas na zijn bestaande actuele domeinpoort. */
'use strict';
const contextBasis = require('../lib/context-identiteit');
const { hash } = require('../lib/experience-canon');

/* Beschrijving NA de bestaande WerkOS-poort, geen nieuwe contextactivatie.
   Dit object krijgt geen privé-actierechten. Alleen de broker kan het binnen
   zijn actuele WorkOS-commit tijdelijk als zakelijke context activeren. */
module.exports = ({ crypto, key, workspace, member, roles, rights, readOnly }) => {
  if (!key || !workspace || !workspace.code || !member || !member.id) return null;
  const context = contextBasis(crypto, key, 'work', 'workspace', workspace.naam, {
    workspace: { domain: 'work', type: 'workspace', id: String(workspace.code) },
    membership: { domain: 'work', type: 'membership', id: String(member.id) }
  }, []);
  return { ...context, authorizationClaim: false, brokerEnabled: false,
    authoritySource: 'workos.roles',
    authorityRevision: 'a_' + hash(crypto, { context: context.id,
      roles: [...new Set(roles || [])].sort(), rights: [...new Set(rights || [])].sort(),
      readOnly: !!readOnly }).slice(0, 20) };
};

/* Context is server-afgeleid en first-class. De browser mag een context-id
   kiezen uit deze lijst, maar nooit zelf bindings of authority verzinnen. */
'use strict';

const { hash, kopie } = require('./canon');

function contextBasis(crypto, key, world, type, label, bindings, authorityScope) {
  const b = bindings || {};
  const actor = 'actor_' + hash(crypto, String(key || '')).slice(0, 20);
  return Object.freeze({
    id: 'ctx_' + hash(crypto, { world, type, actor, bindings: b }).slice(0, 20),
    world, type, label: String(label || world), bindings: kopie(b),
    authorityScope: Object.freeze([...authorityScope])
  });
}

module.exports = function maakContexten({ kern, crypto }) {
  const werkScope = new (require('node:async_hooks').AsyncLocalStorage)();
  function huidigeWerkScope() {
    const s = werkScope.getStore();
    if (s && !s.open) throw new Error('De zakelijke Experience-context is gesloten.');
    return s || null;
  }
  // Interne binding NA de WorkOS-poort en BINNEN de collectiecommit. Dit is
  // geen account-/tenantcontrole en verleent op zichzelf geen toegang.
  function metWerkruimte(key, g, werk) {
    if (werkScope.getStore()) throw new Error('Geen geneste zakelijke Experience-context.');
    if (!g || !g.w || !g.w.code || !g.l || !g.l.id || g.l.rtgKey !== key ||
        g.l.status !== 'actief' || g.directie || !Array.isArray(g.rechten))
      throw new Error('Een persoonlijk gebonden actuele WorkOS-context is vereist.');
    const beschrijving = module.exports.werkruimteBeschrijving({ crypto, key,
      workspace: g.w, member: g.l, rights: g.rechten, readOnly: g.alleenLezen });
    const kan = require('../../bedrijf/handeling-lijst').beschikbareHandelingen(g).length > 0;
    const context = Object.freeze({ ...beschrijving, authorizationClaim: true, brokerEnabled: kan,
      authorityScope: Object.freeze(kan ? ['world.read', 'workos.command.execute'] : ['world.read']) });
    const s = { key, g, context, open: true };
    return werkScope.run(s, () => {
      try {
        const uit = werk(context);
        if (uit && typeof uit.then === 'function') {
          Promise.resolve(uit).catch(() => {});
          throw new Error('De zakelijke Experience-context vereist synchrone uitvoering.');
        }
        return uit;
      } finally { s.open = false; }
    });
  }
  /* Een context overleeft een nieuwe codenaam en lekt die naam niet in zijn
     identiteit. De sessiesleutel is server-side en wordt alleen gehasht. */
  function basis(key, world, type, label, bindings) {
    return contextBasis(crypto, key, world, type, label, bindings,
      ['world.read', 'attention.acknowledge', 'schedule.item.create', 'network.plan.save']
        .concat(['living','travel','work'].includes(world) ? ['living-world.act'] : []));
  }

  function travel(key) {
    const algemeen = basis(key, 'travel', 'journey', 'Alle reizen', {});
    try {
      const beeld = kern.mijnReizen(key) || {};
      const reizen = (beeld.reizen || []).map(r => basis(key, 'travel', 'journey',
        r.bestemming || 'Reis', { journey: { domain: 'travel', type: 'journey', id: String(r.id) } }));
      return [algemeen].concat(reizen);
    } catch (e) { return [algemeen]; }
  }

  function voor(key, world) {
    const w = String(world || '').toLowerCase();
    const zakelijk = huidigeWerkScope();
    if (zakelijk) return zakelijk.key === key && w === 'work' ? [zakelijk.context] : [];
    if (w === 'travel') return travel(key);
    if (w === 'work') return [basis(key, w, 'workspace', 'Mijn werk', {})];
    if (w === 'foundation') return [basis(key, w, 'participant', 'Mijn ontwikkeling', {})];
    if (w === 'living') return [basis(key, w, 'person', 'Mijn leven', {})];
    return [];
  }

  function kies(key, world, gevraagd) {
    const lijst = voor(key, world);
    return lijst.find(c => c.id === gevraagd) || lijst[0] || null;
  }

  return { voor, kies, metWerkruimte, huidigeWerkruimte: () => huidigeWerkScope()?.g || null };
};

/* Beschrijving NA de bestaande WerkOS-poort, geen nieuwe contextactivatie.
   Tot de zakelijke brokerketen is aangesloten krijgt dit beschrijvende object
   geen van de privé-actierechten en staat het niet in voor()/kies(). */
module.exports.werkruimteBeschrijving = ({ crypto, key, workspace, member, roles, rights, readOnly }) => {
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

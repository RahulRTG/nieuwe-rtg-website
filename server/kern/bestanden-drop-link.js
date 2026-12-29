/* Bestanden owns the offer; Link supplies only its existing short-lived code.
   Inspecting this code never accepts, grants, executes or writes a receipt. */
'use strict';
const C = require('./bestanden-drop-contract');
module.exports = ({ drop }) => {
  const inspect = require('./bestanden-drop-link-inspect')({ drop });
  return {
    id: 'bestanden.inspectie', wat: 'RTG Drop-proefdocument', uitgever: ['lid'],
    aanvaarder: ['lid'],
    ttlMs: 120000, eenmalig: false, alleenInspectie: true,
    async lees(input, issuer) {
      const { handeling, ...reference } = input;
      if (!C.schema('offer', reference) || reference.expectedVersion < 1)
        return C.error(400, 'drop_link_reference_invalid', 'Deze overdrachtsverwijzing is ongeldig.');
      const ctx = issuer.documentContext, key = issuer.key;
      const valid = () => ctx && ctx.key === key && typeof ctx.authority === 'function' && ctx.authority() === true;
      if (!valid()) return C.error(401, 'drop_session', 'Meld u opnieuw aan.');
      const r = await drop.execute(key, 'inspect', { intentId: reference.intentId }, valid, ctx.sessionBinding);
      if (!valid()) return C.error(401, 'drop_session', 'Uw sessie is veranderd.');
      if (r.error && r.status >= 500) return r;
      const i = r.intent;
      if (r.ok !== true || r.enabled !== true || !i || i.role !== 'sender' || i.status !== 'OFFERED' ||
          !C.supported(i) || i.intentId !== reference.intentId || i.version !== reference.expectedVersion ||
          i.confirmationDigest !== reference.confirmationDigest) return C.missing();
      return reference;
    },
    beschrijf: () => ({ wat: 'RTG Drop-proefdocument', waarom: 'Alleen inspectie; bevestiging blijft bij Bestanden.', gegevens: [] }),
    async inspect(reference, viewer) {
      if (viewer?.soort !== 'lid' || viewer.documentContext?.key !== viewer.key) return C.missing();
      const r = await inspect(reference, viewer.documentContext);
      if (r.ok !== true) return r;
      return { ok: true, vervolg: 'drop.inspectie', kaart: {
        handeling: 'bestanden.inspectie', wat: r.card.title, waarom: r.card.consequence,
        gegevens: [], velden: [{ naam: 'Recht', waarde: r.card.verb === 'REQUEST' ? 'Verzoek aannemen, zonder gegevensverstrekking' : r.card.verb === 'COPY' ? 'Zelfstandige, niet-intrekbare kopie na afzonderlijke bevestiging' : 'Alleen lezen na afzonderlijke bevestiging' }],
        drop: { intentId: r.card.intentId, expectedVersion: r.card.expectedVersion, confirmationDigest: r.card.confirmationDigest }
      } };
    },
    doe: async () => C.error(403, 'drop_separate_confirmation', 'Bevestig deze overdracht afzonderlijk bij de bron.')
  };
};

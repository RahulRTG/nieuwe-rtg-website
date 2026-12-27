/* Link inspection adapter for the synthetic SHARE/COPY/REQUEST pilot.
   A reference grants nothing; the existing Bestanden owner supplies the view. */
'use strict';
const C = require('./bestanden-drop-contract');
const { schema, error, missing } = C;
module.exports = ({ drop }) => async function inspectDropLink(reference, context) {
  const key = context?.key, binding = context?.sessionBinding, authority = context?.authority;
  const valid = () => {
    try {
      return typeof key === 'string' && key.length > 0 && typeof binding === 'string' && binding.length > 0 &&
        context.key === key && context.sessionBinding === binding && context.authority === authority &&
        typeof authority === 'function' && authority() === true;
    } catch (_) { return false; }
  };
  const denied = () => error(401, 'drop_session_changed', 'Uw sessie is gewijzigd of ingetrokken.');
  if (!valid()) return denied();
  // Reuse the existing exact intent/version/digest schema; no new QR parser.
  if (!schema('offer', reference) || reference.expectedVersion < 1)
    return error(400, 'drop_link_reference_invalid', 'Deze overdrachtsverwijzing is ongeldig.');
  const { intentId, expectedVersion, confirmationDigest } = reference;
  if (!drop || typeof drop.execute !== 'function')
    return error(503, 'drop_source_unavailable', 'De overdrachtsbron is niet bereikbaar.');
  let result;
  try { result = await drop.execute(key, 'inspect', { intentId }, valid, binding); }
  catch (_) {
    if (!valid()) return denied();
    return error(503, 'drop_source_unavailable', 'De overdrachtsbron is niet bereikbaar.');
  }
  if (!valid() || result?.status === 401) return denied();
  if (!result || result.status === 503)
    return error(503, 'drop_source_unavailable', 'De overdrachtsbron is niet bereikbaar.');
  const intent = result.intent;
  if (result.ok !== true || result.enabled !== true || !intent || intent.intentId !== intentId || intent.version !== expectedVersion ||
      intent.confirmationDigest !== confirmationDigest || intent.role !== 'recipient' ||
      intent.status !== 'OFFERED' || !C.supported(intent) || intent.protocol !== 'rxp/pilot-1') return missing();
  // Whitelist the card. No payload, actor labels, source ID, receipt or grant.
  return { status: 200, ok: true, card: {
    title: C.request(intent) ? 'Verzoek om RTG Drop-proefdocument' : 'RTG Drop-proefdocument',
    verb: C.request(intent) ? 'REQUEST' : C.copy(intent) ? 'COPY' : 'SHARE', scope: C.request(intent) ? 'request' : C.copy(intent) ? 'copy' : 'view', purpose: 'synthetic-pilot',
    transport: C.request(intent) ? 'NONE' : C.copy(intent) ? 'MANAGED_COPY' : 'MANAGED_REFERENCE', intentId, expectedVersion, confirmationDigest,
    consequence: C.request(intent) ? 'Een verzoek aannemen verstrekt geen bestand of leesrecht. Het antwoord vereist een afzonderlijke overdracht.' : 'Inspecteren geeft geen toegang. Accepteren vereist een afzonderlijke bevestiging bij de bron.'
  } };
};

/* Drop state belongs to the existing bestanden collection. Every authoritative
   operation, including reads and revocation, crosses its transaction boundary. */
'use strict';
const C = require('./bestanden-drop-contract');
module.exports = function maakDrop({ bewerkCollectie, store, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS, keyVanCodenaam,
  codenaamVan = key => key, env = process.env, now = Date.now }) {
  const enabled = () => ['test', 'development'].includes(env.NODE_ENV) && env.RTG_DROP_PILOT === '1';
  const copyEnabled = () => enabled() && env.RTG_DROP_COPY_PILOT === '1' && typeof schrijfBytes === 'function' &&
    Number.isSafeInteger(QUOTUM) && QUOTUM > 0 && Number.isSafeInteger(MAX_ITEMS) && MAX_ITEMS > 0;
  const copyUnavailable = () => C.error(503, 'drop_copy_disabled', 'De synthetische kopieproef staat niet open.');
  // Reaffirm retries and revocation through the owner's durable commit path,
  // even when a PostgreSQL session defaults to asynchronous WAL acknowledgement.
  const transact = fn => bewerkCollectie('bestanden', fn, { duurzaam: true });
  const unavailable = () => C.error(503, 'drop_disabled', 'De synthetische Drop-proef staat niet open.');
  const find = (all, id) => {
    for (const board of Object.values(all)) {
      if (board && board.dropIntents && Object.hasOwn(board.dropIntents, id)) return board.dropIntents[id];
    }
    return null;
  };
  async function execute(key, action, input, authority, sessionBinding) {
    const b = input || {};
    if (!C.schema(action, b)) return C.error(400, 'drop_input', 'Deze overdracht bevat ongeldige invoer.');
    if (!key || typeof authority !== 'function' || authority() !== true || !sessionBinding)
      return C.error(401, 'drop_session', 'Meld u opnieuw aan.');
    if (!bewerkCollectie || !['sqlite', 'postgres'].includes(store))
      return C.error(503, 'drop_storage', 'Duurzame overdracht is hier niet beschikbaar.');
    if (action === 'close') {
      try { return await require('./bestanden-drop-sluiten')({ transact,
        key, input: b, authority, now }); }
      catch (_) { return C.error(503, 'drop_outcome_unknown', 'De uitkomst is niet bevestigd. Herhaal dezelfde opdracht.'); }
    }
    if (!['list', 'inspect', 'revoke', 'consent'].includes(action) && !enabled()) return unavailable();
    let target;
    try {
      if (action === 'prepare') { const found = await keyVanCodenaam(b.recipient); target = found && found.key; }
      return await transact(all => {
        if (authority() !== true) return C.error(401, 'drop_session', 'Uw sessie is ingetrokken.');
        if (!['list', 'inspect', 'revoke', 'consent'].includes(action) && !enabled()) return unavailable();
        const time = now(), iso = () => new Date(time).toISOString();
        if (action === 'prepare' && b.verb === 'COPY' && !copyEnabled()) return copyUnavailable();
        if (action === 'consent') {
          const board = all['lid:' + key], items = [];
          for (const r of Object.values((board && board.dropIntents) || {})) {
            if (r.owner !== key || !C.supported(r) || !C.revocable(r)) continue;
            const status = C.state(r, time, C.source(all, r));
            if (!['DRAFT', 'OFFERED', 'COMPLETED'].includes(status)) continue;
            items.push({ laag: 'rtg-drop', id: r.id, partij: 'drop-lid:' + r.recipient,
              wie: r.recipientLabel, richting: 'ziet', intrekbaar: true,
              wat: C.copy(r) ? 'Open kopievoorstel; na acceptatie is de ontvangen kopie niet intrekbaar' : status === 'COMPLETED' ? 'Mag uw vaste Drop-proefdocument alleen lezen' :
                status === 'OFFERED' ? 'Open aanbod voor het Drop-proefdocument; nog geen leesrecht' :
                  'Voorbereid Drop-voorstel; nog niet aangeboden en geen leesrecht',
              tot: status === 'COMPLETED' ? r.accessExpiresAt : r.offerExpiresAt,
              status, grantEpoch: r.epoch });
          }
          return { ok: true, items };
        }
        if (action === 'list') {
          const rows = [];
          for (const board of Object.values(all)) for (const r of Object.values(board.dropIntents || {})) {
            if (r.owner === key || (r.recipient === key && r.status !== 'DRAFT')) rows.push(C.view(all, r, key, time));
          }
          rows.sort((a, b) => b.offerExpiresAt.localeCompare(a.offerExpiresAt));
          return { ok: true, enabled: enabled(), copyEnabled: copyEnabled(), items: rows.slice(0, 100), omitted: Math.max(0, rows.length - 100) };
        }
        if (action === 'prepare') return require('./bestanden-drop-voorstel')({ all, key, b, target, sessionBinding, time, iso, leesBytes, codenaamVan });
        const r = find(all, b.intentId);
        if (!r || (r.owner !== key && r.recipient !== key) || (r.status === 'DRAFT' && r.owner !== key)) return C.missing();
        const output = () => ({ ok: true, intent: C.view(all, r, key, time) });
        // Beheer blijft bereikbaar; een Link-kaart vereist daarnaast een open pilot.
        if (action === 'inspect') return { ...output(), enabled: C.copy(r) ? copyEnabled() : enabled() };
        if (action === 'revoke') {
          if (!C.revocable(r)) return C.error(409, 'drop_copy_irreversible', 'De ontvangen kopie is niet intrekbaar.');
          // Revocation is monotone and available while the feature is disabled.
          if (!r.revokedAt) { r.revokedAt = iso(); r.epoch += 1; r.version += 1; }
          return output();
        }
        if (!C.supported(r)) return C.error(410, 'drop_policy_changed', 'Het beleid is veranderd; bereid een nieuw voorstel voor.');
        if (C.copy(r) && !copyEnabled()) return copyUnavailable();
        if (C.copy(r) && r.status === 'COMPLETED') {
          if (action === 'read') return C.error(409, 'drop_copy_owner_read', 'Open de ontvangen kopie in uw eigen Bestanden.');
          const senderRetry = action === 'offer' && key === r.owner;
          if (!senderRetry && (action !== 'accept' || key !== r.recipient)) return C.missing();
          if (b.confirmationDigest !== r.digest) return C.error(409, 'drop_confirmation', 'Bevestig het volledige actuele voorstel.');
          if (b.expectedVersion !== (senderRetry ? 1 : 2)) return C.error(409, 'drop_version', 'Lees de actuele overdracht.');
          if ((senderRetry ? r.senderSession : r.recipientSession) !== sessionBinding)
            return C.error(409, 'drop_session_changed', 'Lees de actuele status in deze sessie.');
          return output();
        }
        const item = C.source(all, r);
        if (r.revokedAt) return C.error(410, 'drop_revoked', 'Deze toegang is ingetrokken.');
        if (!item) return C.error(410, 'drop_source_changed', 'De bron is gewijzigd of niet meer beschikbaar.');
        if (action === 'read') {
          if (key !== r.recipient || r.status !== 'COMPLETED') return C.missing();
          if (Date.parse(r.accessExpiresAt) <= time) return C.error(410, 'drop_expired', 'Deze toegang is verlopen.');
          const bytes = leesBytes(item.ref);
          if (!bytes || !bytes.equals(Buffer.from(C.FIXTURE))) return C.error(410, 'drop_content', 'De inhoud is niet beschikbaar.');
          return { ok: true, intent: C.view(all, r, key, time), mime: 'text/plain', text: bytes.toString('utf8') };
        }
        const sender = action === 'offer';
        if (key !== (sender ? r.owner : r.recipient)) return C.missing();
        if (action !== 'reject' && b.confirmationDigest !== r.digest)
          return C.error(409, 'drop_confirmation', 'Bevestig het volledige actuele voorstel.');
        if (sender && r.senderSession !== sessionBinding) return C.error(409, 'drop_session_changed', 'Bereid opnieuw voor in deze sessie.');
        // Retry resolves the original transition; it cannot re-open revoked access.
        const done = sender ? r.offeredAt : action === 'accept' ? r.receipt : r.status === 'REJECTED';
        const claimedVersion = sender ? 1 : 2;
        if (done && b.expectedVersion === claimedVersion) {
          if (!sender && action === 'accept' && r.recipientSession !== sessionBinding) return C.error(409, 'drop_session_changed', 'Lees de actuele status in deze sessie.');
          return output();
        }
        if (Date.parse(r.offerExpiresAt) <= time) return C.error(410, 'drop_expired', 'Dit aanbod is verlopen.');
        if (b.expectedVersion !== r.version) return C.error(409, 'drop_version', 'Deze overdracht is veranderd; lees de actuele status.');
        if (r.status !== (sender ? 'DRAFT' : 'OFFERED')) return C.error(409, 'drop_state', 'Deze stap is hier niet meer mogelijk.');
        let copied;
        if (action === 'accept' && C.copy(r)) {
          copied = require('./bestanden-drop-copy')({ all, r, item, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS, iso,
            check: () => authority() !== true ? C.error(401, 'drop_session', 'Uw sessie is ingetrokken.') : !copyEnabled() ? copyUnavailable() :
              Date.parse(r.offerExpiresAt) <= now() ? C.error(410, 'drop_expired', 'Dit aanbod is verlopen.') : null });
          if (copied.error) return copied;
        }
        r.version += 1;
        if (sender) { r.status = 'OFFERED'; r.offeredAt = iso(); }
        else if (action === 'reject') r.status = 'REJECTED';
        else {
          r.status = 'COMPLETED'; r.recipientSession = sessionBinding; if (!C.copy(r)) r.epoch += 1;
          r.receipt = { commitId: C.hash(['drop-commit', r.id]), capability: C.copy(r) ? 'documents.drop.copy' : 'documents.drop.view',
            ...(copied ? { object: copied } : {}), policy: r.policy, confirmationDigest: r.digest, committedAt: iso() };
        }
        return output();
      });
    } catch (e) {
      return C.error(503, 'drop_outcome_unknown', 'De uitkomst is niet bevestigd. Controleer de status en gebruik dezelfde opdracht.');
    }
  }
  return { execute, enabled };
};

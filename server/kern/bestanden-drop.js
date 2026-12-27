/* Drop state belongs to the existing bestanden collection. Every authoritative
   operation, including reads and revocation, crosses its transaction boundary. */
'use strict';
const { versie } = require('./document-contracten');
const C = require('./bestanden-drop-contract');
module.exports = function maakDrop({ bewerkCollectie, store, leesBytes, keyVanCodenaam,
  codenaamVan = key => key, env = process.env, now = Date.now }) {
  const enabled = () => ['test', 'development'].includes(env.NODE_ENV) && env.RTG_DROP_PILOT === '1';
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
        if (action === 'consent') {
          const board = all['lid:' + key], items = [];
          for (const r of Object.values((board && board.dropIntents) || {})) {
            if (r.owner !== key || r.policy !== C.POLICY) continue;
            const status = C.state(r, time, C.source(all, r));
            if (!['DRAFT', 'OFFERED', 'COMPLETED'].includes(status)) continue;
            items.push({ laag: 'rtg-drop', id: r.id, partij: 'drop-lid:' + r.recipient,
              wie: r.recipientLabel, richting: 'ziet', intrekbaar: true,
              wat: status === 'COMPLETED' ? 'Mag uw vaste Drop-proefdocument alleen lezen' :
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
          return { ok: true, enabled: enabled(), items: rows.slice(0, 100), omitted: Math.max(0, rows.length - 100) };
        }
        if (action === 'prepare') {
          const board = all['lid:' + key];
          const item = board && (board.items || []).find(x => x.id === b.id);
          if (!item || item.weg || typeof target !== 'string' || target === key) return C.missing();
          const id = C.hash(['drop', key, b.operationId]);
          const fingerprint = C.hash([b.id, b.expectedVersion, b.recipient, target]);
          const intents = board.dropIntents || {};
          if (Object.hasOwn(intents, id)) {
            const old = intents[id];
            if (old.fingerprint !== fingerprint) return C.error(409, 'drop_conflict', 'Deze opdrachtcode hoort bij andere inhoud.');
            if (old.senderSession !== sessionBinding) return C.error(409, 'drop_session_changed', 'Deze voorbereiding hoort bij een andere sessie.');
            return { ok: true, intent: C.view(all, old, key, time) };
          }
          if (versie(item) !== b.expectedVersion) return C.error(409, 'drop_source_version', 'Het bestand is veranderd; open het opnieuw.');
          const bytes = leesBytes(item.ref);
          if (item.mime !== 'text/plain' || !bytes || !bytes.equals(Buffer.from(C.FIXTURE)))
            return C.error(422, 'drop_synthetic_only', 'Deze proef accepteert uitsluitend het vaste synthetische proefdocument.');
          if (Object.keys(intents).length >= 1000) return C.error(503, 'drop_capacity', 'Het overdrachtsregister vraagt onderhoud.');
          const r = { id, policy: C.POLICY, owner: key, recipient: target, objectId: item.id, objectVersion: b.expectedVersion,
            senderLabel: codenaamVan(key), recipientLabel: codenaamVan(target), fingerprint, senderSession: sessionBinding, status: 'DRAFT', version: 1, epoch: 0,
            createdAt: iso(), offerExpiresAt: new Date(time + 10 * 60000).toISOString(),
            accessExpiresAt: new Date(time + 60 * 60000).toISOString(), recipientSession: null };
          r.digest = C.digest(r); intents[id] = r; board.dropIntents = intents;
          return { ok: true, intent: C.view(all, r, key, time) };
        }
        const r = find(all, b.intentId);
        if (!r || (r.owner !== key && r.recipient !== key) || (r.status === 'DRAFT' && r.owner !== key)) return C.missing();
        const output = () => ({ ok: true, intent: C.view(all, r, key, time) });
        // Beheer blijft bereikbaar; een Link-kaart vereist daarnaast een open pilot.
        if (action === 'inspect') return { ...output(), enabled: enabled() };
        if (action === 'revoke') {
          // Revocation is monotone and available while the feature is disabled.
          if (!r.revokedAt) { r.revokedAt = iso(); r.epoch += 1; r.version += 1; }
          return output();
        }
        if (r.policy !== C.POLICY) return C.error(410, 'drop_policy_changed', 'Het beleid is veranderd; bereid een nieuw voorstel voor.');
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
        r.version += 1;
        if (sender) { r.status = 'OFFERED'; r.offeredAt = iso(); }
        else if (action === 'reject') r.status = 'REJECTED';
        else {
          r.status = 'COMPLETED'; r.recipientSession = sessionBinding; r.epoch += 1;
          r.receipt = { commitId: C.hash(['drop-commit', r.id]), capability: 'documents.drop.view',
            policy: C.POLICY, confirmationDigest: r.digest, committedAt: iso() };
        }
        return output();
      });
    } catch (e) {
      return C.error(503, 'drop_outcome_unknown', 'De uitkomst is niet bevestigd. Controleer de status en gebruik dezelfde opdracht.');
    }
  }
  return { execute, enabled };
};

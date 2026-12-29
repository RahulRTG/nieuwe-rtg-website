/* The owner publishes one offer/receipt under its existing collection lock.
   COPY bytes are durable before metadata; REQUEST publishes no file or grant. */
'use strict';
const C = require('./bestanden-drop-contract');
module.exports = ({ all, r, item, action, sender, sessionBinding, iso, now, authority, copyEnabled,
  requestEnabled, copyUnavailable, requestUnavailable, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS }) => {
        let copied;
        if (action === 'accept' && C.copy(r)) {
          copied = require('./bestanden-drop-copy')({ all, r, item, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS, iso,
            check: () => authority() !== true ? C.error(401, 'drop_session', 'Uw sessie is ingetrokken.') : !copyEnabled() ? copyUnavailable() :
              r.inReplyTo && !requestEnabled() ? requestUnavailable() :
              !C.replyOpen(all, r, now()) ? C.error(410, 'drop_request_closed', 'Dit verzoek staat niet meer open voor een antwoord.') :
              Date.parse(r.offerExpiresAt) <= now() ? C.error(410, 'drop_expired', 'Dit aanbod is verlopen.') : null });
          if (copied.error) return copied;
        }
        r.version += 1;
        if (sender) { r.status = 'OFFERED'; r.offeredAt = iso(); }
        else if (action === 'reject') r.status = 'REJECTED';
        else {
          r.status = 'COMPLETED'; r.recipientSession = sessionBinding; if (!C.copy(r) && !C.request(r)) r.epoch += 1;
          r.receipt = { commitId: C.hash(['drop-commit', r.id]), capability: C.request(r) ? 'documents.drop.request' : C.copy(r) ? 'documents.drop.copy' : 'documents.drop.view',
            ...(copied ? { object: copied } : {}),
            ...(r.inReplyTo ? { inReplyTo: r.inReplyTo, requestDigest: r.requestDigest, requestEpoch: r.requestEpoch } : {}),
            policy: r.policy, confirmationDigest: r.digest, committedAt: iso() };
        }
  return { ok: true };
};

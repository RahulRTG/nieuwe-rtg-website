/* Read projections owned by Bestanden; contact admission filters pending inbox offers. */
'use strict';
const C = require('./bestanden-drop-contract');
module.exports = ({ action, all, key, time, admit, enabled, copyEnabled, requestEnabled }) => {
        if (action === 'consent') {
          const board = all['lid:' + key], items = [];
          for (const r of Object.values((board && board.dropIntents) || {})) {
            if (r.owner !== key || !C.supported(r) || !C.revocable(r)) continue;
            const status = C.state(r, time, C.source(all, r));
            if (!['DRAFT', 'OFFERED', 'COMPLETED'].includes(status)) continue;
            items.push({ laag: 'rtg-drop', id: r.id, partij: 'drop-lid:' + r.recipient,
              wie: r.recipientLabel, richting: 'ziet', intrekbaar: true,
              wat: C.request(r) ? 'Aanleververzoek voor het vaste proefdocument; aannemen verstrekt geen bestand of leesrecht' : C.copy(r) ? 'Open kopievoorstel; na acceptatie is de ontvangen kopie niet intrekbaar' : status === 'COMPLETED' ? 'Mag uw vaste Drop-proefdocument alleen lezen' :
                status === 'OFFERED' ? 'Open aanbod voor het Drop-proefdocument; nog geen leesrecht' :
                  'Voorbereid Drop-voorstel; nog niet aangeboden en geen leesrecht',
              tot: status === 'COMPLETED' ? (C.request(r) ? r.responseExpiresAt : r.accessExpiresAt) : r.offerExpiresAt,
              status, grantEpoch: r.epoch });
          }
          return { ok: true, items };
        }
        if (action === 'list') {
          const rows = [];
          for (const board of Object.values(all)) for (const r of Object.values(board.dropIntents || {})) {
            if (r.owner === key || (r.recipient === key && r.status !== 'DRAFT' && (r.status !== 'OFFERED' || admit(r.owner, r.recipient) === true))) rows.push(C.view(all, r, key, time));
          }
          rows.sort((a, b) => b.offerExpiresAt.localeCompare(a.offerExpiresAt));
          return { ok: true, enabled: enabled(), copyEnabled: copyEnabled(), requestEnabled: requestEnabled(), items: rows.slice(0, 100), omitted: Math.max(0, rows.length - 100) };
        }
};

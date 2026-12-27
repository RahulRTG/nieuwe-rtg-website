/* Called only inside the existing Bestanden collection transaction, after both
   confirmations. Bytes use the owner's adapter; metadata and receipt commit together. */
'use strict';
const C = require('./bestanden-drop-contract');
const { versie } = require('./document-contracten');
module.exports = ({ all, r, item, leesBytes, schrijfBytes, QUOTUM, MAX_ITEMS, iso, check }) => {
  const board = all['lid:' + r.recipient] || { mappen: [], items: [] };
  if (!Array.isArray(board.items)) return C.error(503, 'drop_copy_storage', 'De ontvangende kluis is niet beschikbaar.');
  const bytes = leesBytes(item.ref);
  if (item.mime !== 'text/plain' || !bytes || !bytes.equals(Buffer.from(C.FIXTURE)))
    return C.error(410, 'drop_content', 'De inhoud is niet beschikbaar.');
  const usage = board.items.reduce((n, it) => n + (it.bytes || 0) + (it.versies || []).reduce((v, x) => v + (x.bytes || 0), 0), 0);
  if (!Number.isSafeInteger(usage) || usage < 0 || usage + bytes.length > QUOTUM || board.items.length >= MAX_ITEMS)
    return C.error(413, 'drop_copy_quota', 'De ontvangende kluis heeft onvoldoende ruimte.');
  const id = 'b' + C.hash(['drop-copy', r.id]);
  if (board.items.some(it => it.id === id)) return C.error(409, 'drop_copy_conflict', 'De kopie-uitkomst vereist herstel.');
  // No metadata is modified before the durable byte writer returns. On a later
  // uncertain commit the blob must remain: the transaction may already own it.
  const ref = schrijfBytes(bytes), at = iso();
  const denied = check();
  if (denied) return denied; // Slow byte persistence must not outlive session/flag authority.
  const copied = { id, naam: 'RTG Drop-proefdocument.txt', map: null, mime: 'text/plain', bytes: bytes.length,
    ref, versies: [], gedeeldMet: [], ster: false, weg: false, wegOp: null, op: at, gewijzigd: at };
  board.items.push(copied); all['lid:' + r.recipient] = board;
  return { domain: 'bestanden', id, revision: versie(copied) };
};

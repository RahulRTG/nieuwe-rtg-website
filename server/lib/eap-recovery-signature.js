/* Ordinary Ed25519 signatures through Node/OpenSSL. Keys are pinned by the
   receiving operator, never learned from a request or a restored database. */
'use strict';
const crypto = require('node:crypto');
const { kanoniek } = require('./ankerzegel');
const bytes = value => Buffer.from('rtg-eap-recovery-v1\n' + kanoniek(value));
const digest = value => crypto.createHash('sha256').update(kanoniek(value)).digest('hex');
function sign(payload, key) {
  return { payload, signature: crypto.sign(null, bytes(payload), key).toString('base64') };
}
function verify(envelope, key) {
  if (!envelope || !envelope.payload || typeof envelope.signature !== 'string') return false;
  try { return crypto.verify(null, bytes(envelope.payload), key, Buffer.from(envelope.signature, 'base64')); }
  catch { return false; }
}
module.exports = { sign, verify, digest };

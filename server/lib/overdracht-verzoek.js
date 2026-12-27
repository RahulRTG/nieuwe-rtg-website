/* Shared request identity for the closed, flat Drop pilot schemas. No storage,
   response cache or authorization. Field order alone is insignificant; no JCS claim. */
'use strict';
const { createHash } = require('node:crypto');
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
module.exports = (actor, session, route, key, body, maxFields) => {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(key)) return { error: 'key' };
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length > maxFields ||
    Object.values(body).some(v => typeof v !== 'string' && !Number.isSafeInteger(v))) return { error: 'body' };
  return { identity: hash([actor, session, route, key]),
    request: hash(Object.keys(body).sort().map(k => [k, body[k]])) };
};

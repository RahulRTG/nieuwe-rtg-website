/* Client-side fixture default; negative header tests send their own raw HTTP. */
'use strict';
module.exports = (route, body) => /^\/api\/bestanden\/drop\/(prepare|offer|accept|reject|revoke)$/.test(route)
  ? { 'Idempotency-Key': body?.operationId || body?.intentId || require('node:crypto').randomUUID() } : {};

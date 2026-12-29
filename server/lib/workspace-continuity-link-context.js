/* The authenticated route lends Link only an inspector, never a bearer token
   or a generic account command. Capture the request's original session. */
'use strict';
const { bearerVan } = require('../kern/isolatie/sessiedragers');
module.exports = (req, inspect) => {
  const session = req.session, token = bearerVan(req), authority = req.lidAuthority;
  return Object.freeze({ key: session?.key, inspect: reference => {
    const valid = () => req.session === session && req.lidAuthority === authority &&
      typeof authority === 'function' && authority('/api/ik/workspace/continuity/inspect') === true;
    if (!valid() || typeof inspect !== 'function') return { status: 403, error: 'continuity_denied' };
    return inspect({ token, session, authority: valid }, reference);
  } });
};

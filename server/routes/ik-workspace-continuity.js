/* Own-account pilot. Authentication and request audit remain at the existing
   member door; every route also rechecks it at the account effect boundary. */
'use strict';
const { bearerVan } = require('../kern/isolatie/sessiedragers');
module.exports = ({ app, auth, accounts, sessieregister }) => {
  const service = require('../kern/workspace-continuity-service')({ accounts, sessieregister });
  const run = action => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const requestPath = req.path;
    const result = await service.execute({ token: bearerVan(req),
      idempotencyKey: req.get('Idempotency-Key'),
      session: req.session, authority: () => req.lidAuthority?.(requestPath) === true }, action, req.body);
    if (result.error) res.type('application/problem+json');
    res.status(result.error ? result.status : 200).json(result);
  };
  app.post('/api/ik/workspace/continuity/list', auth, run('list'));
  app.post('/api/ik/workspace/continuity/review', auth, run('review'));
  app.post('/api/ik/workspace/continuity/prepare', auth, run('prepare'));
  app.post('/api/ik/workspace/continuity/offer', auth, run('offer'));
  app.post('/api/ik/workspace/continuity/accept', auth, run('accept'));
  app.post('/api/ik/workspace/continuity/inspect', auth, run('inspect'));
  app.post('/api/ik/workspace/continuity/read', auth, run('read'));
  app.post('/api/ik/workspace/continuity/status', auth, run('status'));
  app.post('/api/ik/workspace/continuity/revoke', auth, run('revoke'));
};

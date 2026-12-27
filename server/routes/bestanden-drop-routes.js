/* Same authenticated personal-vault door; no client-supplied actor or tenant. */
'use strict';
module.exports = ({ app, auth, bestanden }) => {
  const run = action => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const r = await bestanden.drop.execute(req.session.key, action, req.body,
      req.documentAuthority, req.documentSessionBinding, req.get('Idempotency-Key') || null);
    if (r.error) res.type('application/problem+json');
    res.status(r.status || 200).json(r);
  };
  app.post('/api/bestanden/drop/prepare', auth, run('prepare'));
  app.post('/api/bestanden/drop/offer', auth, run('offer'));
  app.post('/api/bestanden/drop/accept', auth, run('accept'));
  app.post('/api/bestanden/drop/reject', auth, run('reject'));
  app.post('/api/bestanden/drop/revoke', auth, run('revoke'));
  app.post('/api/bestanden/drop/inspect', auth, run('inspect'));
  app.post('/api/bestanden/drop/read', auth, run('read'));
  app.post('/api/bestanden/drop/list', auth, run('list'));
};

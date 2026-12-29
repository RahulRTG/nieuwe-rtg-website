'use strict';
const crypto = require('node:crypto'), web = require('../../server/web');

// Echte HTTP-router en producthandlers; sessie-uitgifte is een expliciete
// opstelling. Dit bewijst niet de complete login-/passkeyketen.
module.exports = async h => {
  const app = web(), sessies = new Map(), opties = { resolver: true };
  const geef = (key, tier = 'rtg') => {
    const token = crypto.randomBytes(24).toString('hex');
    sessies.set(token, { key, tier, account: { actief: 1 } }); return token;
  };
  const token = geef('user-42'), ander = geef('user-99'), gratis = geef('user-42', 'guest'), gast = geef('guest', 'guest');
  app.use(web.json());
  app.use((req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  function auth(req, res, next) {
    const bearer = String(req.get('authorization') || '').replace(/^Bearer /, ''), s = sessies.get(bearer);
    if (!s) return res.status(401).json({ error: 'Niet ingelogd.' });
    req.session = s;
    if (opties.resolver) req.documentAuthority = () => sessies.get(bearer) === s && s.account.actief === 1;
    next();
  }
  require('../../server/routes/experience')(app, auth, h.experience, () => h.kern.bedrijf);
  const server = await new Promise((resolve, reject) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s)); s.once('error', reject);
  });
  return { token, ander, gratis, gast, sessies, opties, port: server.address().port,
    close: () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); }),
    async post(pad, body, bearer = token) {
      const res = await fetch('http://127.0.0.1:' + server.address().port + pad, {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: 'Bearer ' + bearer } : {}) },
        body: JSON.stringify(body || {}) });
      return { status: res.status, body: await res.json(), cache: res.headers.get('cache-control') };
    } };
};

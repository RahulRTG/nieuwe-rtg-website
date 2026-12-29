/* De poort van een installatie voor één instelling (../config/eigen-instelling.js).

   Een GESLOTEN LIJST en geen lijst van wat dicht moet: een route die morgen wordt gebouwd,
   hoort op een installatie van een bank niet vanzelf open te staan. Zonder RTG_EIGEN_INSTELLING
   doet deze poort niets. */
'use strict';
const instelling = require('../config/eigen-instelling');
const { normaliseerPad, binnenRoutefamilie } = require('./foundation-productiepoort');

const API = Object.freeze(['/api/bedrijf', '/api/werk-gast', '/api/werk-leverancier', '/api/tenant', '/api/sso', '/api/scim',
  '/api/techniek', '/api/office', '/api/webauthn', '/api/health', '/api/ready', '/api/talen', '/api/webhooks/storingen', '/api/logout', '/api/auth/login', '/api/auth/tweede', '/api/auth/me']);
const PAGINAS = Object.freeze(['/apps/werk.html', '/apps/techniek.html', '/apps/kantoren.html', '/apps/rtgkantoor.html']);

module.exports = function eigenInstelling(env = process.env) {
  const org = instelling.org(env);
  return function eigenInstellingPoort(req, res, next) {
    if (!org) return next();
    const pad = normaliseerPad(req.path || req.url);
    if (pad === '/api' || pad.startsWith('/api/')) {
      if (API.some(f => binnenRoutefamilie(pad, f))) return next();
      res.set('Cache-Control', 'no-store');
      return res.status(403).json({ error: 'Dit onderdeel hoort niet bij deze installatie.', code: 'BUITEN_EIGEN_INSTELLING' });
    }
    const bestand = pad.slice(pad.lastIndexOf('/') + 1);
    if (PAGINAS.includes(pad) || (bestand.includes('.') && !/\.html?$/.test(bestand))) return next();
    return res.redirect(302, '/apps/werk.html');
  };
};
module.exports.API = API; module.exports.PAGINAS = PAGINAS;

/* Hoort deze installatie bij een instelling (../config/eigen-instelling.js), dan toont Werk OS
   haar inlogknop. Deze vraag wordt voor het inloggen gesteld en zegt daarom niet meer dan de
   naam op die knop en waar hij heen gaat. Op een gewone installatie is het antwoord alleen nee. */
'use strict';
const instelling = require('../config/eigen-instelling');
const { samlVan } = require('../sso/saml');

module.exports = ({ app, rem, koppelingen }) => {
  app.get('/api/sso/instelling', rem({ windowMs: 60000, limit: 60 }), (req, res) => {
    const org = instelling.org(), k = org && koppelingen.vind(org);
    res.set('Cache-Control', 'no-store').json(!org ? { eigen: false } : { eigen: true, naam: k ? k.naam : null,
      start: k && k.actief ? '/api/sso/' + (samlVan(org) ? 'saml/' : '') + 'start?org=' + encodeURIComponent(org) : null });
  });
};

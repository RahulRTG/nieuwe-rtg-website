'use strict';

/* De App Store bewaart zijn eigen collectievorm. Elke lezing volgt db.data,
   zodat een herladen opslag geen afgesloten oude objectreferentie achterlaat. */
module.exports = ({ db }) => {
  function S() {
    const d = db.data;
    if (!d.appstore || typeof d.appstore !== 'object') d.appstore = {};
    const s = d.appstore;
    for (const k of ['uitgevers', 'apps', 'versies', 'verleend', 'bakjes', 'opslag']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
    if (!Array.isArray(s.journaal)) s.journaal = [];
    return s;
  }
  return S;
};

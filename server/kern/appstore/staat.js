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
  S.kijk = () => {
    const s = db.data.appstore;
    if (s !== undefined && (!s || typeof s !== 'object' || Array.isArray(s))) throw new Error('appstore: ongeldige leesvorm');
    const uit = {};
    for (const k of ['uitgevers', 'apps', 'versies', 'verleend', 'bakjes', 'opslag']) {
      const v = s && s[k];
      if (v !== undefined && (!v || typeof v !== 'object' || Array.isArray(v))) throw new Error('appstore: ongeldige leesvorm voor ' + k);
      uit[k] = v || {};
    }
    if (s && s.journaal !== undefined && !Array.isArray(s.journaal)) throw new Error('appstore: ongeldig journaal');
    uit.journaal = s && s.journaal || [];
    return uit;
  };
  return S;
};

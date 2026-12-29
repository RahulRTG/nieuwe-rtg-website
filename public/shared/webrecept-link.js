/* Alleen de geregistreerde vakmaningang is uitvoerbaar. Vrije makerlinks
   verlenen geen bevoegdheid en worden niet als navigatie geïnterpreteerd. */
(function (root) {
  'use strict';
  function ingang(href, appUrl) {
    try {
      var u = new URL(String(href || ''), 'https://recept.invalid');
      if (u.origin !== 'https://recept.invalid' || u.pathname !== '/apps/mijnmall.html' ||
          u.searchParams.get('recept') !== 'vakman' || u.hash !== '#meer' ||
          !/^[a-zA-Z0-9_-]{1,80}$/.test(u.searchParams.get('zaak') || '') ||
          Array.from(u.searchParams.keys()).sort().join(',') !== 'recept,zaak') return null;
      var pad = '/apps/mijnmall.html?recept=vakman&zaak=' + encodeURIComponent(u.searchParams.get('zaak')) + '#meer';
      if (appUrl === undefined) return pad;
      var app = new URL(String(appUrl));
      if (app.protocol !== 'https:' || app.username || app.password) return null;
      return app.origin + pad;
    } catch (e) { return null; }
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = ingang;
  else root.RTGWebReceptLink = ingang;
})(typeof window !== 'undefined' ? window : globalThis);

/* Accountgebonden tabopslag voor Rahul. Alleen een SHA-256-afdruk van de
   actieve sessievorm wordt bewaard; wisselen sluit fail-closed. */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && root.document) root.RTGRahulSession = api;
})(typeof globalThis === 'undefined' ? null : globalThis, function () {
  'use strict';
  var KEY = 'rtg.rahul.session.v2', LEGACY = 'rtg_rahul_command', MAX = 12, LIMIT = 16000;
  var TOKENS = [['member','rtg_member_token'],['supplier','rtg_sup_token'],['staff','rtg_pda_token'],['office','rtg_office_token']];
  /* Een kantoorscherm zegt zelf dat het er een is (body data-rahul-wereld="kantoor").
     Daar is de kantoorsessie de vrager, ook als dezelfde browser een lid ingelogd
     houdt: anders antwoordt Rahul over het lid terwijl de mens aan kantoorwerk zit. */
  function wereldVan(win) {
    var b = win.document && win.document.body;
    return b && b.getAttribute && b.getAttribute('data-rahul-wereld') || '';
  }
  function kantoor(win) { return wereldVan(win) === 'kantoor'; }
  /* HETZELFDE VOOR EEN ZAAKSCHERM ("zaak", en "werkvloer" voor wie daar met zijn
     personeelsinlog zit). Wie ook als lid was ingelogd, stelde een vraag over zijn werk aan
     zijn prive-assistent, met wat er op het zaakscherm stond erbij. Is er geen zaaksessie,
     dan is er geen antwoord; hij valt nooit terug op het lid. */
  var ZAAK = { zaak: ['rtg_sup_token', 'rtg_pda_token'], werkvloer: ['rtg_pda_token', 'rtg_sup_token'] };
  function zaakSessie(win) {
    var sleutels = Object.prototype.hasOwnProperty.call(ZAAK, wereldVan(win)) ? ZAAK[wereldVan(win)] : null;
    if (!sleutels) return null;
    try { return win.localStorage.getItem(sleutels[0]) || win.localStorage.getItem(sleutels[1]) || ''; } catch (e) { return ''; }
  }
  /* Bij wie een vraag op dit scherm hoort: het pad en de sessie, op een plek. */
  function ingang(win) {
    function lees(k) { try { return win.localStorage.getItem(k) || ''; } catch (e) { return ''; } }
    if (kantoor(win)) return { wereld: 'office', pad: '/api/office/rahul', auth: lees('rtg_office_token') };
    var zaak = zaakSessie(win);
    if (zaak !== null) return { wereld: 'supplier', pad: '/api/supplier/ai', auth: zaak };
    var lid = lees('rtg_member_token');
    return lid ? { wereld: 'member', pad: '/api/fluister', auth: lid } : { wereld: 'supplier', pad: '/api/supplier/ai', auth: lees('rtg_sup_token') };
  }
  /* Op kantoor alleen vragen waar Rahul daar een antwoord op heeft (server/kern/kantoorrahul.js). */
  function vragen(win) {
    return kantoor(win) ? ['Wat vraagt nu aandacht?', 'Hoe betaal ik een factuur terug?', 'Hoe boek ik een reis terug?'] : null;
  }
  function principal(win) {
    try {
      if (kantoor(win)) { var o = win.localStorage.getItem('rtg_office_token'); return o ? 'office:' + o : ''; }
      var zaak = zaakSessie(win);
      if (zaak !== null) return zaak ? 'zaak:' + zaak : '';
      for (var i = 0; i < TOKENS.length; i++) {
        var token = win.localStorage.getItem(TOKENS[i][1]);
        if (token) return TOKENS[i][0] + ':' + token;
      }
    } catch (e) {}
    return '';
  }
  async function owner(win) {
    var value = principal(win);
    if (!value || !win.crypto || !win.crypto.subtle || typeof TextEncoder !== 'function') return '';
    var digest = await win.crypto.subtle.digest('SHA-256', new TextEncoder().encode('rtg-rahul:' + value));
    return Array.from(new Uint8Array(digest), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }
  function clean(rows) {
    return (Array.isArray(rows) ? rows : []).slice(-MAX).map(function (row) {
      return { rol: row && row.rol === 'user' ? 'user' : 'rahul', tekst: String(row && row.tekst || '').slice(0, 2000),
        noot: row && row.noot ? String(row.noot).slice(0, 2000) : undefined };
    });
  }
  function create(win) {
    function clear() { try { win.sessionStorage.removeItem(KEY); win.sessionStorage.removeItem(LEGACY); } catch (e) {} }
    async function read() {
      var current = await owner(win); try { win.sessionStorage.removeItem(LEGACY); } catch (e) {}
      if (!current) { clear(); return { owner: '', history: [] }; }
      var box = null;
      try { var raw = win.sessionStorage.getItem(KEY); box = raw && raw.length <= LIMIT ? JSON.parse(raw) : null; } catch (e) {}
      if (!box || box.owner !== current || !Array.isArray(box.history)) {
        try { win.sessionStorage.setItem(KEY, JSON.stringify({ owner: current, history: [] })); } catch (e) {}
        return { owner: current, history: [] };
      }
      return { owner: current, history: clean(box.history) };
    }
    async function write(expectedOwner, rows) {
      var current = await owner(win);
      if (!current || current !== expectedOwner) {
        try {
          var raw = win.sessionStorage.getItem(KEY), saved = raw && raw.length <= LIMIT ? JSON.parse(raw) : null;
          if (!saved || saved.owner === expectedOwner) win.sessionStorage.removeItem(KEY);
          win.sessionStorage.removeItem(LEGACY);
        } catch (e) {}
        return false;
      }
      var text = JSON.stringify({ owner: current, history: clean(rows) });
      if (text.length > LIMIT) return false;
      try { win.sessionStorage.setItem(KEY, text); win.sessionStorage.removeItem(LEGACY); return true; } catch (e) { return false; }
    }
    return { read: read, write: write, clear: clear };
  }
  return Object.freeze({ create: create, ingang: ingang, vragen: vragen, key: KEY, legacyKey: LEGACY });
});

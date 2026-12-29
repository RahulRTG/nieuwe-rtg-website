/* De samenvoegregel van ./collectie-publicatie.js: basis, commit en live. */
'use strict';
const { itemSleutel, soort, volgorde } = require('./merge');
const { serialiseerVoorOpslag: tekst } = require('./mutatietracker');
const MIST = Symbol('mist');
const gelijk = (a, b) => tekst(a) === tekst(b);
const heeft = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);

/* De gewone merge3 laat bij `ours verwijdert / theirs wijzigt` de wijziging
   winnen. Voor een reeds gecommitte code-intrekking of geheimverwijdering is
   dat onveilig. Deze variant houdt dezelfde recursieve, keybare-arraymerge,
   maar laat COMMIT bij iedere echte botsing winnen, ook als COMMIT verwijdert. */
function commitWint(basis, commit, live, hb = true, hc = true, hl = true) {
  const cAnders = hc !== hb || (hc && hb && !gelijk(commit, basis));
  const lAnders = hl !== hb || (hl && hb && !gelijk(live, basis));
  if (!cAnders) return hl ? live : MIST;
  if (!lAnders) return hc ? commit : MIST;
  if (!hc) return MIST;
  if (!hl || gelijk(commit, live)) return commit;

  const sc = soort(commit), sl = soort(live), sb = hb ? soort(basis) : sc;
  if (sc !== sl || (hb && sb !== sc)) return commit;
  if (sc === 'object') {
    const b = hb ? basis : {}, uit = {};
    for (const k of new Set([...Object.keys(b), ...Object.keys(commit), ...Object.keys(live)])) {
      const r = commitWint(b[k], commit[k], live[k], heeft(b, k), heeft(commit, k), heeft(live, k));
      if (r !== MIST) uit[k] = r;
    }
    return uit;
  }
  if (sc === 'array') {
    const b = hb ? basis : [];
    const map = a => new Map(a.map(x => [itemSleutel(x), x]));
    const mb = map(b), mc = map(commit), ml = map(live), uit = new Map();
    // Zonder eigen nummers, of met twee dezelfde, is niet te zeggen welke rij bij welke hoort.
    if ([[b, mb], [commit, mc], [live, ml]].some(([a, m]) => m.size !== a.length || m.has(null))) return commit;
    for (const k of new Set([...mb.keys(), ...mc.keys(), ...ml.keys()])) {
      const r = commitWint(mb.get(k), mc.get(k), ml.get(k), mb.has(k), mc.has(k), ml.has(k));
      if (r !== MIST) uit.set(k, r);
    }
    return volgorde(mb, ml, mc, uit);
  }
  return commit;
}

module.exports = { commitWint, MIST };

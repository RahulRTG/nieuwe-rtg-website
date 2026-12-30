/* Pulse (deelmodule): de eigen opslag. De feed (./index.js) schrijft en leest hier; de
   moderatiewachtrij (../moderatie.js) leest dezelfde berichten zonder eigen weg naar de opslag. */
'use strict';
module.exports = ({ db }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/pulse/opslag', bezit: { pulse: 'kaart' } });
  const berichten = () => { const p = eigen.kijk('pulse'); return Array.isArray(p.posts) ? p.posts : []; };
  function P() {
    const p = eigen.bak('pulse', (b) => Object.assign(b, { posts: [], volgt: {}, laatstePost: {} }));
    if (!Array.isArray(p.posts)) p.posts = [];
    if (!p.volgt || typeof p.volgt !== 'object') p.volgt = {};
    if (!p.laatstePost || typeof p.laatstePost !== 'object') p.laatstePost = {};
    if (!p.bewaard || typeof p.bewaard !== 'object') p.bewaard = {};
    return p;
  }
  /* Lezen zonder scheppen (kijk() in kern/eigencollectie.js). HIER NIET IN
     SCHRIJVEN: ontbreekt de collectie, dan is dit een vluchtige lege kaart en
     verdwijnt een schrijfactie spoorloos. Wie schrijft houdt P(). De
     herstelregels vullen alleen deze weergave en schrijven niets terug. */
  function kijkP() {
    const p = eigen.kijk('pulse');
    const kaart = w => (w && typeof w === 'object' && !Array.isArray(w)) ? w : {};
    return { posts: berichten(),
      volgt: kaart(p.volgt), laatstePost: kaart(p.laatstePost), bewaard: kaart(p.bewaard) };
  }
  return { P, kijkP, berichten };
};

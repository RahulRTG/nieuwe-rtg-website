/* HET GEBRUIK VAN EEN KORTINGSCODE (`etenKortingGebruik`, ../kern/eten/kortingscode.js).

   Alle gasten die op een avond dezelfde code intikken, tellen in dezelfde rij. De gewone samenvoeging noemde dat
   een botsing, en stuurde bij drukte de meesten weg met "laad opnieuw". Hier telt van elk verzoek mee wat het erbij
   telde of teruggaf. Of het samen te veel wordt, telt de claim zelf na (`hoogstens`, ../db/hoogstens.js).

   DE REKENINGEN eronder zeggen wie er telde. Zetten of wissen twee verzoeken dezelfde rekening, dan zou zij dubbel
   tellen: dat blijft een botsing. */
'use strict';
const { isDeepStrictEqual } = require('node:util');
const { voegVeilig } = require('./verzoekmerge');

const getal = v => Number(v) || 0;
const kaart = v => (v && typeof v === 'object' ? v : {});
const heeft = (o, k) => Object.hasOwn(o, k);
const vorm = r => r && Number.isFinite(r.gebruik) && r.perLid && typeof r.perLid === 'object' && r.rekeningen && typeof r.rekeningen === 'object';
const sleutels = (...m) => new Set(m.flatMap(Object.keys));
const zet = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: true, enumerable: true, configurable: true });

/* null: twee verzoeken raakten dezelfde rekening. */
function rij(b, o, h) {
  const perLid = {}, rekeningen = {};
  for (const id of sleutels(b.rekeningen, o.rekeningen, h.rekeningen)) {
    const wij = !isDeepStrictEqual(b.rekeningen[id], o.rekeningen[id]), zij = !isDeepStrictEqual(b.rekeningen[id], h.rekeningen[id]);
    if (wij && zij) return null;
    const van = wij ? o : h;
    if (heeft(van.rekeningen, id)) zet(rekeningen, id, van.rekeningen[id]);
  }
  for (const lid of sleutels(h.perLid, o.perLid)) zet(perLid, lid, getal(h.perLid[lid]) + getal(o.perLid[lid]) - getal(b.perLid[lid]));
  return { ...h, gebruik: h.gebruik + o.gebruik - b.gebruik, perLid, rekeningen };
}

const LEEG = { gebruik: 0, perLid: {}, rekeningen: {} };
function voegKortingSamen(basis, ons, hun) {
  const b = kaart(basis), o = kaart(ons), h = kaart(hun), uit = {};
  for (const k of sleutels(h, o)) {
    // een rij die een van beide weghaalde of anders vormde, gaat langs de strenge weg
    const telbaar = vorm(o[k]) && vorm(h[k]) && (b[k] === undefined || vorm(b[k]));
    const samen = telbaar ? rij(b[k] || LEEG, o[k], h[k]) : null;
    if (samen) zet(uit, k, samen);
    else { const v = voegVeilig(b[k], o[k], h[k], 'etenKortingGebruik.' + k); if (v !== undefined) zet(uit, k, v); }
  }
  return uit;
}

module.exports = { voegKortingSamen };

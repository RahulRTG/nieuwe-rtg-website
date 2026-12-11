/* Appmedia bevestigt iedere externe bestandsstap via de bestaande collectie-
   transactie. Geen kale save of I/O binnen de synchrone transactiebewerker. */
'use strict';
const crypto = require('node:crypto');
const { maakDistributie } = require('./distributie');
const { isVerlopen } = require('./tijdelijk');
function maakMediaOpslag(kern, bewerkCollectie, store) {
  const gereed = typeof bewerkCollectie === 'function' &&
    (['sqlite', 'postgres'].includes(store) || (store === 'ontwikkeling' && process.env.NODE_ENV !== 'production'));
  const eigenWaarde = (o, k) => o && Object.hasOwn(o, String(k)) ? o[String(k)] : null;
  const fotoRijen = (a, maak = false) => {
    const s = kern.samen.staat(a, !maak);
    if (!s.media && maak) s.media = [];
    return s.media || [];
  };
  function mediaBinding(s, key, sleutel) {
    const a = eigenWaarde(s.apps, sleutel), g = eigenWaarde(eigenWaarde(s.verleend, key), sleutel), v = eigenWaarde(s.versies, a?.live);
    const d = maakDistributie({ ...kern, S: () => s, app: id => eigenWaarde(s.apps, id), versie: id => eigenWaarde(s.versies, id), uitgever: org => eigenWaarde(s.uitgevers, org) });
    if (!a || !g || !v || v.status !== 'gepubliceerd' || !g.machtigingen?.includes('media.eigen') ||
        !v.manifest.machtigingen.includes('media.eigen') || isVerlopen(g.tot, kern.nu()) || !d.mag(key, sleutel)) return null;
    return crypto.createHash('sha256').update(JSON.stringify([a.live, g.celId, g.runtimeRevisie || 0,
      g.samenRevisie || 0, g.machtigingen, g.doelen, d.bewijs(key, sleutel), eigenWaarde(s.uitgevers, a.org)?.status])).digest('hex');
  }
  async function bewerk(sleutel, fn) {
    if (!gereed) throw new Error('Deze mediastore heeft geen bevestigende collectietransactie.');
    return bewerkCollectie({ appstore: 'kaart' }, ({ appstore: s }) => {
      const a = eigenWaarde(s.apps, sleutel); if (!a) throw new Error('De app bestaat niet meer.');
      const r = fn({ s, a, rijen: fotoRijen(a, true) });
      return r === undefined ? null : JSON.parse(JSON.stringify(r));
    });
  }
  const markeer = m => { if (m.stand !== 'gewist') { m.stand = 'wissen'; m.alt = ''; m.fout = null; } };
  return { gereed, binding: mediaBinding, bewerk, markeer, fotoRijen };
}
module.exports = { maakMediaOpslag };

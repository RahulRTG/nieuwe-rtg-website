/* VOORAF BETALEN IN DE MALL EN BIJ RTG THUIS (besluiten van 30 december 2026).
   De betaling zelf draagt een vaste sleutel per bestelling of verblijf in RTG Pay;
   daarom bewaart de route geen antwoord. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/mall/bestelling/betaal': stand('de betaling heeft de vaste sleutel mall:<id>; wie al betaald heeft krijgt herhaald')
};
module.exports = { SLEUTELS };

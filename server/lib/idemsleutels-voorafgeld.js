/* VOORAF BETALEN IN DE MALL EN BIJ RTG THUIS (besluiten van 30 december 2026).
   De betaling zelf draagt een vaste sleutel per bestelling of verblijf in RTG Pay;
   daarom bewaart de route geen antwoord. */
'use strict';
const stand = (waarom) => ({ nietIdempotent: true, waarom });

const SLEUTELS = {
  'POST /api/mall/bestelling/betaal': stand('de betaling heeft de vaste sleutel mall:<id>; wie al betaald heeft krijgt herhaald'),
  'POST /api/mall/bestelling/maand': stand('elke maand heeft de vaste sleutel mall-maand:<id>:<nr>; opzeggen en wisselen lezen eerst de stand en geven herhaald'),
  'POST /api/mode/bezorg/ontvangst': stand('leest eerst de stand van de bestelling; al ontvangen of al gemeld geeft herhaald'),
  'POST /api/supplier/mode/bezorg/verstuur': stand('een bestelling die al onderweg is geeft herhaald; de eerste volgcode blijft staan'),
  'POST /api/thuis/betaal': stand('de betaling heeft de vaste sleutel thuis:<ref>; wie al betaald heeft krijgt herhaald'),
  'POST /api/office/service/klacht/geld': stand('een klacht krijgt een besluit; een tweede keer geeft herhaald, en het geld heeft de vaste sleutel van de klacht')
};
module.exports = { SLEUTELS };

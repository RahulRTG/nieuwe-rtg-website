/* HET ZELF TERUGBOEKEN (29 december 2026): wat is hier "hetzelfde verzoek"?
   De uitdagingen zijn bewust vers. De besluiten stuiten bij een herhaling op de
   toestand (409), en de boekingen eronder zijn al idempotent op het verzoek of de
   afspraak; de poort voegt daar niets toe. */
'use strict';
const vers = 'de ceremonie voor een terugkoop; een herhaalde challenge is een herbruikbare challenge';
const toestand = 'een herhaling stuit in de handler op de toestand (409), en de boeking is idempotent op het verzoek of de afspraak';
const SLEUTELS = {
  'POST /api/office/asset/terugkoop': { nietIdempotent: true, waarom: toestand },
  'POST /api/office/asset/terugkoop/opties': { nietIdempotent: true, waarom: vers },
  'POST /api/office/asset/terugkoop/risico': { nietIdempotent: true, waarom: toestand },
  'POST /api/office/asset/terugkoop/risico/opties': { nietIdempotent: true, waarom: vers },
  'POST /api/office/asset/terugkoop/risico/open': { leest: true },
  // Geldherstel (routes/kantoren/factuurcorrectie.js, rahul.js en assets.js)
  'POST /api/office/pay/factuurcorrectie/opties': { nietIdempotent: true, waarom: vers },
  'POST /api/office/asset/fees/opties': { nietIdempotent: true, waarom: vers },
  'POST /api/office/pay/factuurcorrectie/zoek': { leest: true },
  // een RTG-factuur aan een zaak afboeken (routes/kantoren/rtgfactuur.js)
  'POST /api/office/pay/rtgfactuur/open': { leest: true },
  'POST /api/office/pay/rtgfactuur': { nietIdempotent: true, waarom: 'een herhaling vindt een factuur die al is afgeboekt en zegt dat (herhaald: true); er komt geen tweede regel' },
  'POST /api/office/rahul': { leest: true },
  'POST /api/supplier/care/terugbetaal': { nietIdempotent: true, waarom: toestand }
};
module.exports = { SLEUTELS };

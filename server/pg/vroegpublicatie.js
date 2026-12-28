/* PostgreSQL-opslag, deel "vroegpublicatie": wat een vroege commit vastlegde, naar de
   levende werkkopie. Gedeeld door de twee paden die midden in een verzoek committen
   (./collectietransactie.js en ./economische-boeking.js): de samenvoeging met wat er
   intussen lokaal veranderde (../db/collectie-publicatie.js), en de boekhouding waaraan de
   gewone flush (./sync.js) ziet dat deze collectie bij is. */
'use strict';

const publiceerCollectie = require('../db/collectie-publicatie');
const { onthoud } = require('./verzoekbasis');

const lengte = v => Array.isArray(v) ? v.length :
  (v && typeof v === 'object' ? Object.keys(v).length : 0);

module.exports = ({ toegepast, laatsteJson, laatsteGrootte, laatsteLengte, laatsteCheck }) =>
  function publiceer(dataNu, { k, basisJson, waarde, json, versie, combineer }) {
    const uit = publiceerCollectie({ dataNu, sleutel: k, basisJson, commitWaarde: waarde,
      commitJson: json, versie, toegepast, laatsteJson, combineer });
    if (!uit.cacheBijgewerkt) return;
    onthoud(dataNu[k], json);
    laatsteGrootte.set(k, json.length);
    laatsteLengte.set(k, lengte(waarde));
    laatsteCheck.set(k, Date.now());
  };

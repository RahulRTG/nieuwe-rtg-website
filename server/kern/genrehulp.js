/* Gedeelde hulpjes voor de genre-kernen (verzorging, clubs, ...):
   tijd- en datumvormen, id's en pasnummers, lijst-caps en de opslag per zaak.
   Die begint leeg; voorbeelden bestaan alleen in Magnaat Test (./inrichting.js). */

const MAX_LIJST = 200;
const { TIJD, DATUM } = require('./vormen');
const { maakInrichting } = require('./inrichting');

const maakHulp = ({ db, save, crypto, schoon }) => {
  const nu = () => new Date().toISOString();
  return {
    nu,
    vandaag: () => nu().slice(0, 10),
    id: p => p + crypto.randomBytes(3).toString('hex'),
    pas: p => p + '-' + crypto.randomBytes(2).toString('hex').toUpperCase(),
    cap: (lijst, max) => { if (lijst.length > max) lijst.length = max; },
    // geeft { zaakVan, inrichting } voor een soort zaak
    zaakbak: (naam, cap, voorbeeld) => maakInrichting({ db, save, crypto, schoon, cap, voorbeeld,
      kaart: () => (db.data[naam] = db.data[naam] || {}) }),
    plusMin: (tijd, minuten) => {
      const t = Number(tijd.slice(0, 2)) * 60 + Number(tijd.slice(3)) + minuten;
      return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
    }
  };
};

module.exports = { MAX_LIJST, TIJD, DATUM, maakHulp };

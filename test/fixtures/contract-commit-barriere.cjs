'use strict';
// Alleen het tijdstip van de echte commit wordt gestuurd. Routes, gezag,
// PostgreSQL en transacties blijven de gewone implementaties.
const fs = require('node:fs'), path = require('node:path');
if (process.env.NODE_ENV !== 'test') throw new Error('Commitbarrière is uitsluitend voor de testserver.');
const pg = require('../../server/pg'), maak = pg.maakPg;
pg.maakPg = (...args) => {
  const motor = maak(...args), commit = motor.commitVerzoek;
  motor.commitVerzoek = async (...invoer) => {
    const map = process.env.RTG_CONTRACT_COMMIT_BARRIER;
    const werk = (invoer[1] || []).some(w => w.sleutel === 'werkruimtes');
    if (map && werk && fs.existsSync(path.join(map, 'arm'))) {
      fs.unlinkSync(path.join(map, 'arm'));
      fs.writeFileSync(path.join(map, 'gelezen'), 'routecontrole voltooid; commit nog niet begonnen');
      const eind = Date.now() + 15000;
      while (!fs.existsSync(path.join(map, 'vrij'))) {
        if (Date.now() > eind) throw new Error('Test liet de contractcommit niet vrij.');
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    return commit(...invoer);
  };
  return motor;
};
require('../../server/server');

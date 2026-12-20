'use strict';
// Alleen deze testserver: faal na de duurzame uitnodigingsclaim, voor activatie.
if (process.env.NODE_ENV !== 'test') throw new Error('Aanname-storing is uitsluitend voor de testserver.');
const fs = require('node:fs');
const accounts = require('../../server/accounts');
const activeer = accounts.activateStaff;
accounts.activateStaff = (...args) => {
  const vlag = process.env.RTG_AANNAME_STORING;
  if (vlag && fs.existsSync(vlag)) {
    fs.unlinkSync(vlag);
    throw new Error('test: personeelsactivatie onderbroken');
  }
  return activeer(...args);
};
// Een storing ná activatie, vóór de brug of na haar commit maar vóór antwoord.
const pad = require.resolve('../../server/kern/concern/aanname');
const maak = require(pad);
require.cache[pad].exports = ctx => {
  const api = maak(ctx), brug = api.dienstverbandUitAanname;
  api.dienstverbandUitAanname = args => {
    const vlag = process.env.RTG_DIENSTVERBAND_STORING;
    if (!vlag || !fs.existsSync(vlag)) return brug(args);
    const moment = fs.readFileSync(vlag, 'utf8'); fs.unlinkSync(vlag);
    if (moment === 'wacht') return (async () => {
      fs.writeFileSync(vlag + '.klaar', JSON.stringify({ uitnodiging: args.aanname.id }));
      const einde = Date.now() + 20000;
      while (!fs.existsSync(vlag + '.verder')) {
        if (Date.now() > einde) throw new Error('test: vrijgave dienstverband ontbreekt');
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      fs.unlinkSync(vlag + '.verder');
      return brug(args);
    })();
    if (moment === 'voor') throw new Error('test: na activatie, vóór dienstverband');
    return Promise.resolve(brug(args)).then(() => { throw new Error('test: antwoord na commit verloren'); });
  };
  return api;
};
require('../../server/server');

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
require('../../server/server');

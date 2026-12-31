/* De geboortedatum die een keurder van het document overnam (routes/office/verificaties.js).
   Een zelf getypte datum is er geen: dan komt er null uit. */
'use strict';

module.exports = (accounts) => (id) => {
  const md = accounts.getMemberState(id) || {};
  return md.geborenBron === 'paspoort' ? md.geboren || null : null;
};

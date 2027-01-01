'use strict';
const assert = require('node:assert/strict');
module.exports = async function controleerWidgetMailDeur(api, tokM, tokW) {
  const previewM = await api('/api/supplier/rtmail/inbox', { overzicht: true }, tokM);
  assert.equal(previewM.status, 200);assert.ok(previewM.body.berichten.some(m => m.onderwerp === 'Nieuwe sollicitatie'));
  assert.ok(previewM.body.berichten.every(m => !('tekst' in m) && !('id' in m)));
  const previewW = await api('/api/supplier/rtmail/inbox', { overzicht: true, manager: true, adres: 'KIKUNOI@partner.rtg' }, tokW);
  assert.equal(previewW.status, 200);assert.equal(previewW.body.berichten.some(m => m.onderwerp === 'Nieuwe sollicitatie'), false);
  assert.equal(previewM.body.berichten.find(m => m.onderwerp === 'Nieuwe sollicitatie').gelezen, false);
};

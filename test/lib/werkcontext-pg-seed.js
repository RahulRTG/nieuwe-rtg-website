'use strict';
// Testdata, geen brokerpreview: de bestaande opslageigenaar maakt de ontvangstbasis.
module.exports = h => h.bewerk({ experiencePlatform: 'kaart' }, v =>
  h.opslag.metWortel(v.experiencePlatform, () => h.opslag.previewZet('user-42', {
    id: 'preview-P', intent: 'workos.command', fingerprint: 'fingerprint-P',
    createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 300000).toISOString()
  })), { duurzaam: true });

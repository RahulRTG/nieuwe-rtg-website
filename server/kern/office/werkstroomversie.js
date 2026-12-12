'use strict';
const { createHash } = require('node:crypto');

// Een beoordeling hoort bij de inhoud, niet uitsluitend bij een tijdstempel:
// twee wijzigingen kunnen binnen dezelfde milliseconde vallen.
module.exports = d => createHash('sha256').update(JSON.stringify({
  id: d.id, key: d.key, soort: d.soort, titel: d.titel, inhoud: d.inhoud,
  fase: d.fase || 'concept', gewijzigd: d.gewijzigd, beheer: d.beheer || null
})).digest('hex');

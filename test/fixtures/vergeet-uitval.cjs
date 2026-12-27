/* Voorzet (NODE_OPTIONS -r) voor vergeten-samenloop.pg.test.js: deze server valt uit zodra hij het
   eerste bestand van een lid van de schijf wil halen (foto, kluis of identiteitsbewijs). De wissing
   staat dan vast en er is nog niets opgeruimd. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const echt = fs.unlinkSync, VAN_LEDEN = ['media', 'bestanden', 'uploads'].map((m) => path.join(process.env.RTG_DATA_DIR || '', m) + path.sep);
fs.unlinkSync = function (pad) {
  if (VAN_LEDEN.some((map) => String(pad).startsWith(map))) process.kill(process.pid, 'SIGKILL');
  return echt.apply(this, arguments);
};

/* HET BOUWBEWIJS VAN DE MOTOR, voor test/pay-motorbron.test.js. Die toets eist dat
   de bouw vastlegt welke bron en welke binary bij elkaar horen. `npm run test`,
   `test:deel` en `test:gate` bouwen de motor vlak hiervoor (de pre-haak), en de
   runner legt hier de twee afdrukken vast voordat er een toets begint.

   Is een bronbestand nieuwer dan de binary, of ontbreekt de binary, dan komt er
   GEEN bewijs en zakt die toets: een oude binary hoort niet bij deze bron. */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { motorBronAfdruk, motorBronBestanden } = require('../../test/lib/echte-motor');

function motorBewijs(wortel, omgeving) {
  if (omgeving.RTG_TOETS_MOTOR_BRON_SHA256 || omgeving.RTG_TOETS_MOTOR_BIN_SHA256) return {};
  const binary = omgeving.RTG_TOETS_MOTOR_BIN || path.join(wortel, 'motor', 'target', 'release', 'rtg-motor');
  if (!fs.existsSync(binary)) return {};
  const gebouwd = fs.statSync(binary).mtimeMs;
  if (motorBronBestanden().some((p) => fs.statSync(path.join(wortel, p)).mtimeMs > gebouwd)) return {};
  return { RTG_TOETS_MOTOR_BRON_SHA256: motorBronAfdruk(),
    RTG_TOETS_MOTOR_BIN_SHA256: crypto.createHash('sha256').update(fs.readFileSync(binary)).digest('hex') };
}
module.exports = { motorBewijs };

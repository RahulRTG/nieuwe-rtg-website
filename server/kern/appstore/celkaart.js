'use strict';

/* Kortlevende, versleutelde toegang tot uitsluitend een bundel. Geen
   ledensleutel in een URL. Elke bestandslezing toetst daarnaast de actuele
   toegang, installatie en versie; deze kaart kan die nooit vervangen. */
const crypto = require('crypto');
const path = require('path');
const { sleutel: sleutelbestand } = require('../../lib/sleutelbestand');
function maakCelkaart(dir, nu) {
  const sleutel = sleutelbestand(path.join(dir, 'appstore-celkaart.key'), 32);
  function geef(key, app, versie, verlening, toegang) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', sleutel, iv);
    const data = Buffer.from(JSON.stringify({ key, app, versie, verlening, toegang, tot: Date.parse(nu()) + 900000 }));
    const uit = Buffer.concat([c.update(data), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), uit]).toString('base64url');
  }
  function lees(token) {
    if (typeof token !== 'string' || token.length > 1200 || !/^[\w-]+$/.test(token)) return null;
    try {
      const b = Buffer.from(token, 'base64url');
      if (b.toString('base64url') !== token) return null;
      const c = crypto.createDecipheriv('aes-256-gcm', sleutel, b.subarray(0, 12));
      c.setAuthTag(b.subarray(12, 28));
      const v = JSON.parse(Buffer.concat([c.update(b.subarray(28)), c.final()]).toString());
      return v && v.tot > Date.parse(nu()) && v.key && v.app && v.versie ? v : null;
    } catch (e) { return null; }
  }
  return { geef, lees };
}
module.exports = { maakCelkaart };

/* Een domein kan de verwijzing vóór het schrijven duurzaam reserveren. Daardoor
   blijft ook een onderbroken upload vindbaar voor herstel en aantoonbaar wissen. */
'use strict';
const crypto = require('node:crypto');
const kluis = require('../kluis');
function maakPriveLeven({ backend, cache, put }) {
  const geldig = ref => typeof ref === 'string' && /^prive-[a-f0-9]{32}\.(png|jpg|pdf|webm|mp4)$/.test(ref);
  return {
    reserveerPrive(mime) {
      const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'application/pdf': 'pdf',
        'audio/webm': 'webm', 'video/webm': 'webm', 'audio/mp4': 'mp4', 'video/mp4': 'mp4' }[mime];
      if (!ext) throw new Error('Dit privéformaat is niet aangesloten.');
      return 'prive-' + crypto.randomBytes(16).toString('hex') + '.' + ext;
    },
    async schrijfPrive(ref, bytes) {
      if (!geldig(ref) || !Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 4 * 1024 * 1024) throw new Error('Ongeldig privébestand.');
      await put(ref, kluis.versleutelBestand(bytes, ref));
    },
    async wisPrive(ref) {
      if (!geldig(ref)) throw new Error('Ongeldige privéverwijzing.');
      // De bestaande del mag fouten inslikken. Daarom is afwezigheid van zowel
      // object als warme cache de voorwaarde voor een geslaagde wisontvangst.
      await backend.del(ref);
      if (cache) await cache.del(ref);
      if (await backend.has(ref) || (cache && await cache.has(ref))) throw new Error('Het bestand kon nog niet volledig worden gewist.');
      return true;
    }
  };
}
module.exports = { maakPriveLeven };

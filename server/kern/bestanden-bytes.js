/* Private byte storage of Bestanden; metadata and authorization stay at the owner.
   Flush the new blob and directory entries before returning its reference.
   A later uncertain database commit may own that blob: never delete it here. */
'use strict';
const fs = require('node:fs'), path = require('node:path');
const kluis = require('../kluis');
module.exports = ({ dir, crypto }) => {
  const opslag = path.resolve(dir, 'bestanden');
  function syncMap(map) {
    const fd = fs.openSync(map, 'r');
    try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  function schrijfBytes(buf) {
    const naam = crypto.randomBytes(16).toString('hex') + '.bin';
    const file = path.join(opslag, naam);
    let gemaakt = false;
    try {
      const nieuw = fs.mkdirSync(opslag, { recursive: true, mode: 0o700 });
      const inhoud = kluis.versleutelBestand(buf, naam);
      // Exclusive create: a collision must never overwrite someone else's blob.
      const fd = fs.openSync(file, 'wx', 0o600); gemaakt = true;
      try { fs.writeFileSync(fd, inhoud); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
      const ouder = path.dirname(nieuw ? path.resolve(nieuw) : opslag);
      let map = opslag;
      for (;;) {
        syncMap(map);
        if (map === ouder || path.dirname(map) === map) break;
        map = path.dirname(map);
      }
      return naam;
    } catch (e) {
      // No reference has escaped this function. Only our exclusive creation is disposable.
      if (gemaakt) { try { fs.unlinkSync(file); } catch (_) {} }
      throw e;
    }
  }
  function leesBytes(ref) {
    try {
      const naam = path.basename(String(ref || ''));
      return kluis.ontsleutelBestand(fs.readFileSync(path.join(opslag, naam)), naam);
    } catch (_) { return null; }
  }
  function wisBytes(ref) {
    try { fs.unlinkSync(path.join(opslag, path.basename(String(ref || '')))); } catch (_) {}
  }
  return { schrijfBytes, leesBytes, wisBytes };
};

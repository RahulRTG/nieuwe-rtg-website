/* Eenmalige, kortlevende uitdaging voor toestelbezit. Uitgifte en
   verbruik bewaren dezelfde staat; de binding blijft de handtekening toetsen. */
'use strict';
const { randomBytes } = require('crypto');
const klok = require('../../lib/klok');
module.exports = ({ uitdagingen, save, UITDAGING_MS }) => {
  /* ---- de uitdaging ---- */
  function uitdaging(lidKey) {
    if (!lidKey) return { error: 'Geen sessie.' };
    const nonce = randomBytes(24).toString('base64url');
    const kast = uitdagingen();
    kast[String(lidKey)] = { nonce, tot: klok.nu() + UITDAGING_MS };
    for (const [k, v] of Object.entries(kast)) if (!v || Number(v.tot) < klok.nu()) delete kast[k];
    save();
    return { nonce, geldigMs: UITDAGING_MS };
  }

  function pakUitdaging(lidKey) {
    const kast = uitdagingen();
    const u = kast[String(lidKey)];
    if (!u || Number(u.tot) < klok.nu()) { delete kast[String(lidKey)]; save(); return null; }
    delete kast[String(lidKey)];   // een uitdaging is voor EEN keer
    save();
    return u.nonce;
  }

  return { uitdaging, pakUitdaging };
};

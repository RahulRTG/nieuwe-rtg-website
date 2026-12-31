/* Eenmalige, kortlevende uitdaging voor toestelbezit. Uitgifte en
   verbruik bewaren dezelfde staat; de binding blijft de handtekening toetsen. */
'use strict';
const { randomBytes } = require('crypto');
const klok = require('../../lib/klok');
module.exports = ({ bewerkCollectie, UITDAGING_MS }) => {
  /* ---- de uitdaging ---- */
  function uitdaging(lidKey) {
    if (!lidKey) return { error: 'Geen sessie.' };
    const nonce = randomBytes(24).toString('base64url');
    return bewerkCollectie('toesteluitdaging', kast => {
      const nu = klok.nu();
      kast[String(lidKey)] = { nonce, tot: nu + UITDAGING_MS };
      for (const [k, v] of Object.entries(kast)) if (!v || Number(v.tot) < nu) delete kast[k];
      return { nonce, geldigMs: UITDAGING_MS };
    });
  }

  /* Een uitdaging is voor EEN keer, en juist een MISLUKTE poging verbruikt hem. Pakken is
     daarom een eigen stap, vastgelegd voordat iemand naar de handtekening kijkt: van twee
     die tegelijk komen krijgt er een hem. */
  const pakUitdaging = (lidKey) => bewerkCollectie('toesteluitdaging', kast => {
    const k = String(lidKey), u = Object.hasOwn(kast, k) ? kast[k] : null;
    delete kast[k];
    return u && Number(u.tot) >= klok.nu() ? u.nonce : null;
  });

  return { uitdaging, pakUitdaging };
};

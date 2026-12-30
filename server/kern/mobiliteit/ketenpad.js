/* Van welke stand naar welke, zonder een stap over te slaan (deelmodule van ./appbrug.js). */
'use strict';
module.exports = (K) => {
  /* De kortste weg door de HOOFDketen, van waar de opdracht staat naar waar hij
     heen moet. Breedte-eerst over VOLGENDE, en alleen langs standen die in
     KETEN staan: een pad via `incident` zou een storing verzinnen die er niet
     was. Geeft [] als er geen weg is (dan staat de opdracht al voorbij het
     doel, of ligt hij op een uitzondering). */
  return function padNaar(van, naar) {
    if (van === naar) return [];
    const inKeten = new Set(K.KETEN);
    const gezien = new Set([van]);
    let rand = [[van, []]];
    for (let diepte = 0; diepte < K.KETEN.length && rand.length; diepte++) {
      const nieuw = [];
      for (const [stand, pad] of rand) {
        for (const volgende of (K.VOLGENDE[stand] || [])) {
          if (!inKeten.has(volgende) || gezien.has(volgende)) continue;
          const p = pad.concat(volgende);
          if (volgende === naar) return p;
          gezien.add(volgende);
          nieuw.push([volgende, p]);
        }
      }
      rand = nieuw;
    }
    return null;
  };
};

/* HOOGSTENS ZOVEEL TEGELIJK. `Promise.all` over een lijst van de gebruiker start alles in
   een keer: een site met tweehonderd zinnen werd tweehonderd vertaalverzoeken tegelijk. Hier
   lopen er hoogstens `n`, en het antwoord staat in de volgorde van de lijst. */
'use strict';
module.exports = async function hoogstens(n, lijst, werk) {
  const uit = new Array(lijst.length);
  let volgende = 0;
  async function baan() {
    while (volgende < lijst.length) { const i = volgende++; uit[i] = await werk(lijst[i], i); }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, n), lijst.length) }, baan));
  return uit;
};

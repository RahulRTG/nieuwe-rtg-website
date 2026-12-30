/* pgwire, deel "ontvangst": berichten uit de bytestroom halen. Een bericht is 1 byte type + Int32 lengte (inclusief
   zichzelf) + inhoud, en de grenzen van de stukjes die binnenkomen zeggen niets over de grenzen van de berichten.

   PAS AAN ELKAAR ALS HET BERICHT COMPLEET IS. Een rij van enkele MB komt in tientallen tot honderden stukjes. Wie bij
   elk stukje alles aan elkaar zet, kopieert steeds opnieuw wat er al was: het werk groeit met het kwadraat van de rij.
   Hier wachten de stukjes in een lijst tot er genoeg is, en dan is het een kopie. */
'use strict';

const KOP = 5;
const LEEG = Buffer.alloc(0);

module.exports = function maakOntvangst(verwerk, fout) {
  let stukken = [], vol = 0, nodig = KOP;

  /* Wat overblijft is een blik op de ouder-allocatie. Een lege rest laten we los en een kleine rest in een grote ouder
     kopieren we uit, anders houdt elke poolverbinding de grootste respons ooit vast. */
  function bewaar(rest) {
    stukken = []; vol = rest.length;
    if (!vol) return;
    const ouder = rest.buffer.byteLength;
    stukken.push(ouder > 65536 && vol < ouder / 4 ? Buffer.from(rest) : rest);
  }

  function neem(data) {
    stukken.push(data); vol += data.length;
    if (vol < nodig) return;
    let buf = stukken.length > 1 ? Buffer.concat(stukken, vol) : data;
    stukken = []; vol = 0; nodig = KOP;
    while (buf.length >= KOP) {
      const len = 1 + buf.readInt32BE(1);
      if (buf.length < len) { nodig = len; break; }
      const type = String.fromCharCode(buf[0]), inhoud = buf.subarray(KOP, len);
      buf = buf.subarray(len);
      try { verwerk(type, inhoud); } catch (e) { bewaar(buf); fout(e); return; }
    }
    bewaar(buf.length ? buf : LEEG);
  }

  return { neem, wacht: () => vol };
};

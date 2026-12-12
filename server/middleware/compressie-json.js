/* Compressie van API-antwoorden. Statische bestanden en hun cache hebben
   een eigen levensduur; de encodingkeuze komt uit de gedeelde configuratie. */
'use strict';
const zlib = require('zlib');
module.exports = ({ wilBrotli, wilGzip, BR_ANTWOORD }) => {
/* De API-antwoorden. Kleine antwoorden laten we met rust: onder ongeveer een
   kilobyte kost comprimeren meer dan het oplevert. */
function jsonGzip() {
  return (req, res, next) => {
    const br = wilBrotli(req);
    if (!br && !wilGzip(req)) return next();
    const gewoonJson = res.json.bind(res);
    res.json = (data) => {
      let s;
      try { s = JSON.stringify(data); } catch (e) { return gewoonJson(data); }
      if (typeof s !== 'string' || s.length < 1024 || res.headersSent) return gewoonJson(data);
      /* ASYNCHROON, EN DAT IS HIER GEEN SMAAKKWESTIE.

         Dit stond op brotliCompressSync/gzipSync, en die doen hun rekenwerk OP
         DE EVENT-LOOP: zolang zlib bezig is staat de hele server stil, ook voor
         verzoeken die niets met dit antwoord te maken hebben. Gemeten met gzip-6
         op een echt API-antwoord: 0,8 ms bij 164 kB, 4,2 ms bij 827 kB, 16,3 ms
         bij 3320 kB (brotli-4 vergelijkbaar). Dat lijkt weinig tot je het maal
         de doorvoer doet -- bij 300 van die verzoeken per seconde is het een
         kwart seconde per seconde, en het slaat neer op de p99 van ELK verzoek,
         ook de kleine die zelf niet eens gecomprimeerd worden.

         De asynchrone vorm rekent in de threadpool en levert byte-voor-byte
         dezelfde uitvoer (nagemeten met Buffer.equals). De statische laag
         hieronder blijft synchroon: die comprimeert een bestand EEN keer en
         bewaart het, dus daar valt geen herhaald werk weg te halen.

         De koppen worden pas gezet als de compressie GELUKT is: zou
         Content-Encoding er al staan en de compressie daarna falen, dan beloofde
         het antwoord een verpakking die er niet is. */
      /* De idem-poort hangt BINNEN deze wikkel en zag een antwoord dat hier
         gecomprimeerd wordt nooit (zie server/lib/idem-poort.js, idemZie). */
      const idemZie = res[Symbol.for('rtg.idemZie')];
      if (typeof idemZie === 'function') idemZie(data);
      const bron = Buffer.from(s);
      const klaar = (err, uit) => {
        if (res.headersSent) return;
        if (err || !uit) {
          /* Niets slaat stil over (LAT.md regel 5): onverpakt bezorgen is de
             juiste uitwijk, maar hij hoort geteld te worden. De synchrone vorm
             zou hier gegooid hebben en dus zichtbaar zijn geweest. */
          try { require('../log').log.warn('compressie mislukt (' + (err && err.message) + '); onverpakt bezorgd.'); } catch (e) {}
          return gewoonJson(data);
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', br ? 'br' : 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.send(uit);
      };
      if (br) zlib.brotliCompress(bron, BR_ANTWOORD, klaar);
      else zlib.gzip(bron, { level: 6 }, klaar);
      return res;
    };
    next();
  };
}


  return jsonGzip;
};

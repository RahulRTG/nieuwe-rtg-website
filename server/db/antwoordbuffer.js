/* HET ANTWOORD WACHT OP DE OPSLAG (./postgres-verzoeken.js). Wat een route schrijft ligt hier
   tot het verzoek vaststaat; een GET die niets wijzigde mag meteen stromen.

   `r` is het lopende verzoek: { req, res, ctx }. De ctx staat hier nergens in een eigen
   variabele, want hij wisselt als het verzoek een tweede kans krijgt (./herkans.js). */
'use strict';

const context = require('./verzoekcontext');

module.exports = function houdVast(r, { eisGezond, stromen }) {
  const { req, res } = r;
  const echt = naam => (typeof res[naam] === 'function' ? res[naam].bind(res) : null);
  const oud = { end: echt('end'), write: echt('write'), writeHead: echt('writeHead'), flushHeaders: echt('flushHeaders') };
  const wacht = [];
  const leest = req.method === 'GET' || req.method === 'HEAD';
  let hersteld = false;

  function herstel() {
    if (hersteld) return;
    hersteld = true;
    for (const naam of Object.keys(oud)) if (oud[naam]) res[naam] = oud[naam];
  }
  const stroomMagOpen = () => leest && !r.ctx.opslaan && !r.ctx.voorCommit.length &&
    !context.heeftDeelnemers(r.ctx) && !context.onbevestigdeWijzigingen(r.ctx).length;
  function openStroom(doe) {
    if (!stroomMagOpen()) return false;
    eisGezond();
    r.ctx.stroom = true; stromen.add(res); herstel();
    doe();
    return true;
  }

  if (oud.writeHead) res.writeHead = (status, arg2, arg3) => {
    res.statusCode = status;
    const koppen = typeof arg2 === 'string' ? arg3 : arg2;
    if (typeof arg2 === 'string') res.statusMessage = arg2;
    if (Array.isArray(koppen)) {
      for (let i = 0; i + 1 < koppen.length; i += 2) res.setHeader(koppen[i], koppen[i + 1]);
    } else if (koppen) for (const k of Object.keys(koppen)) res.setHeader(k, koppen[k]);
    return res;
  };
  if (oud.flushHeaders) res.flushHeaders = () => {
    if (openStroom(() => oud.flushHeaders())) return;
    /* flushHeaders is geen cosmetische hint: de aanroeper verklaart dat
       vanaf dit punt een langlevend antwoord begint. Wanneer eerdere
       middleware in hetzelfde GET-verzoek toch een opslagmutatie heeft
       klaargezet, kan die stroom nooit veilig tot de latere end()/COMMIT
       wachten. Stil bufferen zou de client onbeperkt laten hangen. */
    if (leest) {
      const e = new Error('Een antwoordstroom kan niet openen na een onbevestigde opslagmutatie.');
      e.code = 'PG_STREAM_MUTATIE';
      throw e;
    }
    /* Een gewone muterende response mag flushHeaders aanroepen, maar de
       echte kop blijft tot de latere requestcommit gebufferd. */
    r.ctx.koppenGevraagd = true;
  };
  if (oud.write) res.write = (...a) => {
    if (openStroom(() => oud.write(...a))) return true;
    wacht.push(a); return true;
  };

  /* Het verzoek staat vast: alles wat wachtte gaat nu echt de deur uit. */
  function verstuur(args) {
    herstel();
    for (const a of wacht) oud.write(...a);
    return oud.end(...args);
  }
  return { wacht, herstel, verstuur, end: oud.end };
};

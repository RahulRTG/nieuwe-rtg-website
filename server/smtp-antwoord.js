/* Eén antwoordkanaal voor smarthost en directe MX-bezorging. Een volledig
   antwoord kan voor lees() binnenkomen; sluiting of timeout mag geen wachtende
   achterlaten die later het antwoord op een ander commando opeet. De twee
   bestaande tekstformaten blijven expliciet: kaal voor submission, inclusief
   SMTP-codes voor directe bezorging. */
'use strict';
const CRLF = '\r\n';

module.exports = function maakLezer(socket, { timeout = 0, encoding = 'utf8', ruweTekst = false } = {}) {
  let buf = '', huidig = [], stuk = null;
  const klaar = [], wachters = [];
  const breek = err => {
    if (stuk) return;
    stuk = err;
    while (wachters.length) wachters.shift().reject(err);
  };
  socket.on('data', chunk => {
    if (stuk) return;
    buf += Buffer.isBuffer(chunk) ? chunk.toString(encoding) : String(chunk);
    let i;
    while ((i = buf.indexOf(CRLF)) >= 0) {
      const lijn = buf.slice(0, i); buf = buf.slice(i + 2);
      huidig.push(lijn);
      if (/^\d{3}-/.test(lijn)) continue;
      if (/^\d{3}( |$)/.test(lijn)) {
        const code = Number(lijn.slice(0, 3));
        const tekst = ruweTekst ? huidig.join(CRLF).trim() : huidig.map(l => l.slice(4)).join('\n');
        huidig = [];
        const antwoord = { code, tekst };
        if (wachters.length) wachters.shift().resolve(antwoord);
        else klaar.push(antwoord);
      }
    }
  });
  socket.on('error', breek);
  socket.on('close', () => breek(new Error('SMTP: verbinding gesloten')));
  return {
    lees() {
      if (klaar.length) return Promise.resolve(klaar.shift());
      if (stuk) return Promise.reject(stuk);
      return new Promise((resolve, reject) => {
        let timer;
        const af = fn => waarde => { clearTimeout(timer); fn(waarde); };
        wachters.push({ resolve: af(resolve), reject: af(reject) });
        if (timeout) timer = setTimeout(() => breek(new Error('de mailserver antwoordde niet binnen ' + timeout + ' ms')), timeout);
      });
    }
  };
};

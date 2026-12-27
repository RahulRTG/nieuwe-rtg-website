/* IMAP: de verbinding. Het GESPREK staat in ./imap.js.

   Deze splitsing is meer dan een omvangkwestie. Een protocol-adapter die zijn
   sockets kent, is alleen te beproeven met een echte verbinding erbij -- en
   dan toets je het netwerk in plaats van het protocol. Nu neemt ./imap.js
   regels aan en geeft regels terug, en doet dit bestand het saaie deel:
   verbinden, regels knippen, en de deur dichtdoen.

   ZONDER TLS-SLEUTEL PRAAT HIJ PLAT, en dan logt alleen iemand op deze machine
   nog in: een doorgeefluik dat hier de TLS afhandelt. Wie van een andere machine
   komt, hoort dat inloggen uit staat (./imap.js). Een mailpoort die stilzwijgend
   onversleuteld luistert, is precies hoe wachtwoorden over een kantoornetwerk
   gaan zwerven. Staat hij zonder sleutel op een netwerk, dan start de app in
   productie niet (config/productie-communicatie.js). */
'use strict';
const net = require('net');
const tls = require('tls');
const maakGesprek = require('./imap');
const tlsBeleid = require('./lib/tls-beleid');
const { isLoopback } = require('./lib/luisteradres');

const CRLF = '\r\n';

module.exports = (opties) => {
  /* Poort, host en tlsOpties UIT DE OPTIES halen, zoals ./smtp-in-server.js dat
     ook doet. Die regel ontbrak hier: start() gebruikte de drie namen wel maar
     bond ze nergens, dus elke poging om IMAP aan te zetten liep op een
     ReferenceError -- keurig weggevangen door de try/catch van de aanroeper, die
     er "[imap] niet gestart" van maakte. Een deur die nooit opengaat en dat
     meldt als een detail. */
  const { poort, host, tlsOpties } = opties || {};
  const gesprek = maakGesprek(opties);

  /* De server. `tlsOpties` met een sleutel en certificaat maakt er IMAPS van;
     zonder draait hij plat. Met TLS geldt hetzelfde beleid als op de voordeur:
     over deze lijn gaat bij elke inlog een apparaatsleutel die een half jaar tot
     een jaar geldig is. */
  function start() {
    const onConn = (sok) => {
      sok.setEncoding('utf8');
      let buf = '';
      const peer = String(sok.remoteAddress || '').replace(/^::ffff:/, '');
      const s = gesprek.sessie((tekst) => { try { sok.write(tekst); } catch (e) {} }, { plat: !sok.encrypted && !isLoopback(peer) });
      sok.write('* OK RTG Mail IMAP klaar' + CRLF);
      sok.on('data', async (stuk) => {
        buf += stuk;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const regel = buf.slice(0, i).replace(/\r$/, '');
          buf = buf.slice(i + 1);
          try { if (await s.regel(regel) === 'sluiten') sok.end(); }
          catch (e) { try { sok.write('* BAD er ging iets mis' + CRLF); } catch (e2) {} }
        }
      });
      sok.on('error', () => {});
    };
    const srv = tlsOpties && tlsOpties.key ? tls.createServer({ ...tlsBeleid.inkomend(), ...tlsOpties }, onConn) : net.createServer(onConn);
    return new Promise((res) => srv.listen(poort || 1143, host || '127.0.0.1', () => res(srv)));
  }

  return { start, gesprek };
};

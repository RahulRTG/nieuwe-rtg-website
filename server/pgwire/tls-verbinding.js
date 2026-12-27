/* PostgreSQL SSLRequest en geverifieerde TLS-upgrade.

   Afgesplitst van client.js om de wireclient leesbaar te houden. De transport-
   policy beslist vooraf óf een verbinding is toegestaan; deze laag voert de
   beloofde CA- en hostnaamcontrole werkelijk uit.

   Groepen, vloer en suites komen uit het TLS-beleid van het huis. Over deze lijn
   gaat alles wat wij bewaren, dus TLS 1.3 en hybride voorop, tenzij de connection
   string iets anders zegt (./transport.js). */
'use strict';

const net = require('net');
const tls = require('tls');
const beleid = require('../lib/tls-beleid');
const { isInterneHost } = require('./transport');

function profiel({ tlsbeleid, tlsVloer }) {
  const p = Object.assign(beleid.extern(), { minVersion: tlsVloer || 'TLSv1.3' });
  if (tlsbeleid === 'hybride') p.ecdhCurve = beleid.clientGroepen('eis');
  if (tlsbeleid === 'klassiek') p.ecdhCurve = beleid.clientGroepen('klassiek');
  return p;
}

/* OpenSSL zegt "handshake failure". Wie de database beheert, moet lezen wat er
   ontbreekt en niet gaan zoeken in het netwerk of het certificaat. */
function vertaal(fout, cfg) {
  const zeg = tekst => Object.assign(new Error('pg: ' + tekst, { cause: fout }), { code: 'RTG_TLS_GEEN_HYBRIDE' });
  if (cfg.tlsbeleid === 'hybride' && beleid.weigertHybride(fout))
    return zeg('de server biedt geen hybride groep aan, en tlsbeleid=hybride laat niets anders toe');
  if (/protocol[ _]version/i.test(fout.code + ' ' + fout.message))
    return zeg('de server spreekt geen TLS 1.3; alleen ssl_min_protocol_version=TLSv1.2 in de connection string laat TLS 1.2 toe');
  return fout;
}

function openSsl(client, opts, reject) {
  const groepen = profiel(client.cfg);      // werpt hier, voor er een socket is
  // SSLRequest: Int32(8), Int32(80877103); server antwoordt S of N.
  const rauw = net.connect(opts, () => {
    const m = Buffer.alloc(8);
    m.writeInt32BE(8, 0); m.writeInt32BE(80877103, 4); rauw.write(m);
  });
  rauw.once('data', (antwoord) => {
    if (antwoord[0] !== 0x53) {
      reject(new Error('pg: server weigert SSL')); rauw.destroy(); return;
    }
    const ssl = client.cfg.ssl && typeof client.cfg.ssl === 'object' ? client.cfg.ssl : {};
    const verifieer = ssl.rejectUnauthorized !== false;
    const identiteit = String(ssl.servername || client.cfg.host || opts.host);
    const tlsOpties = { socket: rauw, rejectUnauthorized: verifieer, ...groepen };
    /* IP-adressen horen niet in SNI, maar worden wel als IP-SAN gecontroleerd.
       Namen worden zowel als SNI als verificatie-identiteit doorgegeven. */
    if (net.isIP(identiteit) === 0) tlsOpties.servername = identiteit;
    if (verifieer)
      tlsOpties.checkServerIdentity = (_naam, cert) => tls.checkServerIdentity(identiteit, cert);
    for (const naam of ['ca', 'cert', 'key', 'crl', 'ciphers', 'ecdhCurve', 'minVersion']) {
      if (ssl[naam] != null) tlsOpties[naam] = ssl[naam];
    }
    // een losse optie draait `hybride` niet terug, net zomin als verify-full
    if (client.cfg.tlsbeleid === 'hybride') Object.assign(tlsOpties, { ecdhCurve: groepen.ecdhCurve, minVersion: groepen.minVersion });
    let staat = false;
    const veilig = tls.connect(tlsOpties, () => {
      staat = true;
      if (verifieer && !veilig.authorized) {
        const e = new Error('pg: TLS-peer niet vertrouwd' +
          (veilig.authorizationError ? ': ' + veilig.authorizationError : ''));
        client._fout(e); veilig.destroy(); return;
      }
      if (!isInterneHost(client.cfg.host)) beleid.meldKlassiek('PostgreSQL op ' + client.cfg.host, veilig);
      client._verzendStartup();
    });
    client.sock = veilig;
    veilig.setNoDelay(true);
    veilig.on('data', data => client._ontvang(data));
    veilig.on('error', fout => client._fout(staat ? fout : vertaal(fout, client.cfg)));
    veilig.on('close', () => client._sluiten());
  });
  rauw.on('error', fout => client._fout(fout));
  return rauw;
}

module.exports = { openSsl };

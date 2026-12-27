'use strict';
/* Minimale echte PostgreSQL-TLS-voordeur: SSLRequest accepteren en na de
   handshake AuthenticationOk + ReadyForQuery teruggeven. Genoeg om te bewijzen
   dat pgwire de keten, de hostnaam en het TLS-beleid volgt, zonder een externe
   database. `beleid` zijn de TLS-opties van de serverkant; `gesprek` neemt het na
   de handdruk over van wie een echte login wil spelen (./pg-inlog.js). */
const net = require('net');
const tls = require('tls');

function pgBericht(type, payload) {
  const kop = Buffer.alloc(5);
  kop[0] = type.charCodeAt(0);
  kop.writeInt32BE(payload.length + 4, 1);
  return Buffer.concat([kop, payload]);
}

async function pgTlsServer(cert, key, beleid, gesprek) {
  const context = tls.createSecureContext({ cert, key, ...beleid });
  const sockets = new Set();
  const server = net.createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    socket.once('data', eerste => {
      if (eerste.length !== 8 || eerste.readInt32BE(0) !== 8 || eerste.readInt32BE(4) !== 80877103) {
        socket.destroy(); return;
      }
      socket.write(Buffer.from('S'), () => {
        const veilig = new tls.TLSSocket(socket, { isServer: true, secureContext: context });
        sockets.add(veilig);
        veilig.on('close', () => sockets.delete(veilig));
        veilig.on('error', () => {});
        if (gesprek) return gesprek(veilig);
        veilig.once('data', () => {
          const authOk = Buffer.alloc(4); authOk.writeInt32BE(0);
          veilig.write(Buffer.concat([pgBericht('R', authOk), pgBericht('Z', Buffer.from('I'))]));
        });
      });
    });
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    port: server.address().port,
    async sluit() {
      for (const socket of sockets) { try { socket.destroy(); } catch (e) {} }
      await new Promise(resolve => server.close(resolve));
    }
  };
}

module.exports = { pgTlsServer, pgBericht };

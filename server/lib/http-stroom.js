/* Een uitgaand verzoek waarvan het antwoord in stukken binnenkomt (Server-Sent
   Events van een OpenAI-compatibele modelserver). Naast ./http.js en niet erin:
   die client is bewust "geen streaming", en een herhaalpoging past hier niet.
   Een verzoek dat al tekst naar het lid heeft gestuurd, kun je niet stil
   opnieuw doen -- dan leest het lid twee antwoorden door elkaar. Daarom geen
   retries: een fout gaat terug naar de keten, die beslist.

   De timeout is een STILTE-timeout (geen enkel byte binnen `timeout` ms), geen
   totale looptijd: een lang antwoord dat gestaag binnenkomt is gezond.

   stroom({ url, json, headers, timeout }, opRegel) -> Promise van { status, tekst }
   opRegel(regel) krijgt elke volledige tekstregel van een 2xx-antwoord; bij een
   andere status komt de hele body terug in `tekst` en wordt opRegel niet
   aangeroepen. */
'use strict';
const https = require('https');
const http = require('http');
const beleid = require('./tls-beleid'); // extern profiel, net als ./http.js

function stroom(opties, opRegel) {
  return new Promise((resolve, reject) => {
    const u = new URL(opties.url);
    const mod = u.protocol === 'http:' ? http : https;
    const data = Buffer.from(JSON.stringify(opties.json));
    const headers = Object.assign({ 'content-type': 'application/json', accept: 'text/event-stream' },
      opties.headers, { 'content-length': data.length });
    const req = mod.request({ ...(mod === https ? beleid.extern() : {}), method: 'POST', hostname: u.hostname, port: u.port || undefined,
      path: u.pathname + u.search, headers }, (res) => {
      beleid.meldKlassiek(u.hostname, res.socket);
      res.setEncoding('utf8');
      const ok = res.statusCode >= 200 && res.statusCode < 300;
      let rest = '', alles = '';
      res.on('data', (stuk) => {
        if (!ok) { alles += stuk; return; }
        rest += stuk;
        let i;
        while ((i = rest.indexOf('\n')) !== -1) {
          const regel = rest.slice(0, i).replace(/\r$/, '');
          rest = rest.slice(i + 1);
          try { opRegel(regel); } catch (e) { req.destroy(e); return; }
        }
      });
      res.on('end', () => {
        if (ok && rest) { try { opRegel(rest); } catch (e) { return reject(e); } }
        resolve({ status: res.statusCode, tekst: ok ? '' : alles });
      });
      res.on('error', reject);
      /* De verbinding viel weg voor het einde: dat is geen kort antwoord maar
         een afgebroken antwoord. */
      res.on('aborted', () => reject(Object.assign(new Error('HTTP: stroom afgebroken'), { code: 'ECONNRESET' })));
      res.on('close', () => { if (!res.complete) reject(Object.assign(new Error('HTTP: stroom afgebroken'), { code: 'ECONNRESET' })); });
    });
    req.on('error', reject);
    req.setTimeout(opties.timeout || 60000,
      () => req.destroy(Object.assign(new Error('HTTP: geen gegevens meer binnen de tijd'), { code: 'ETIMEDOUT' })));
    req.end(data);
  });
}

module.exports = { stroom };

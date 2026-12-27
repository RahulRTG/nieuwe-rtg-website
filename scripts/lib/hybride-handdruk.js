/* KAN DEZE POORT EEN HYBRIDE SLEUTELUITWISSELING?

   Eén handdruk die uitsluitend hybride groepen aanbiedt, met TLS 1.3. Komt hij
   rond, dan kan de overkant het. Achteraf de groep van een gewone verbinding
   lezen is geen vervanging: Node 22 kan die groep niet noemen, en wie het wel kan
   maar niet kiest, ziet er dan hetzelfde uit als wie het niet kan.

   Drie uitkomsten, want "nee" en "niet gemeten" zijn twee verschillende dingen:
     kan: true    de handdruk kwam rond
     kan: false   de poort stond open, maar deze handdruk werd geweigerd of brak af
     kan: null    niet gemeten: deze Node kan het zelf niet, er kwam geen
                  verbinding, of wie er antwoordde is niet wie hij hoort te zijn

   De suites zijn die van een gewone client. Boden wij alleen onze eigen twee aan,
   dan zakte een rand die bij AES-128 blijft op zijn suite, en dat is een andere
   vraag. De controle op het certificaat blijft aan. */
'use strict';
const tls = require('node:tls');
const beleid = require('../../server/lib/tls-beleid');

function meetHybride({ host, port, servername, ca, timeoutMs }) {
  if (!beleid.kanHybride())
    return Promise.resolve({ kan: null, reden: beleid.runtime() + ' kent zelf geen hybride groep' });
  const groepen = beleid.clientGroepen('eis');
  return new Promise(klaar => {
    let open = false;
    const s = tls.connect({ ...beleid.extern({}), minVersion: 'TLSv1.3', ecdhCurve: groepen,
      host, port, servername, rejectUnauthorized: true, ...(ca ? { ca } : null) }, () => {
      const { protocol, groep } = beleid.uitkomst(s);
      klaar({ kan: true, aangeboden: groepen.split(':'), protocol, groep, suite: s.getCipher().name,
        adres: s.remoteAddress, gemetenMet: beleid.runtime() });
      s.destroy();
    });
    s.once('connect', () => { open = true; });
    s.setTimeout(timeoutMs || 8000, () => s.destroy(new Error('geen antwoord binnen de tijd')));
    s.on('error', e => {
      const tekst = String(e.message || e.code || e);
      if (!open || s.authorizationError) return klaar({ kan: null, fout: e, reden: tekst });
      klaar({ kan: false, reden: beleid.weigertHybride(e)
        ? 'een handdruk met alleen hybride groepen wordt geweigerd'
        : 'een handdruk met alleen hybride groepen kwam niet rond (' + tekst + ')' });
    });
  });
}

/* Het oordeel, voor wie erop mag zakken (de vrijgaveproef en de randcontrole).
   Twee vragen, want een "ja" op de eerste is nog geen beschermde bezoeker: kan de
   overkant het, en geeft zij het ook aan een gewone client die beide aanbiedt?
   Een vlakke groepslijst kan het wel en kiest het niet. `gewoon` is wat zo'n
   client kreeg (uitkomst() uit tls-beleid.js). */
async function keurHybride(doel, gewoon) {
  const zak = (tekst, code) => { throw Object.assign(new Error(tekst), { code }); };
  const { kan, reden, fout, ...gemeten } = await meetHybride(doel);
  if (fout) throw fout;
  if (kan === null) zak('De hybride sleuteluitwisseling is hier niet te meten: ' + reden +
    '. Meet met een Node op OpenSSL 3.5 of nieuwer.', 'RTG_TLS_KWANTUM_ONMEETBAAR');
  if (!kan) zak(doel.servername + ' kan geen hybride sleuteluitwisseling: ' + reden + '.', 'RTG_TLS_KWANTUM');
  if (gewoon && gewoon.hybride === false) zak(doel.servername + ' kan een hybride sleuteluitwisseling, maar koos voor een gewone client ' +
    (gewoon.groep || 'een klassieke groep') + '.', 'RTG_TLS_KWANTUM');
  return gemeten;
}

module.exports = { meetHybride, keurHybride };

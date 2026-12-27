'use strict';
/* De Zaakdoos stap voor stap, tegen een cloud die onderweg verandert.

   Een doos doet na zijn ping nog zeven soorten verzoeken, en elk daarvan moet uit
   zichzelf weigeren terug te vallen. Daarom is de cloud hier hybride tot en met het
   antwoord op stap n, en daarna klassiek. Wat er dan nog binnenkomt, is teruggevallen.
   Draait in het kindproces van ./tls-kind.js. */
const https = require('node:https');
const { luister, sluit } = require('./handdruk');
const { maakDoos } = require('./tls-bellers');
const tijdzone = require('../../server/kern/tijdzone');

const wacht = ms => new Promise(r => setTimeout(r, ms));
const NET = { RTG_DOOS_NETWERK: '1', RTG_DOOS_MELD_MS: '1000' };
const RES = { status() {}, setHeader() {}, write() {}, end() {} };
// na de kloon is de doos bij, en vraagt de volgende tik er niet nog een
const naKloon = async d => { await d.haalKloon(); await d.tik(); };

/* Per beweging: wat de doos doet, en wat hij de cloud dan achter elkaar vraagt. */
const KETENS = {
  kloon: { doe: d => d.tik(), paden: ['/api/sat/ping', '/api/doos/kloon'] },
  hulp: { env: NET, opdracht: 'hulp', doe: naKloon, paden: ['/api/doos/kloon', '/api/sat/ping', '/api/doos/meting', '/api/doos/rapport'] },
  update: { env: NET, opdracht: 'update', doe: naKloon,
    paden: ['/api/doos/kloon', '/api/sat/ping', '/api/doos/meting', '/api/doos/update', '/api/doos/update/status'] },
  nacht: { env: { ...NET, RTG_DOOS_MELD_MS: '1e15' }, uur: 4, doe: naKloon, paden: ['/api/doos/kloon', '/api/sat/ping', '/api/doos/rapport'] },
  naspelen: { doe: async d => { d.schrijfJournaal('/api/supplier/bon', { a: 1 }, {}); await d.speelNa(); }, paden: ['/api/supplier/login', '/api/supplier/bon'] },
  doorgeefluik: { doe: d => d.proxy({ method: 'GET', headers: {}, originalUrl: '/api/iets' }, RES), paden: ['/api/iets'] },
  buur: { doe: d => d.buurDoorgeven({ doos: 'buur' }), paden: ['/api/doos/meting'] }
};

async function loop(cert, keten, klassiekVanaf) {
  const hybride = { ...cert, minVersion: 'TLSv1.3', ecdhCurve: 'X25519MLKEM768' };
  const klassiek = { ...cert, minVersion: 'TLSv1.3', ecdhCurve: 'X25519:prime256v1' };
  const gezien = []; let geweigerd = 0;
  const cloud = https.createServer(klassiekVanaf === 0 ? klassiek : hybride, (q, a) => {
    q.resume();
    if (gezien.push(q.url) === klassiekVanaf) cloud.setSecureContext(klassiek);
    a.setHeader('connection', 'close');          // elke stap een eigen handdruk
    a.end(JSON.stringify({ ok: true, token: 't', data: {}, opdracht: q.url === '/api/doos/meting' ? keten.opdracht : undefined }));
  });
  cloud.on('tlsClientError', () => { geweigerd++; });
  const poort = await luister(cloud);
  tijdzone.huis = () => ({ datum: '2026-10-19', uur: keten.uur || 12 });
  const doos = maakDoos({ RTG_DOOS_NETWERK: '', RTG_DOOS_MELD_MS: '', ...keten.env, RTG_DOOS_CLOUD: 'https://doos.bel.example:' + poort });
  const tot = Date.now() + 8000, volledig = klassiekVanaf === undefined;
  await keten.doe(doos);
  while (Date.now() < tot && !(volledig ? gezien.length >= keten.paden.length : geweigerd)) await wacht(10);
  await wacht(60);                               // en komt er daarna nog iets?
  const uit = { gezien, geweigerd, status: doos.status() };
  await sluit(cloud);
  return uit;
}

async function alleKetens(cert) {
  const uit = {};
  for (const [naam, keten] of Object.entries(KETENS)) {
    uit[naam] = { heel: await loop(cert, keten), terug: [] };
    for (let i = 0; i < keten.paden.length; i++) uit[naam].terug.push(await loop(cert, keten, i));
  }
  return uit;
}

module.exports = { KETENS, alleKetens };

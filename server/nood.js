/* ================= RTG NOODSERVER =================
   Draait volledig los van de hoofdservers (trio.js) en is bedoeld voor een
   ANDERE machine bij een ANDERE hoster, zodat er altijd een tweede adres is
   waar alle apps en pagina's het doen, ook als de hoofdservers of hun
   datacenter uitvallen.

   Wat hij doet:
   - Serveert de complete public/-map (website, leden-app, partner-apps,
     PDA, backoffice) als statische pagina's.
   - Stuurt alle /api/-verkeer door naar de hoofdingang (RTG_HOOFD_URL).
   - Zijn de hoofdservers onbereikbaar, dan blijven de pagina's gewoon
     laden en antwoordt de API met een nette 503; de apps vallen dan
     zelf terug op hun demoweergave.

   Starten:  RTG_HOOFD_URL=https://rahultravelgroup.example node server/nood.js
   Poort:    RTG_NOOD_POORT (standaard 3100)

   DE LIJN NAAR DE HOOFDINGANG draagt de sessies van iedereen die hier zit. Beide
   kanten zijn van RTG, dus: TLS 1.3 met een hybride sleuteluitwisseling, of geen
   verbinding (lib/tls-beleid.js, intern). Staat er voor de hoofdingang iets dat
   dat nog niet kan, dan is RTG_TLS_INTERN_VOORKEUR=<host> de uitgesproken
   uitzondering. Kijk dat na voordat het nodig is: /nood/health zegt wat er is
   afgesproken, of waarom er niets is afgesproken.

   DEZE POORT ZELF spreekt gewoon http. Zet er TLS voor (proxy of tunnel); dat
   stuk van de lijn valt dus buiten dit beleid. */

const express = require('./web');
const http = require('http');
const https = require('https');
const path = require('path');
const beleid = require('./lib/tls-beleid');
const { isLoopback } = require('./lib/luisteradres');
const { adresSoort } = require('./config/adressoort');

const POORT = Number(process.env.RTG_NOOD_POORT || 3100);
const HOOFD = (process.env.RTG_HOOFD_URL || 'http://localhost:3000').replace(/\/$/, '');
const hoofdUrl = new URL(HOOFD);
const agent = hoofdUrl.protocol === 'https:' ? https : http;

/* Deze server draait los en komt dus niet langs de startkeuring van de app. Wat
   hij niet mag, zegt hij daarom zelf, en dan start hij niet. */
if (agent === http && !isLoopback(hoofdUrl.hostname) &&
    (process.env.NODE_ENV === 'production' || adresSoort(hoofdUrl.hostname) === 'openbaar'))
  throw new Error('RTG_HOOFD_URL=' + HOOFD + ' is onversleuteld; naar een andere machine gaat het API-verkeer alleen over https.');
const NAAR_HOOFD = { hostname: hoofdUrl.hostname, port: hoofdUrl.port || (agent === https ? 443 : 80),
  ...(agent === https ? beleid.intern(hoofdUrl.hostname) : {}) };

/* Een weigering op het beleid lijkt van buiten op een storing. Dan zoekt iemand
   op de dag dat het telt op de verkeerde plek; daarom zijn eigen regel. */
let geweigerdGemeld = false;
function waaromNiet(e) {
  if (!beleid.weigertHybride(e)) return 'niet bereikbaar (' + ((e && (e.code || e.message)) || 'onbekend') + ')';
  const reden = hoofdUrl.host + ' spreekt geen TLS 1.3 met een hybride groep (zie RTG_TLS_INTERN_VOORKEUR)';
  if (!geweigerdGemeld) { geweigerdGemeld = true; console.error('[nood] GEEN DOORGIFTE: ' + reden); }
  return reden;
}

const app = express();
app.disable('x-powered-by');

// dezelfde basisveiligheid als de hoofdserver
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// is de hoofdingang er, en wat is er op die lijn afgesproken?
function peilHoofd(klaar) {
  const probe = agent.request({ ...NAAR_HOOFD, path: '/api/health', method: 'GET', timeout: 3000 }, up => {
    up.resume();
    klaar({ hoofd: up.statusCode === 200, lijn: beleid.meldKlassiek(hoofdUrl.hostname, up.socket) });
  });
  probe.on('timeout', () => probe.destroy(new Error('timeout')));
  probe.on('error', e => klaar({ hoofd: false, reden: waaromNiet(e) }));
  probe.end();
}

// eigen status, los van de hoofdservers
app.get('/nood/health', (req, res) =>
  peilHoofd(stand => res.json({ ok: true, nood: true, poort: POORT, hoofdUrl: HOOFD, ...stand })));

/* API-doorgifte naar de hoofdingang. Streaming in beide richtingen, zodat
   ook SSE (realtime meldingen) en CSV-downloads gewoon werken. */
app.use('/api', (req, res) => {
  const doorgifte = agent.request({
    ...NAAR_HOOFD,
    path: '/api' + req.url,
    method: req.method,
    headers: { ...req.headers, host: hoofdUrl.host },
    timeout: 15000
  }, antwoord => {
    res.writeHead(antwoord.statusCode, antwoord.headers);
    antwoord.pipe(res);
  });
  const nietBereikbaar = e => {
    waaromNiet(e);
    if (res.headersSent) return res.end();
    res.status(503).json({
      error: 'De hoofdservers zijn op dit moment niet bereikbaar. U zit op de noodserver: de apps en pagina’s blijven werken, en zodra de hoofdservers terug zijn doet ook inloggen en boeken het hier direct weer.',
      nood: true
    });
  };
  doorgifte.on('timeout', () => doorgifte.destroy(new Error('timeout')));
  doorgifte.on('error', nietBereikbaar);
  req.pipe(doorgifte);
});

// alle apps en pagina's, identiek aan de hoofdserver
app.use(express.static(path.join(__dirname, '..', 'public')));

app.listen(POORT, () => {
  console.log('[nood] RTG-noodserver luistert op poort ' + POORT + ' · hoofdingang: ' + HOOFD);
  console.log('[nood] bedoeld voor een andere machine/hoster dan de hoofdservers');
  peilHoofd(s => { if (!s.hoofd) console.warn('[nood] de hoofdingang antwoordt nu niet: ' + (s.reden || 'geen 200 op /api/health')); });
});

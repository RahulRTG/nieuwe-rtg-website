/* web: mini web-framework op node:http, i.p.v. express (zie docs/de-lijn.md).
   Opgesplitst in routing/bestanden/verrijk/body; deze index houdt de publieke
   vorm identiek: web() -> app, web.Router(), web.json/raw/static. */
'use strict';
const http = require('http');
const { maakRouter, padNaar } = require('./routing');
const { verrijk } = require('./verrijk');
const { json, raw } = require('./body');
const { statisch } = require('./bestanden');
const rtgjson = require('../lib/rtgjson');
const { metBeurt } = require('../lib/beurt');

function maakApp() {
  const router = maakRouter();
  const instellingen = {};

  const app = function (req, res) { app.handle(req, res); };
  // de router-methoden doorspiegelen op de app
  app.use = (...a) => { router.use(...a); return app; };
  for (const m of ['post', 'put', 'delete', 'patch', 'all', 'head', 'options']) {
    app[m] = (...a) => { router[m](...a); return app; };
  }
  // app.get is in express ook een instellingen-getter (1 string-argument)
  app.get = function (pat, ...fns) {
    if (typeof pat === 'string' && fns.length === 0) return instellingen[pat];
    router.get(pat, ...fns); return app;
  };
  app.set = (k, v) => { instellingen[k] = v; return app; };
  app.enable = (k) => { instellingen[k] = true; return app; };
  app.disable = (k) => { instellingen[k] = false; return app; };
  app.enabled = (k) => !!instellingen[k];
  app.disabled = (k) => !instellingen[k];

  /* Express-compatibele introspectie: sommige code (kern/stuur.js) leest de
     geregistreerde routes uit app._router.stack -> laag.route.{path,methods}.
     We bieden diezelfde vorm als een afgeleide weergave van de eigen stack. */
  app._router = {
    get stack() {
      return router._stack.map(l => {
        if (l.mount) return { handle: l.fn, route: undefined, name: 'router' };
        const methods = l.method ? { [l.method.toLowerCase()]: true } : { _all: true };
        return { handle: l.fn, route: { path: l.pad, methods, stack: [{ method: l.method, handle: l.fn }] } };
      });
    }
  };

  /* De HELE routekaart, ook door gemounte routers heen: [{ pad, methode }].
     app._router.stack hierboven is met opzet de express-vorm van alleen de
     bovenste laag; dit is het volledige beeld, en het is wat een toets nodig
     heeft die wil weten of een pad echt bestaat. */
  app._routes = () => router._routes('');

  app.handle = function (req, res) {
    verrijk(req, res, instellingen);
    router._handle(req, res, (err) => {
      if (err) {
        if (res.headersSent) return res.destroy();
        res.statusCode = (err && err.status) || 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(rtgjson.stringify({ error: 'Interne fout.' }));
      }
      if (res.headersSent) return;
      res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('Not Found');
    });
  };

  app.listen = function (...args) {
    // Standaard op node:http (kern, veilig). Opt-in motoren:
    //   RTG_TLS=1         -> native TLS-terminatie in de app (lib/tls): HTTP/2
    //                        over TLS + HTTP/1.1-terugval, harde ciphers, auto
    //                        self-signed voor local, ACME voor echte certificaten.
    //   RTG_EIGEN_HTTP2=1 -> onze HTTP/2-listener (node:http2, multiplexing+HPACK)
    //   RTG_EIGEN_HTTP=1  -> onze eigen HTTP/1.1-motor op rauwe sockets
    // Elke motor krijgt de app via de beurt (lib/beurt.js): hooguit een start
    // per lusronde. De app zelf en wat listen teruggeeft blijven gelijk.
    const ingang = metBeurt(app);
    let server;
    if (process.env.RTG_TLS === '1') server = require('../lib/tls').maakServer(ingang);
    else if (process.env.RTG_EIGEN_HTTP2 === '1') server = require('../lib/http2').maakServer(ingang);
    else if (process.env.RTG_EIGEN_HTTP === '1') server = require('../lib/http1').maakServer(ingang);
    else server = http.createServer(ingang);
    return server.listen(...args);
  };
  return app;
}

/* ---------- publieke API (zelfde vorm als express) ---------- */
function web() { return maakApp(); }
web.Router = maakRouter;
web.json = json;
web.raw = raw;
web.static = statisch;
web.urlencoded = () => (req, res, next) => next(); // niet gebruikt; veilige no-op voor drop-in
module.exports = web;

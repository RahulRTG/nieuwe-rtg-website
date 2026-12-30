/* web, deel "routing": pad-parsing en de router. Compileert :params en RegExp-
   paden, matcht routes en gemounte sub-routers, en voert de middleware-keten uit
   met next(err)-foutafhandeling. Zuiver op strings/arrays; geen http/fs nodig. */
'use strict';
const { volg } = require('../lib/verzoekwerk');

function padNaar(url) { const i = url.indexOf('?'); return i === -1 ? url : url.slice(0, i); }

// String-pad -> { str } (snelle gelijkheid) of { rx, keys } (met :params).
function compilePad(pat) {
  if (pat instanceof RegExp) return { rx: pat, keys: [] };
  if (!/:/.test(pat)) return { str: pat };            // geen params: directe vergelijking (snel)
  const keys = [];
  const bron = pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z0-9_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; });
  return { rx: new RegExp('^' + bron + '\\/?$'), keys };
}
function padMatch(laag, pn) {
  if (laag.str != null) return (pn === laag.str || pn === laag.str + '/') ? {} : null;
  const m = laag.rx.exec(pn);
  if (!m) return null;
  const params = {};
  for (let i = 0; i < laag.keys.length; i++) { try { params[laag.keys[i]] = decodeURIComponent(m[i + 1]); } catch (e) { params[laag.keys[i]] = m[i + 1]; } }
  return params;
}
// Prefix-mount ('/api/foundation'): matcht op grens, geeft de rest-url terug om te strippen.
function mountMatch(prefix, pn) {
  if (prefix === '/' || prefix === '' || prefix == null) return { rest: pn, len: 0 };
  if (pn === prefix || pn.startsWith(prefix + '/')) return { rest: pn.slice(prefix.length) || '/', len: prefix.length };
  return null;
}

// Sync en async middleware volgen dezelfde foutketen.
function voer(fn, args, volgende) {
  try {
    const uit = fn(...args);
    if (uit && typeof uit.then === 'function') { uit.catch(volgende); volg(args[args.length - 3], uit); }
    return uit;
  } catch (e) { return volgende(e); }
}

/* ---------- meekijken welke routes er matchen ----------
   Eén optionele haak, gezet door wie dat wil weten (server/routelog.js voor de
   dekkingsmeting). Bewust hier en niet als middleware op 'finish': een route is
   aangeraakt zodra hij matcht, ook als het antwoord daarna nooit aankomt.
   Zonder haak kost dit niets, en deze module weet niet wie er meekijkt. */
let patroonHaak = null;
function opPatroon(fn) { patroonHaak = typeof fn === 'function' ? fn : null; }

/* De dispatch-index staat in ./routeindex.js -- waarom hij er is, en de drie
   dingen die er mis mee kunnen gaan, staan in de kop van dat bestand. */
const { maakDispatchIndex } = require('./routeindex');
const { leesLagen } = require('./routekaart');
/* Welke ronde van dit verzoek loopt er. Alleen de tweede kans na een opslagbotsing
   (../db/herkans.js) begint er een nieuwe; een next() uit een verlaten ronde doet niets meer. */
const RONDE = Symbol.for('rtg.ronde');

/* ---------- een router (ook de app is er een) ---------- */
function maakRouter() {
  const lagen = [];
  const ix = maakDispatchIndex(lagen);
  const indexWeg = ix.weg, kandidaten = ix.kandidaten, eersteNa = ix.eersteNa;

  function voegToe(method, pat, fns) {
    const c = compilePad(pat);
    for (const fn of fns) {
      if (typeof fn !== 'function') continue;
      lagen.push({ method, pad: pat, str: c.str, rx: c.rx, keys: c.keys || [], fn, fout: fn.length === 4, mount: false });
    }
    indexWeg();
  }

  // `vanaf`: de laag waarachter het verzoek verdergaat (alleen bij een tweede ronde).
  function handle(req, res, klaar, vanaf) {
    const startUrl = req.url, ronde = req[RONDE];
    const buitenParams = req.params || {};
    /* De kandidatenlijst hoort bij ÉÉN url. kandUrl bewaart bij welke; zodra
       req.url verandert (voordeur.js, werving.js) wordt de lijst opnieuw
       gemaakt en teruggezet op de eerstvolgende laag ná de huidige. */
    let kand = null, kandUrl = null, pn = '', k = 0, vorige = vanaf === undefined ? -1 : vanaf;
    /* HET OVERSLAAN IS EEN LUS, HET AANROEPEN BLIJFT RECURSIE.

       Elke laag die niet past werd overgeslagen met `return next(err)` -- een
       nieuwe stapelframe per laag. Met een paar duizend geregistreerde routes
       (2535 vandaag) viel het proces daardoor om op een verzoek dat nergens op
       matcht: RangeError: Maximum call stack size exceeded, uncaughtException,
       server weg. Een POST naar een niet-bestaand pad was genoeg, zonder inlog.

       Het overslaan gaat nu met `continue` in deze lus, dus zonder stapel. Een
       laag die WEL past wordt onveranderd aangeroepen met `next` als vervolg:
       roept die synchroon next() aan, dan loopt dat precies zoals eerst (de
       rest van de keten draait binnen die aanroep). Zo blijft het gedrag van
       elke middleware gelijk en groeit de stapel alleen nog met het aantal
       lagen dat echt matcht -- een handvol, geen paar duizend. */
    function next(err) {
      if (req[RONDE] !== ronde) return undefined;
      for (;;) {
      if (kandUrl !== req.url) {
        kandUrl = req.url;
        pn = padNaar(kandUrl);
        kand = kandidaten(req.method, pn);
        k = eersteNa(kand, vorige);
      }
      if (k >= kand.length) { req.url = startUrl; return klaar(err); }
      const laag = lagen[vorige = kand[k++]];
      // fout-middleware draait alleen bij een fout; gewone middleware alleen zonder.
      if (err && !laag.fout) continue;
      if (!err && laag.fout) continue;
      const methodeOk = !laag.method || laag.method === req.method ||
        (laag.method === 'GET' && req.method === 'HEAD');
      if (laag.method && !methodeOk) continue;

      if (laag.mount) {
        const mm = mountMatch(laag.prefix, pn);
        if (!mm) continue;
        req.params = { ...buitenParams };
        const oudUrl = req.url;
        req.url = mm.len ? req.url.slice(mm.len) || '/' : req.url;
        /* Het voorvoegsel voorkomt dat gelijknamige routes uit gemounte routers
           in routekaart en meting op één hoop belanden. */
        const oudVoor = req.routeVoorvoegsel || '';
        if (mm.len) req.routeVoorvoegsel = oudVoor + laag.prefix;
        const hier = vorige, terug = () => { req.url = oudUrl; req.params = buitenParams; req.routeVoorvoegsel = oudVoor; };
        const verder = (e) => { if (req[RONDE] === ronde) { terug(); next(e); } };
        // Deze laag mag alles erachter nog een keer laten lopen: zie ../db/herkans.js.
        if (laag.fn.terugpunt) verder.opnieuw = () => { terug(); handle(req, res, klaar, hier); };
        return voer(laag.fn, laag.fout ? [err, req, res, verder] : [req, res, verder], verder);
      }

      const params = padMatch(laag, pn);
      if (params === null) continue;
      req.params = { ...buitenParams, ...params };
      /* Het PATROON onthouden, niet het pad. De meting (server/meting.js) telt
         hierop: op het patroon zijn het een paar duizend waarden, op het pad is
         het er een per gebruiker-id -- en dan legt de monitoring zichzelf om.
         Alleen bij een echte route (laag.method gezet), niet bij middleware,
         want die matcht op alles en zou het patroon overschrijven. */
      if (laag.method && typeof laag.pad === 'string') {
        req.routePatroon = ((req.routeVoorvoegsel || '') + laag.pad).replace(/\/+$/, '') || '/';
        /* Wie wil weten WELKE routes er geraakt zijn, hoort dat hier: op het
           moment dat de route matcht. Niet bij 'finish' van het antwoord --
           dat is een ander moment, en het kan er nooit komen (een afgebroken
           verbinding, een proces dat gestopt wordt). De route is dan wel
           degelijk aangeraakt. De haak is optioneel; zonder haak kost dit
           een null-check. */
        if (patroonHaak) { try { patroonHaak(req.method, req.routePatroon); } catch (e) { /* nooit het verzoek raken */ } }
      }
      return voer(laag.fn, laag.fout ? [err, req, res, next] : [req, res, next], next);
      }
    }
    next();
  }

  // de router is zelf een middleware (voor mounten in een andere router)
  const router = function (req, res, next) { handle(req, res, next || (() => {})); };
  router._stack = lagen;
  router._handle = handle;
  router._routes = function (voorvoegsel) { return leesLagen(lagen, voorvoegsel || ''); };

  // Een array van paden wordt een laag per pad.
  router.use = function (arg0, ...rest) {
    const pn = typeof arg0 === 'string' ? [arg0]
      : Array.isArray(arg0) && arg0.length && arg0.every(x => typeof x === 'string') ? arg0 : null;
    for (const prefix of pn || ['/']) {
      for (const fn of (pn ? rest : [arg0, ...rest])) {
        if (typeof fn === 'function') lagen.push({ method: null, mount: true, prefix, fn, fout: fn.length === 4 });
      }
    }
    indexWeg();
    return router;
  };
  for (const m of ['get', 'post', 'put', 'delete', 'patch', 'all', 'head', 'options']) {
    router[m] = function (pat, ...fns) { voegToe(m === 'all' ? null : m.toUpperCase(), pat, fns); return router; };
  }
  return router;
}


module.exports = { maakRouter, padNaar, leesLagen, opPatroon };

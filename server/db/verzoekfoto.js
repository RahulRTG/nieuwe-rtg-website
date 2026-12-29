/* HOE EEN VERZOEK ERBIJ STOND, vlak voor de eerste laag die er iets mee doet.

   Voor de tweede kans (./herkans.js): het verzoek loopt dan nog een keer, en moet dat doen
   alsof het net binnenkwam. Wat een route onderweg op `req` en `res` zette (de sessie, een
   statuscode, een kop, een luisteraar) gaat eraf, en wat er al stond komt terug.

   Van Node blijven we af: zijn eigen velden, en alles wat met een liggend streepje begint.
   Alleen `_body` telt mee; dat zegt of ons eigen ontleden al is gebeurd. */
'use strict';

const http = require('node:http');
const { AsyncLocalStorage } = require('node:async_hooks');
const effectmeter = require('../effectmeter');
const { rijVan } = require('../lib/antwoord-einde');

const kaalReq = new http.IncomingMessage(null);
/* Wat Node er pas tijdens een echt verzoek bij zet, en wat de eigen HTTP-motor (../lib/http1.js) draagt. */
const VAN_NODE = new Set([...Object.keys(kaalReq), ...Object.keys(new http.ServerResponse(kaalReq)),
  'connection', 'headers', 'headersSent', 'complete', 'client', 'timeout', 'upgrade', 'strictContentLength',
  'maxRequestsOnConnectionReached', 'destroyed', 'finished', 'socket', 'req']);
const ONS = k => !VAN_NODE.has(k) && (k[0] !== '_' || k === '_body');
const LUISTER = ['finish', 'close'];

const velden = o => new Map(Object.keys(o).filter(ONS).map(k => [k, o[k]]));
function zetVelden(o, oud) {
  for (const k of Object.keys(o)) if (ONS(k) && !oud.has(k)) delete o[k];
  for (const [k, v] of oud) if (o[k] !== v) o[k] = v;
}

/* Een route mag aan `req.body` sleutelen; de volgende ronde krijgt weer wat de klant stuurde. */
function kopie(v) {
  if (Array.isArray(v)) return v.map(kopie);
  if (!v || typeof v !== 'object') return v;
  const vorm = Object.getPrototypeOf(v);
  if (vorm !== Object.prototype && vorm !== null) return v;   // een Buffer blijft wie hij is
  const uit = Object.create(vorm);
  for (const k of Object.keys(v)) Object.defineProperty(uit, k, { value: kopie(v[k]), writable: true, enumerable: true, configurable: true });
  return uit;
}

const koppenVan = res => new Map(typeof res.getHeaderNames === 'function' ? res.getHeaderNames().map(n => [n, res.getHeader(n)]) : []);
const luisteraars = o => new Map(typeof o.rawListeners === 'function' ? LUISTER.map(e => [e, o.rawListeners(e)]) : []);
const effect = t => t && { opslag: t.opslag, mail: t.mail, sms: t.sms, huisspoor: t.huisspoor, collecties: [...(t.collecties || [])] };

module.exports = function maakFoto(req, res) {
  const opReq = velden(req), opRes = velden(res), koppen = koppenVan(res), oor = luisteraars(res);
  const lijf = opReq.get('_body') ? kopie(req.body) : undefined;
  const { statusCode, statusMessage } = res;
  const rij = (rijVan(res) || []).slice();
  const h = req.handeling, gezien = h && h.observaties instanceof Map && [...h.observaties].map(([k, v]) => [k, { ...v }]);
  const gemeld = h && Array.isArray(h.gemeld) && h.gemeld.slice();
  const teller = effectmeter.huidig(), telde = effect(teller);

  /* De ronde die niet doorging eindigt voor wie op haar einde wacht zoals elke geweigerde ronde: met
     een 409. Een plek die zij bezet hield komt vrij, en een telling krijgt haar regel. */
  function rondAf() {
    res.statusCode = 409;
    const doe = fn => { try { fn.call(res); } catch (e) { console.error('[tweede kans] een naverwerker van de eerste ronde gaf een fout:', (e && e.message) || e); } };
    const nu = rijVan(res);
    if (nu) for (const taak of nu.filter(t => !rij.includes(t))) doe(taak);
    for (const [e, oude] of oor) for (const fn of res.rawListeners(e).filter(f => !oude.includes(f))) {
      res.removeListener(e, fn); doe(fn.listener || fn);
    }
  }

  function zetTerug() {
    const { _body, body } = req;
    zetVelden(req, opReq);
    if (lijf !== undefined) req.body = kopie(lijf);
    else if (_body) { req._body = _body; req.body = body; }   // pas in de route gelezen: de stroom is op
    zetVelden(res, opRes);
    res.statusCode = statusCode; res.statusMessage = statusMessage;
    for (const n of koppenVan(res).keys()) if (!koppen.has(n)) res.removeHeader(n);
    for (const [n, v] of koppen) if (res.getHeader(n) !== v) res.setHeader(n, v);
    const nu = rijVan(res);
    if (nu) nu.splice(0, nu.length, ...rij);
    if (gezien) { h.observaties.clear(); for (const [k, v] of gezien) h.observaties.set(k, { ...v }); }
    if (gemeld) h.gemeld.splice(0, h.gemeld.length, ...gemeld);
    if (telde) { Object.assign(teller, telde, { collecties: teller.collecties }); teller.collecties.clear(); for (const c of telde.collecties) teller.collecties.add(c); }
  }

  /* `als(fn)` draait fn in de contexten van dit moment (sessieframe, effectteller, vertrouwen). */
  return { rondAf, zetTerug, als: AsyncLocalStorage.snapshot() };
};

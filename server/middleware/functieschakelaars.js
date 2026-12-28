'use strict';
/* Handhaving en actieprojectie lezen dezelfde policy, bij ieder verzoek opnieuw.
   Alleen deze middleware telt verkeer en schrijft het HTTP-antwoord. */
const { natieNaarLand } = require('./functieschakelaars-tekst');
const { ZIN } = require('./schakelaar-antwoord');
const techniekIsolatie = require('./techniek-isolatiepoort');
const { naAntwoord } = require('../lib/antwoord-einde');
const { ERFNAMEN } = require('../kern/util');
/* Wie er struikelde, voor de storingswachter: de zaak, de werkruimte, het lid of de
   medewerker van het kantoor, en anders het adres. De gegevens van een zaak zijn van de
   zaak, dus tien medewerkers van een zaak zijn hier een bezoeker; bij een werkruimte net
   zo, en pas als haar deur dit account als lid heeft herkend. */
const werkruimteVan = req => { const c = req.werkosContext; return c && c.lid && c.werkruimte && 'werkruimte ' + c.werkruimte.code; };
const bezoeker = req => (req.supplier && 'zaak ' + req.supplier.code) || werkruimteVan(req) || (req.session && req.session.key) || req.officeKey || req.ip;
/* Droeg het verzoek een naam die elk object al draagt? Dan vond een opzoeking iets waar
   geen rij is, en is de fout van dit ene verzoek. Dat is geen storing van de functie, en
   dus geen reden om hem voor de rest te sluiten. Hoofdletters en leestekens tellen niet:
   een route maakt een naam soms eerst schoon. Dit loopt alleen na een fout. */
const kaal = tekst => tekst.toLowerCase().replace(/[^a-z_]/g, ''), ERFNAAM = new Set(ERFNAMEN.map(kaal));
function erfnaam(req) {
  let pad = req.url || '';
  try { pad = decodeURIComponent(pad); } catch (e) { /* geen geldige codering: dan zoals het er staat */ }
  const rest = [req.body, req.query, pad.split(/[/?&=]/)];
  for (let n = 0; rest.length && n < 200000; n++) {   // twee grenzen, want een route mag req.body vervangen
    const v = rest.pop();
    if (typeof v === 'string') { if (v.length <= 200 && ERFNAAM.has(kaal(v))) return true; }
    else if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) for (const k of Object.keys(v)) { if (rest.length > 200000) break; rest.push(k, v[k]); }
  }
  return false;
}
function schakelaars(ctx) {
  const beoordeel = require('./functiebeleid')(ctx);
  return (req, res, next) => {
    if (!req.path.startsWith('/api/')) return next();
    if (req.path === '/api/health' || req.path === '/api/ready') return next();
    if (techniekIsolatie.behandel(req, res, next, ctx)) return;
    if (ctx.wachter) naAntwoord(res, () => { try {
      if (res.statusCode < 500 || !erfnaam(req)) ctx.wachter.meet(req.path, res.statusCode, bezoeker(req));
    } catch (e) {} });
    req.routeBeleid = pad => beoordeel(Object.assign(Object.create(req), { path: pad, method: 'POST' }));
    const dicht = beoordeel(req);
    if (dicht) return res.status(dicht.status).json(dicht.antwoord);
    next();
  };
}
module.exports = { schakelaars, natieNaarLand, ZIN };

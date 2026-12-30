/* DE REGELS VAN EEN ANNULERING in de reisketen: wat mag, en wat verandert er dan aan de
   reis. Hier beweegt geen geld; dat doet ./reisbureau-ketenteruggave.js.

   DE LEVERANCIER BESLIST OVER ZIJN EIGEN BEDRAG. Zolang hij de lagere vergoeding niet
   aanvaardt, blijft de verkoper hem het hele bedrag schuldig. De reiziger wacht daar
   niet op.

   NIET VOOR GELEVERDE ONDERDELEN. Daardoor is over een geannuleerd onderdeel nog nooit
   commissie ingehouden (./commercie/reisverkopen.js). */
'use strict';
const { fout, vervangen, geldigeOfferte, lidbeeld } = require('./reisbureau-ketencontract');
const { verschuldigd } = require('./reisbureau-ketenscenario');
const { maakSleutel } = require('../db/economische-identiteit');

const GELDIG_DAGEN = 7;
const levering = (a, id) => (a.keten.leveringen || []).find(p => p.id === id);

/* De stand van de reis volgt uit de onderdelen die nog doorgaan. */
function reisstatus(leveringen) {
  const staten = leveringen.map(p => p.status).filter(s => s !== 'geannuleerd');
  if (!staten.length) return 'geannuleerd';
  if (staten.includes('geweigerd')) return 'herstel-vereist';
  if (staten.every(s => s === 'geleverd')) return 'geleverd';
  if (staten.every(s => ['bevestigd', 'geleverd'].includes(s))) return 'bevestigd';
  return staten.every(s => s === 'aangevraagd') ? 'geaccepteerd' : 'gedeeltelijk-bevestigd';
}

const betaald = a => !!a.keten.betaling && a.keten.betaling.status === 'betaald';

/* Mag dit voorstel uitgevoerd worden zodra de reiziger ja zegt? */
function toetsVoorstel(a, v, berekening, nu) {
  const delen = v.onderdelen.map(id => levering(a, id));
  if (delen.some(p => !p || p.status === 'geannuleerd')) return fout(409, 'Een van deze onderdelen is al geannuleerd.');
  if (delen.some(p => p.status === 'geleverd')) return fout(409, 'Een van deze onderdelen is al geleverd en kan niet meer worden geannuleerd.');
  if (!betaald(a)) {
    if (berekening.terugAanReizigerCenten) return fout(400, 'Deze reis is nog niet betaald, dus er valt niets terug te betalen. Vul nul in.');
    if (a.keten.leveringen.some(p => p.status !== 'geannuleerd' && !v.onderdelen.includes(p.id)))
      return fout(409, 'Voor betaling kan alleen de hele reis worden geannuleerd. De reiziger kan daarna een nieuwe reis aanvragen.');
  }
  return { ok: true, uitvoerbaar: { geldigTot: new Date(Date.parse(nu) + GELDIG_DAGEN * 86400000).toISOString(), betaald: betaald(a) } };
}

/* De leverancier aanvaardt de lagere vergoeding of houdt vast aan zijn bedrag. */
function leverancierBesluit(p, besluit) {
  if (!p.annulering || p.annulering.stand !== 'voorgesteld') return fout(409, 'Hierover valt niets meer te besluiten.');
  p.annulering.stand = besluit === 'aanvaard-vermindering' ? 'aanvaard' : 'gehouden';
}

/* De reiziger aanvaardt het voorstel: het onderdeel vervalt en de terugbetaling staat klaar. */
const aanvaard = ({ O, nu }) => (actor, b) => {
  return O.mutatie(actor, b, 'annulering-akkoord', (a, wie) => a.customerKey === wie.actorRef, a => {
    const k = a.keten, v = (k.nazorg || []).find(x => x.id === b.nazorgId), u = v && v.antwoord && v.antwoord.uitvoerbaar;
    if (!v) return fout(404, 'Deze nazorgvraag hoort niet bij deze reis.');
    if (!u) return fout(409, 'Uw reisadviseur heeft hier geen voorstel gedaan dat kan worden uitgevoerd.');
    if (v.akkoord) return fout(409, 'U bent al akkoord gegaan met deze annulering.');
    if (vervangen(k.nazorg, v)) return fout(409, 'Over dit onderdeel staat een nieuwere vraag. Dit voorstel geldt niet meer.');
    if (Date.parse(u.geldigTot) <= Date.parse(nu())) return fout(409, 'Dit voorstel is verlopen. Vraag uw reisadviseur om een nieuw voorstel.');
    const som = v.antwoord.berekening;
    if (b.terugCenten !== som.terugAanReizigerCenten) return fout(409, 'Het bedrag wijkt af van het voorstel. Lees uw reis opnieuw.');
    if (!geldigeOfferte(k.offerte) || v.offerteHash !== k.offerte.hash || u.betaald !== betaald(a))
      return fout(409, 'Uw reis is veranderd sinds dit voorstel. Vraag uw reisadviseur om een nieuw voorstel.');
    const mag = toetsVoorstel(a, v, som, nu());
    if (mag.error) return mag;
    const op = nu();
    for (const r of som.regels) {
      const p = levering(a, r.id);
      p.annulering = { nazorgId: v.id, at: op, verminderingCenten: r.verminderingLeverancierCenten,
        stand: p.status !== 'bevestigd' ? 'vervallen' : r.verminderingLeverancierCenten ? 'voorgesteld' : 'gehouden' };
      p.status = 'geannuleerd';
    }
    a.status = reisstatus(k.leveringen);
    v.akkoord = { at: op, actorRef: actor.actorRef };
    v.uitvoering = 'uitgevoerd';
    if (som.terugAanReizigerCenten) {
      v.teruggave = { status: k.verkoper.supplierCode ? 'open' : 'kantoor', centen: som.terugAanReizigerCenten,
        van: k.betaling.naar, naar: k.betaling.van, sleutel: maakSleutel('pay-handeling', ['reisketen-teruggave', a.ref, v.id]) };
      v.financieleUitvoering = 'open';
    } else v.financieleUitvoering = 'niet-nodig';
  }, lidbeeld);
};

module.exports = { aanvaard, reisstatus, verschuldigd, toetsVoorstel, leverancierBesluit, GELDIG_DAGEN };

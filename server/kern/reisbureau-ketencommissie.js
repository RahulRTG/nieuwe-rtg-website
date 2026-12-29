/* WAT DE COMMISSIE VAN RTG BETEKENT VOOR EEN REIS IN DE KETEN (PRIJZEN.md par. 9.3.6).

   De reisketen rekent zelf geen commissie uit; dat doet ./commercie/commissierekening.js.
   Dit deel vertaalt de uitkomst voor het reisbureau: vooraf welk percentage geldt, bij
   het aanbieden of er iets ontbreekt, en daarna wat er over zijn eigen deel gerekend is.
   Het lid ziet hier niets van. */
'use strict';
const matrix = require('./commercie/commissiematrix');
const { fout } = require('./reisbureau-ketencontract');

module.exports = zaakAbonnementVan => {
  /* De commissielaag ontstaat later in de opstart; hij wordt bij het lezen gevraagd. */
  const laag = () => { const z = typeof zaakAbonnementVan === 'function' ? zaakAbonnementVan() : null;
    return z && z.verkoopafspraak ? z : null; };
  const afspraak = code => { const z = code && laag(); return z ? z.verkoopafspraak.afspraakVan(code) : null; };

  /* Met een afspraak moet per onderdeel vaststaan of het binnen de EU is: daar hangt de
     btw over het eigen deel van af, en dus het bedrag waarover RTG rekent. */
  const controle = offerte => afspraak(offerte.verkoper.supplierCode) && offerte.onderdelen.some(p => !p.btwGebied)
    ? fout(400, 'Geef per onderdeel aan of het binnen of buiten de EU plaatsvindt. RTG heeft dat nodig om de commissie over uw eigen deel te berekenen.') : null;

  /* Laat een goede offerte door en houdt een onvolledige tegen. */
  const toets = r => (r.error ? r : controle(r.offerte) || r);

  /* Voor het offerteformulier: de percentages die nu gelden. */
  function regel(code) {
    const a = afspraak(code), verkoper = a && laag().verkoopafspraak.verkoperVan(code);
    return a ? { verkoper: verkoper || null, tarieven: verkoper ? matrix.MATRIX[verkoper] : null } : null;
  }

  function beeld(a) {
    const code = a.keten.verkoper.supplierCode;
    if (!code) return { status: 'eigen-reis', uitleg: 'RTG verkoopt deze reis zelf en rekent zichzelf geen commissie.' };
    if (a.status === 'geannuleerd') return { status: 'geannuleerd', uitleg: 'Deze reis is helemaal geannuleerd. RTG rekent geen commissie.' };
    if (!afspraak(code)) return { status: 'geen-afspraak', uitleg: 'Uw zaak heeft de verkoopafspraak niet aanvaard. RTG rekent geen commissie over deze reis.' };
    if (!a.keten.akkoord) return { status: 'wacht-op-akkoord', uitleg: 'De commissie wordt bepaald zodra de reiziger akkoord gaat.' };
    const c = laag().verkoopcommissie.reisCommissie(code, a.ref);
    if (!c) return { status: 'geen-afspraak', uitleg: 'De reiziger ging akkoord voordat uw zaak de verkoopafspraak aanvaardde. RTG rekent geen commissie over deze reis.' };
    const uitleg = c.status === 'uit-te-zoeken' ? c.reden + ' Een medewerker van RTG beslist; tot dan wordt er niets ingehouden.'
      : c.status === 'verrekend' ? 'Deze commissie is ingehouden op uw tegoed bij RTG.'
        : c.status === 'geen' ? 'Over deze reis houdt RTG niets in.'
          : 'RTG houdt dit pas in na betaling en volledige levering van de reis.';
    return { status: c.status, vastgesteld: c.vastgesteld, koper: c.koper || null, pct: c.pct ?? null, eigenDeelCenten: c.eigenDeelCenten ?? null,
      grondslagCenten: c.grondslagCenten ?? null, commissieCenten: c.commissieCenten ?? null,
      btwCenten: c.btwCenten ?? null, inhoudingCenten: c.inhoudingCenten ?? null, uitleg };
  }
  return { controle, toets, regel, beeld };
};

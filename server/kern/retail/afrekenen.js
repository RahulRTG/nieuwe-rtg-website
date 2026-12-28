/* DE WINKELVLOER REKENT AF MET EEN BETAALCODE: EERST DE BON, DAN HET GELD.

   Het bedrag staat pas vast als de verkoop geschreven is (serverprijzen), en een betaalcode wordt geind met een
   eigen vastlegging, halverwege het verzoek. Op PostgreSQL kan het verzoek zelf daarna nog botsen, bijvoorbeeld met
   een collega die hetzelfde artikel verkoopt. Wat bij het geld hoort, moet er dus eerder staan dan het geld.

   Bon, voorraad en klantdossier liggen daarom vast VOOR er geld beweegt (nuVast, ../../db/blijvend.js). Botst dat,
   dan is er niets afgeschreven. Tot het geld binnen is draagt de bon `betaling`. Daarna is er een van drie:
   - betaald: de bon weet door wie. Meer verandert er dan niet, want alles wat daarna nog kan botsen, botst na het geld;
   - geweigerd: een tegenboeking (./annulering.js). Die blijft staan, ook al is het antwoord een weigering;
   - geen uitsluitsel: de bon blijft open. Terugdraaien kan een betaling zonder bon achterlaten.

   EEN CODE HOORT BIJ EEN BON. Zij is eenmalig, dus komt zij terug terwijl haar bon nog openstaat, dan gaat DIE bon
   verder, met zijn eigen sleutel. Dat is geen tweede verkoop en geen tweede betaling. Op de bon staat alleen een
   afdruk van de code, en ook die verdwijnt zodra er een uitkomst is. */
'use strict';
const { blijvend, nuVast } = require('../../db/blijvend');
const { ondertekend } = require('../pay/kasinnen');

const OPEN = 'De betaling is nog niet bevestigd en de bon staat open. Reken zo opnieuw af met dezelfde code; vraag de klant niet om een nieuwe.';
const ONBEKEND = 'Deze code is gebruikt of verlopen, en de bon staat nog open. Kijk bij RTG Pay of het bedrag binnen is voor u opnieuw afrekent.';

module.exports = ({ crypto, save, findSupplier, bewerkCollectie, bonnen, verkoopTerug }) => {
  const afdruk = code => crypto.createHash('sha256').update('winkelvloer|' + String(code || '').trim().toUpperCase()).digest('hex');
  const openBon = (s, code) => bonnen(s.code).find(b => b.betaling && b.betaling.code === afdruk(code));

  /* Zegt dit antwoord zeker dat er niets is geboekt? Dat is een 4xx, of een poort die dicht is. Bij een hervatte bon
     zegt "nog bezig" dat niet. "Niet geldig" wel: was de vorige poging gelukt, dan kwam haar uitkomst terug
     (../pay/kas-claim.js). Alleen een ondertekende code geeft die uitkomst niet nog eens. */
  const nietsGeboekt = (p, code, hervat) => !!p.capability || !p.status ||
    (p.status < 500 && !(hervat && (p.status === 409 || (p.status === 404 && ondertekend(code)))));

  /* `int(bon)` haalt het geld op (../pay/kasinnen.js). `hervat`: deze bon lag al vast. */
  async function innen(s, bonId, { int, code, klantKey, hervat }) {
    // na elke vastlegging opnieuw opzoeken: wat je van ervoor vasthoudt, hoort bij de stand van toen
    const bonNu = () => bonnen(s.code).find(b => b.id === bonId);
    if (!hervat) await nuVast(bewerkCollectie, { suppliers: 'lijst', posSales: 'kaart', ...(klantKey ? { retailApart: 'lijst' } : {}) });
    let p;
    try { p = await int(bonNu()); }
    catch (e) {
      console.error('[winkelvloer] het innen gaf geen antwoord, bon ' + bonId + ' blijft open:', (e && e.message) || e);
      p = { status: 503, error: OPEN };
    }
    if (p.error) {
      if (!nietsGeboekt(p, code, hervat)) return { status: p.status, error: p.status === 404 ? ONBEKEND : OPEN };
      blijvend(() => verkoopTerug(findSupplier(s.code), { id: bonId }));
      return { status: p.status || 400, error: p.error };
    }
    const bon = bonNu();
    bon.betaler = p.van; delete bon.betaling;
    save();
    return { ok: true, sale: bon };
  }

  return { openBon, wacht: code => ({ code: afdruk(code) }), innen };
};

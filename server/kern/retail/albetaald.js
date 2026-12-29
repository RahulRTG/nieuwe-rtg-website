/* IS PRECIES DIT MANDJE AL BETAALD? Dat vraagt de winkelvloer zich af voor er opnieuw geld beweegt (./afrekenen.js).

   Wie hetzelfde nog eens afrekent, heeft een tweede verkoop, of hoorde de eerste keer niets terug. De kassa ziet het
   verschil niet en een mens wel. Dus komt er een vraag terug, AL_BETAALD: hoe vaak, wanneer en hoeveel. De schermen
   vragen dan of er nog een keer betaald moet worden, en "ja" komt terug als `nogmaals`. We kijken een uur terug.

   MET EEN BETAALCODE is bekend wie er betaalt. Dan telt elke bon van deze klant, ook een die nog openstaat terwijl zijn
   geld al binnen is. Zo'n bon sluit vanzelf (./openbonnen.js), en een tweede verkoop lift er niet op mee.

   CONTANT is dat niet bekend. Dan telt alleen een bon die nog openstaat, want daar bleef een betaling hangen. Een gewone
   verkoop van een half uur geleden is geen reden voor een vraag: die was van iemand anders. */
'use strict';

const HERHAALD_MS = 5 * 60000, EERDER_MS = 3600000;
const inEuro = bedrag => '€ ' + Number(bedrag || 0).toFixed(2).replace('.', ',');
const mandje = (rijen, aantal) => JSON.stringify(rijen.map(r => [r.vsku, r[aantal]]).sort());
const zelfdeMandje = regels => { const wat = mandje(regels, 'aantal'); return b => mandje(b.items || [], 'qty') === wat; };

module.exports = ({ bonnen }) => {
  const op = b => (b.kwijting || b).at;
  const oud = b => Date.now() - Date.parse(op(b));
  const wanneer = b => (oud(b) < 90000 ? 'zojuist' : Math.round(oud(b) / 60000) + ' minuten geleden');
  const kassavraag = error => ({ status: 409, code: 'AL_BETAALD', error });

  /* `code` is de afdruk van de code die er nu ligt, `bon` de bon waarvoor zij volgens de betaling al gebruikt is, `van`
     wie ermee betaalt, en `binnen` zijn van hem de bonnen die betaald zijn en nog moeten sluiten. */
  function bijCode(s, zelfde, { code, bon, van, binnen }) {
    const dicht = bonnen(s.code).filter(b => b.kwijting && !b.geannuleerd && oud(b) < EERDER_MS && zelfde(b));
    const eigen = dicht.find(b => b.kwijting.codes.includes(code) || b.id === bon);
    if (eigen && oud(eigen) < HERHAALD_MS) return { ok: true, sale: eigen, herhaald: true };
    const wie = eigen ? eigen.betaler : van;
    const al = [...binnen.filter(b => oud(b) < EERDER_MS), ...dicht.filter(b => b.betaler === wie)].sort((a, b) => oud(a) - oud(b));
    if (!al.length) return null;
    return kassavraag('Deze klant betaalde precies dit mandje ' + (al.length === 1 ? wanneer(al[0]) + ' al: ' + inEuro(al[0].total)
      : 'al ' + al.length + ' keer: ' + al.map(b => wanneer(b) + ' (' + inEuro(b.total) + ')').join(', ')) + '.');
  }

  /* `reken` en `schrijf` zijn die van ./vloer.js; `kas.vanBon` zegt wat er van de betaling van een bon geworden is. */
  async function bijContant(s, { nogmaals }, kas, reken, schrijf) {
    const nu = nogmaals ? {} : reken(), zelfde = nu.regels && zelfdeMandje(nu.regels);
    for (const b of zelfde ? bonnen(s.code).filter(b => b.betaling && oud(b) < EERDER_MS && zelfde(b)) : []) {
      const u = await kas.vanBon(b.id);
      if (u.ok) return kassavraag('Precies dit mandje is ' + wanneer(b) + ' al betaald met RTG Pay: ' + inEuro(b.total) + '.');
      if (u.bezig) return kassavraag('Voor precies dit mandje begon ' + wanneer(b) + ' een betaling met RTG Pay van ' + inEuro(b.total) +
        ', en die is nog niet bevestigd.');
    }
    return schrijf();
  }

  return { bijCode, bijContant };
};
Object.assign(module.exports, { inEuro, zelfdeMandje });

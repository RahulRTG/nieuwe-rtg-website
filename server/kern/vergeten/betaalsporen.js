/* Vergeten, deelbestand "betaalsporen": DE TECHNIEK VAN HET BETALEN, gevraagd door ./eigen.js.

   Twee laden waar dit lid in staat zonder dat ze op zijn sleutel liggen. De boekhouding zelf
   (paySaldi, payBoekingen) hoort hier niet bij: dat is het grootboek van RTG Pay, met een
   eigen bewaarplicht. test/vergeten.test.js zegt waar die grens ligt.

   ZOEKEN GAAT OP DE HELE SLEUTEL EN DE HELE CODENAAM (../../lib/heelnaam.js). user-7 staat
   ook in user-70, en "Amberen Vos" in "Amberen Vos 1A2B". Zo'n ander verloor hier zijn regel,
   en juist die regel houdt een herhaalde betaling tegen. */
'use strict';
const doorgang = require('./doorgang');
const heelnaam = require('../../lib/heelnaam');

module.exports = ({ db }) => {
  const tak = doorgang(db);
  /* DE IDEMPOTENTIESLEUTELS VAN BETALEN. betaalIdem is geen tak op de sleutel van het lid maar
     een ring van antwoorden op een idem-sleutel, en in zo'n bewaard antwoord staat de codenaam.
     Het is techniek zonder andere grond dan "een herhaalde opdracht landt niet dubbel", dus hij
     gaat mee. */
  function wisRing(sleutel, naam) {
    const ring = tak('betaalIdem');
    if (!ring || typeof ring !== 'object') return;
    for (const k of Object.keys(ring)) {
      if (k === '_keys') continue;
      const regel = [k, ring[k]];
      if (sleutel.keerIn(regel) || naam.keerIn(regel)) delete ring[k];
    }
    if (Array.isArray(ring._keys)) ring._keys = ring._keys.filter((k) => Object.hasOwn(ring, k));
  }

  /* DE RING VAN RTG PAY, en alleen de eigen OPLADINGEN: daar staat de codenaam in de sleutel met
     de herhaalsleutel van het lid erachter, bij een kaartje uit een hele reis dus het id van die
     reis. De rest blijft. Een terugbetaling staat ook op zijn codenaam, maar die herhaalt de
     ZAAK, en zonder haar sleutel landt dat geld dubbel. */
  function wisOpladingen(codenaam) {
    if (!codenaam) return;
    const laad = 'oplaad:' + codenaam + ':';
    for (const ring of [tak('payIdem'), tak('payIdemAfdruk')]) {
      if (!ring || typeof ring !== 'object') continue;
      for (const k of Object.keys(ring)) if (k.startsWith(laad)) delete ring[k];
      if (Array.isArray(ring._keys)) ring._keys = ring._keys.filter((k) => Object.hasOwn(ring, k));
    }
  }

  /* EEN BETALING AAN EEN ZAAK houdt haar regel: dat is de ontvangst van geld dat al bewoog. In het
     plan erbij staat de SLEUTEL van het lid, en die is er alleen om een herhaling van hemzelf te
     herkennen (../lidacties/afrekenen.js). Die herhaling komt niet meer, dus de sleutel gaat eruit. */
  function wisPlannen(codenaam, sleutel) {
    if (!codenaam) return;
    const ring = tak('payIdem'), begin = 'zaakbetaling:' + codenaam + ':';
    for (const k of Object.keys(ring || {})) {
      const r = ring[k];
      if (k.startsWith(begin) && r && sleutel.noemt(r.afhandeling)) r.afhandeling = sleutel.zonder(r.afhandeling, 'vergeten');
    }
  }

  /* DE BETAALWAARHEID (MONEY-012) houdt, net als paySaldi en payBoekingen, zijn CODENAAM: het
     is het bewijs dat er geld binnenkwam, met dezelfde bewaarplicht. De SLEUTEL gaat eruit: uit
     de eigenaar, de context en de herhalingssleutel daarin. Een betaling die nog openstond
     wikkelt dan niet meer af en gaat naar een mens. Behalve een OPLADING: die hangt aan de codenaam
     en krijgt `lidWeg`, zodat het geld teruggaat naar de betaalmethode (../pay/oplaadwaarheid.js). */
  function wisWaarheid(key, sleutel, codenaam) {
    const bw = tak('betaalWaarheid');
    if (!bw || typeof bw !== 'object') return;
    for (const r of Object.values(bw)) {
      if (!r) continue;
      const [soort, ...rest] = String(r.actor || '').split(':');
      const eigen = rest.join(':') === key, c = r.context;
      if (eigen) r.actor = soort + ':vergeten';
      if (c && (eigen || c.key === key)) { delete c.key; delete c.userId; }
      if (c && sleutel.noemt(c.idem)) delete c.idem;
      if (codenaam && r.soort === 'pay-oplaad' && c && c.codenaam === codenaam) {
        delete c.userId;
        if (!r.afgehandeldAt) c.lidWeg = true;
      }
    }
  }

  return function wisBetaalsporen(key, codenaam) {
    const sleutel = heelnaam(key);
    wisRing(sleutel, heelnaam(codenaam));
    wisOpladingen(codenaam);
    wisPlannen(codenaam, sleutel);
    wisWaarheid(key, sleutel, codenaam);
  };
};

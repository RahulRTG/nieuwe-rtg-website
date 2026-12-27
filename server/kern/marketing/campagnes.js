/* DE CALL TRACKER: BOEKINGEN PER CAMPAGNE (MARKETING.md par. 6.6a).

   Besluit van de eigenaar: een campagnecode, alleen totalen. De manager maakt
   een campagnelink (de Mall of de Foodcourt, met een code erin) en zet die in
   een stuk. Komt een lid via die link binnen en boekt of reserveert het bij
   DEZE zaak, dan gaat de teller van die campagne een omhoog. Op de boeking of
   reservering zelf komt niets: er bestaat dus nergens een regel "dit lid kwam
   via die campagne". Een code van een andere zaak telt niet.

   DE TELLER ZELF MAG HET OOK NIET ZEGGEN. De zaak ziet elke nieuwe boeking met
   codenaam binnenkomen. Verspringt de teller op dat moment, dan is dat ene lid
   alsnog aan de campagne te koppelen. Twee regels dus, en allebei zijn nodig:
   - onder de vijf geen getal, ook geen nul, en altijd dezelfde woorden
     (../kleinaantal.js `nogGeen`);
   - de zaak ziet de stand van GISTERAVOND. Naast het echte getal bewaart een
     campagne de dag van de laatste telling en wat er aan het begin van die dag
     stond (`dag`, `voor`). De eerste telling van een dag legt dat vast; de lezing
     kiest alleen welke van de twee zij toont en schrijft niets.
   Een campagne van voor deze regel (22 december 2026) heeft geen dag. Of haar getal
   van gisteren is of van net weet niemand, dus staat er hooguit "5 of meer", tot
   de dag na haar eerstvolgende telling.

   Wat dit NIET meet, staat erbij: wie boekte, of hij de link echt zag of hem
   van een ander kreeg, en of een boeking zonder link door de campagne kwam. Wat
   dit NIET dekt: een dag met maar een boeking. Staat er de volgende ochtend 7 waar
   6 stond, dan was het die ene; en kwamen de boekingen van een dag allemaal of geen van
   alle via de link, dan zegt de stand het van hen allemaal (MARKETING.md par. 3.3).
   DE TELLER TELT AANVRAGEN. Bij een zaak met vooraf betalen telt ook een boeking die het
   lid nooit betaalde, en die ziet de zaak zelf niet. Pas bij de betaling tellen kan niet
   zonder de campagne bij die boeking te bewaren, en dat is juist wat hier niet mag. */
'use strict';
const klein = require('../kleinaantal');
const klok = require('../../lib/klok');
const tijdzone = require('../tijdzone');

const MAX_PER_ZAAK = 50;
const SOORTEN = ['boeking', 'reservering'];
const TEKENS = 'abcdefghjkmnpqrstuvwxyz23456789';
const UITLEG = 'Dit is de stand van gisteravond. Onder de 5 noemen wij geen aantal: dan zou te zien zijn om welke klant het gaat.';

module.exports = ({ db, save, crypto = require('crypto'), vandaag }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/campagnes',
    bezit: { marketingcampagnes: 'kaart', marketingcampagnecodes: 'kaart' } });
  const dag = vandaag || (() => tijdzone.datumIn(klok.datum()));
  const campagneCode = () => Array.from(crypto.randomBytes(8), (b) => TEKENS[b % TEKENS.length]).join('');

  /* De stand die de zaak mag zien. Is er vandaag nog niet geteld, dan is het echte
     getal ook dat van gisteravond. */
  const stand = (m) => (m.dag && m.dag < dag() ? m : m.voor || { boeking: m.boeking, reservering: m.reservering, zonderDag: true });
  const deel = (s, soort, meervoud) => {
    const n = klein.vanaf(s[soort]);
    return n !== null && s.zonderDag ? [null, klein.MIN + ' of meer ' + meervoud] : [n, klein.nogGeen(n, meervoud)];
  };
  /* Alles wat een zaak van een campagne te lezen krijgt; het echte getal blijft hier. */
  function publiek(z, code, m) {
    const s = stand(m);
    const [boeking, tekstB] = deel(s, 'boeking', 'boekingen');
    const [reservering, tekstR] = deel(s, 'reservering', 'reserveringen');
    return { code, naam: m.naam, waar: m.waar, op: m.op, boeking, reservering, tekst: tekstB + ', ' + tekstR, link: linkVoor(z, code, m.waar) };
  }

  function campagneMaak(zaak, naam, waar, door) {
    const z = String(zaak || ''), n = String(naam || '').trim().slice(0, 80);
    if (!z) return { error: 'Deze zaak is niet gevonden.', status: 404 };
    if (!n) return { error: 'Geef de campagne een naam, zodat u hem terugvindt.', status: 400 };
    if (!['mall', 'foodcourt'].includes(waar)) return { error: 'Voor deze zaak is er geen plek in de app waar een lid kan boeken.', status: 409 };
    const alles = eigen.bak('marketingcampagnes');
    const per = (alles[z] = alles[z] || {});
    if (Object.keys(per).length >= MAX_PER_ZAAK) return { error: 'Hooguit ' + MAX_PER_ZAAK + ' campagnes per zaak.', status: 409 };
    const codes = eigen.bak('marketingcampagnecodes');
    let code = campagneCode();
    while (codes[code]) code = campagneCode();
    codes[code] = z;
    per[code] = { naam: n, waar, op: new Date().toISOString(), door: String(door || '').slice(0, 80), boeking: 0, reservering: 0,
      dag: dag(), voor: { boeking: 0, reservering: 0 } };
    save();
    return { ok: true, campagne: publiek(z, code, per[code]) };
  }
  function linkVoor(zaak, code, waar) {
    return '/apps/' + waar + '.html?zaak=' + encodeURIComponent(zaak) + '&campagne=' + encodeURIComponent(code);
  }
  function campagneTel(zaak, code, soort) {
    const z = String(zaak || ''), c = String(code || '');
    if (!c || !SOORTEN.includes(soort) || eigen.kijk('marketingcampagnecodes')[c] !== z) return { ok: true, geteld: false };
    const m = (eigen.bak('marketingcampagnes')[z] || {})[c];
    if (!m) return { ok: true, geteld: false };
    const d = dag();
    if (!m.dag || m.dag < d) {
      m.voor = { boeking: m.boeking || 0, reservering: m.reservering || 0, ...(m.dag ? {} : { zonderDag: true }) };
      m.dag = d;
    }
    m[soort] = (m[soort] || 0) + 1;
    save();
    return { ok: true, geteld: true };
  }
  function campagneLijst(zaak) {
    const z = String(zaak || '');
    const per = eigen.kijk('marketingcampagnes')[z] || {};
    return { ok: true,
      campagnes: Object.entries(per).map(([code, m]) => publiek(z, code, m)).sort((a, b) => String(b.op).localeCompare(String(a.op))),
      uitleg: UITLEG,
      nietGemeten: 'Wie boekte, of iemand de link zelf zag, en of een boeking zonder link door de campagne kwam: dat meten we niet. ' +
        'Een aanvraag die daarna niet is betaald, telt ook mee.' };
  }
  return { campagneMaak, campagneTel, campagneLijst, SOORTEN };
};

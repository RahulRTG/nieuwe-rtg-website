/* DE CALL TRACKER: BOEKINGEN PER CAMPAGNE (MARKETING.md par. 6.6a).

   Besluit van de eigenaar: een campagnecode, alleen totalen. De manager maakt
   een campagnelink (de Mall of de Foodcourt, met een code erin) en zet die in
   een stuk. Komt een lid via die link binnen en boekt of reserveert het bij
   DEZE zaak, dan gaat de teller van die campagne een omhoog. Op de boeking of
   reservering zelf komt niets: er bestaat dus nergens een regel "dit lid kwam
   via die campagne". Een code van een andere zaak telt niet.

   Wat dit NIET meet, staat erbij: wie boekte, of hij de link echt zag of hem
   van een ander kreeg, en of een boeking zonder link door de campagne kwam. */
'use strict';

const MAX_PER_ZAAK = 50;
const SOORTEN = ['boeking', 'reservering'];
const TEKENS = 'abcdefghjkmnpqrstuvwxyz23456789';

module.exports = ({ db, save, crypto = require('crypto') }) => {
  const eigen = require('../eigencollectie')({ db, domein: 'kern/marketing/campagnes',
    bezit: { marketingcampagnes: 'kaart', marketingcampagnecodes: 'kaart' } });
  const campagneCode = () => Array.from(crypto.randomBytes(8), (b) => TEKENS[b % TEKENS.length]).join('');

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
    per[code] = { naam: n, waar, op: new Date().toISOString(), door: String(door || '').slice(0, 80), boeking: 0, reservering: 0 };
    save();
    return { ok: true, campagne: { code, ...per[code], link: linkVoor(z, code, waar) } };
  }
  function linkVoor(zaak, code, waar) {
    return '/apps/' + waar + '.html?zaak=' + encodeURIComponent(zaak) + '&campagne=' + encodeURIComponent(code);
  }
  function campagneTel(zaak, code, soort) {
    const z = String(zaak || ''), c = String(code || '');
    if (!c || !SOORTEN.includes(soort) || eigen.kijk('marketingcampagnecodes')[c] !== z) return { ok: true, geteld: false };
    const m = (eigen.bak('marketingcampagnes')[z] || {})[c];
    if (!m) return { ok: true, geteld: false };
    m[soort] = (m[soort] || 0) + 1;
    save();
    return { ok: true, geteld: true };
  }
  function campagneLijst(zaak) {
    const z = String(zaak || '');
    const per = eigen.kijk('marketingcampagnes')[z] || {};
    return { ok: true,
      campagnes: Object.entries(per).map(([code, m]) => ({ code, naam: m.naam, waar: m.waar, op: m.op, boeking: m.boeking, reservering: m.reservering, link: linkVoor(z, code, m.waar) }))
        .sort((a, b) => String(b.op).localeCompare(String(a.op))),
      nietGemeten: 'Wie boekte, of iemand de link zelf zag, en of een boeking zonder link door de campagne kwam: dat meten we niet.' };
  }
  return { campagneMaak, campagneTel, campagneLijst, SOORTEN };
};

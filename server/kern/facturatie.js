/* De centrale facturatielaag: bij ELKE transactie (verkoop van een product of
   dienst, of een verhuur) maakt EGn functie automatisch EGn factuur die BEIDE
   partijen in hun app zien: de verkoper/verhuurder EN de koper/huurder.

   Alle apps haken hierop in via boek(): de kassa, de retail-verkoop, de
   boerderij-verkoop via de Salon, de verhuur, enzovoort. De koper wordt aan een
   RTG-lid gekoppeld als er een codenaam bij de betaling zat; anders krijgt alleen
   de verkoper een bon.

   Er is ook een AI-factuurtool: die beantwoordt vragen over de facturen EN maakt
   in gewone taal een nieuwe factuur ("maak een factuur voor Gouden Vos, 3 uur
   consult a 80 euro"). Met Claude slim, anders via de ingebouwde parser.

   maakFacturatie(state) volgt het vaste kern-patroon. Bedragen zijn in euro's
   (inclusief btw); de btw wordt teruggerekend. */

const SOORTEN = ['verkoop', 'dienst', 'huur'];
/* Het btw-tarief stond hier als een lijstje genres met twee vaste percentages.
   Dat is weg: het percentage hoort bij het LAND van de zaak en staat samen met
   de categorie in kern/fiscaal/tarief.js, waar de maandboekhouding het ook
   vandaan haalt. Twee lijstjes die hetzelfde bedoelen lopen uiteen -- en dat
   deden ze ook. */

function maakFacturatie({ db, save, crypto, findSupplier, keyVanCodenaam, notify, notifySupplier, sseToCustomer, sseToSupplier, factuur, anthropic, schoon, automatisering, bijeen, inBundel }) {
  const nu = () => new Date().toISOString();
  const scho = schoon || ((v, n) => String(v == null ? '' : v).trim().slice(0, n || 200));
  const rond = n => Math.round((Number(n) || 0) * 100) / 100;

  /* De motor- en loketlaag draaien als submodules op een gedeelde context,
     een keer opgebouwd bij het opstarten; de motor gaat eerst de context
     in omdat het loket (o.a. de AI) boekMetCodenaam gebruikt. */
  /* De duurzame bundel voor de facturen die een MENS maakt of afboekt; zie
     boekVast() in ./facturatie/motor.js voor waarom alleen die ingangen. */
  const vastleggen = typeof bijeen === 'function'
    ? require('../lib/duurzaam')({ bijeen, save, inBundel, bron: 'facturatie' }) : null;
  const ctx = { db, save, crypto, findSupplier, keyVanCodenaam, notify, notifySupplier, sseToCustomer, sseToSupplier, factuur, anthropic, schoon, automatisering,
    SOORTEN, nu, scho, rond, vastleggen };
  const deelMotor = require('./facturatie/motor')(ctx);
  Object.assign(ctx, deelMotor);
  const deelLoket = require('./facturatie/loket')(ctx);
  Object.assign(ctx, deelLoket);
  const { store, nummer, standaardBtw, verwerkRegels, boek, boekMetCodenaam, boekVast, factuurBetaald, factuurBetaaldVast } = deelMotor;
  const { publiek, vind, voorSupplier, voorLid, classificeer, mag, pdf, bedragUit, aantalUit, codenaamUit, ai } = deelLoket;

  function boekInBundel(data) {
    // Deze ingang stelt meldingen uit; zonder duurzame buitenste bundel is
    // dat geen volledige boeking. Weiger vóór nummering of gegevens muteren.
    if (typeof inBundel !== 'function' || !inBundel({ duurzaam: true }))
      return { uit: { error: 'Deze boeking vereist een duurzame opslagbundel.', status: 503 } };
    return deelMotor.boekInBundel(data);
  }
  const afwikkeling = require('./facturatie/afwikkeling')({ vind, save, crypto, nu, inBundel });
  const creditnota = require('./facturatie/creditnota')({ ...ctx, inBundel });
  const koperopgave = require('./facturatie/koperopgave')(ctx);
  const regeling = require('./facturatie/betaalregeling')({ vind, save, crypto, nu, inBundel });
  const herinnering = require('./facturatie/herinnering')({ vind, save, inBundel, nu: () => require('../lib/klok').datum().toISOString() });
  return { SOORTEN, boek, boekInBundel, boekMetCodenaam, boekVast, factuurBetaald, factuurBetaaldVast, voorSupplier, voorLid, classificeer, vind, mag, pdf, publiek, standaardBtw, ai, ...afwikkeling, ...creditnota, ...koperopgave, ...regeling, ...herinnering };
}

module.exports = { maakFacturatie };

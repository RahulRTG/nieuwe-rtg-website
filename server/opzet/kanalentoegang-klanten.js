/* Deel van ./kanalentoegang.js: DE KLANTEN VAN EEN ZAAK, voor haar marketing.

   Het klantenboek (kern/klantenboek.js) op codenaam, met drie vragen die de telling bij
   een draaiboek nodig heeft (MARKETING.md par. 3.3, kern/marketing/draaiboeken.js):

   1. WIE IS EEN KLANT. Een spoedbon van het eigen team (routes/supplier/orders/
      keukenlijn.js) en een kaartje dat aan de deur zonder pas is verkocht
      (tickets-verkoop.js) zijn dat niet. Wie vooraf moest betalen en dat nooit deed ook
      niet: die bestelling of boeking heeft de zaak nooit gezien. Telden die mee, dan leek
      een groep klanten groter dan hij is, en noemde een draaiboek een aantal dat een mens
      aanwijst. OOIT betaald, en niet de stand van nu: annuleert iemand haar vandaag, dan
      wacht zij niet meer op betaling, en dan sprong het aantal van gisteren alsnog.
   2. WIE KAN ZICH AANMELDEN. Dat vraagt een pas (routes/member/zaakpost.js). Kocht iemand
      hier alleen met een gratis account, dan draagt zijn regel `gast`. Zegt een bon niet
      met welke pas er gekocht is, dan is dat ook zo.
   3. HOE STOND HET ERVOOR AAN HET EIND VAN `dag`. De zaak ziet elke bon met codenaam
      binnenkomen. Rekende de telling met de stand van nu, dan versprong zij op dat moment,
      en zei zij of die ene klant zich aanmeldde. Zonder `dag` is het de stand van nu. */
'use strict';
const db = require('../db');
const tijdzone = require('../kern/tijdzone');

/* Na terugbetalen staat `paid` bij een boeking weer uit; de betaaldatum en `refunded` blijven. */
const ooitBetaald = (b) => !!(b.paidAt || b.paid || b.refunded);
/* WANNEER DE ZAAK EEN BON KREEG, of `null` als dat nooit gebeurde. Wie achteraf betaalt, staat er meteen; wie vooraf of
   aan de deur betaalt, komt pas met zijn betaling binnen. De marketingochtend telt hiermee (./kanalentoegang.js). */
const kreegOp = (b) => (b.status === 'wacht-op-betaling' ? null : !['vooraf', 'deur'].includes(b.betaalMoment) ? b.at
  : ooitBetaald(b) ? b.paidAt || b.at : null);
const isKlant = (b) => !!b && !b.intern && b.customerCodename !== 'Deurverkoop' && kreegOp(b) !== null;
const metPas = (b) => !!b.customerTier && b.customerTier !== 'guest';

/* De bon zoals de zaak hem aan het eind van `dag` kende, of niets als hij er voor haar nog
   niet was. Wie vooraf betaalt, komt pas met zijn betaling binnen; wie achteraf betaalt,
   staat er al, en dan verandert zijn betaling van vandaag nog niets. */
function opDag(b, dag) {
  const later = (t) => !!t && tijdzone.datumIn(new Date(t)) > dag;
  if (later(b.at) || later(kreegOp(b))) return null;
  return { ...b, paidAt: later(b.paidAt) ? null : b.paidAt, finishedAt: later(b.finishedAt) ? null : b.finishedAt };
}

module.exports = (bronnen) => function klanten(code, dag) {
  const d = bronnen.db();
  if (!d) return null; // onbekend is niet leeg: het aantal bij een draaiboek blijft dan dicht
  const z = String(code || '');
  const rijen = (lijst) => (lijst || []).filter(isKlant).map((b) => (dag ? opDag(b, dag) : b)).filter(Boolean);
  const boekingen = rijen(db.boekingenVanZaak(z)), orders = rijen(db.ordersVanZaak(z));
  const leden = new Set([...boekingen, ...orders].filter(metPas).map((b) => b.customerCodename));
  const boek = require('../kern/klantenboek')({ db: d, save: () => {}, scho: (v) => v,
    boekingenVanZaak: () => boekingen, ordersVanZaak: () => orders });
  return boek.klantenboek(z).map((k) => ({ codenaam: k.codenaam, aantal: k.aantal, laatste: k.laatste,
    ...(leden.has(k.codenaam) ? {} : { gast: true }) }));
};
module.exports.kreegOp = kreegOp;

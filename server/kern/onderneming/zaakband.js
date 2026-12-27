/* DE BAND TUSSEN EEN ONDERNEMING EN HAAR ZAAK: staat hij NU?

   `onderneming.supplierCode` is een aantekening van toen: op de dag van het
   koppelen was de eigenaar beheerder van die zaak. Bevoegdheid is van nu,
   dezelfde regel als in server/bedrijf/zaakketen.js. Wie als beheerder is
   weggehaald, of wiens account dicht is, leest via zijn onderneming niets meer
   van die zaak en schrijft er niets in. Komt hij terug, dan staat alles er weer
   zonder dat iemand opnieuw koppelt, zolang geen ander haar intussen koppelde.

   EEN PLEK, ook voor een vestiging in RTG Concern (kern/concern/vestigingzaak.js).
   Tot 22 december 2026 las elke laag in deze map de koppeling zelf,
   en geen ervan vroeg naar nu. Wie de zaak nodig heeft, krijgt `zaakVan` van
   hier; wie `supplierCode` zelf leest, laat test/onderneming-zaakband.test.js
   zakken.

   De vraag aan het personeelsregister (`beheertZaak`) komt als functie binnen,
   zie opzet/ondernemingslaag.js. Ontbreekt zij, of zegt zij iets anders dan een
   echte ja, dan is het antwoord nee.

   Deze module bewaart niets en wijzigt niets. */
'use strict';
const { stilgezet } = require('../partnerstand');

module.exports = ({ findSupplier, beheertZaak }) => {

  /* Het antwoord geldt voor EEN aanroep. Een dagbeeld zou het register anders
     ruim twintig keer hetzelfde vragen; het langer onthouden zou een weggehaalde
     beheerder binnenlaten. */
  let gevraagd = null;
  const eenmaal = (doe) => (...args) => {
    if (gevraagd) return doe(...args);
    gevraagd = new Map();
    try { return doe(...args); } finally { gevraagd = null; }
  };

  const beheert = (code, key) => typeof beheertZaak === 'function' && beheertZaak(code, key) === true;
  const zoek = (code) => (code && typeof findSupplier === 'function' && findSupplier(code)) || null;

  /* De zaak waar de eigenaar NU beheerder van is, of null. */
  function zaakVan(o) {
    if (!o || !o.supplierCode || !o.eigenaar) return null;
    const vraag = o.supplierCode + ' ' + o.eigenaar;
    if (gevraagd && gevraagd.has(vraag)) return gevraagd.get(vraag);
    const zaak = beheert(o.supplierCode, o.eigenaar) ? zoek(o.supplierCode) : null;
    if (gevraagd) gevraagd.set(vraag, zaak);
    return zaak;
  }

  /* De onderneming die NU bij deze zaak hoort, of null. */
  const bijZaak = (lijst, code) => (lijst || []).find(o => o && o.supplierCode === code && zaakVan(o)) || null;

  /* De naam van de zaak is openbaar en blijft staan, ook als de band is verbroken.
     `zaakEerder` zet levensloop.js als een ander de plek overnam. */
  function zaakNaam(o) {
    const s = o ? zoek(o.supplierCode || o.zaakEerder) : null;
    return (s && s.name) || null;
  }

  /* De weg terug, voor wie weg is en voor wie er nog gewoon werkt: een rol is niet te
     wijzigen, en wie al in het team staat kan niet nog eens worden aangenomen. */
  const terug = (naam) => 'Werkt u er nog, vraag dan een beheerder van ' + naam + ' om u opnieuw als beheerder uit te nodigen. ' +
    'Staat u er nu als medewerker in het team, dan haalt die beheerder u daar eerst uit. Daarna staat hier alles weer.';

  /* Er was een zaak en nu niet meer: wat de eigenaar daarover leest. Null als de
     band staat of als er nooit een zaak was. De code van de zaak staat er met
     opzet niet in: die geeft hem hier geen toegang meer. */
  function verbroken(o) {
    if (!o || !(o.supplierCode || o.zaakEerder) || zaakVan(o)) return null;
    const naam = zaakNaam(o) || 'deze zaak';
    const blijft = ' Uw onderneming, uw plan, het bestuur en de rechtsvorm blijven van u.';
    const nieuw = ' Wilt u iets anders beginnen, dan doet u dat met een nieuwe onderneming.';
    if (!o.supplierCode) {
      const kort = 'Deze onderneming hoort niet meer bij ' + naam + '.';
      return { kort, uitleg: kort + ' Een beheerder van die zaak heeft haar aan een andere onderneming gekoppeld.' + blijft,
        hoe: 'Klopt dat niet, vraag het dan na bij de beheerders van ' + naam + '.' + nieuw };
    }
    const kort = 'U staat met dit account niet (meer) als beheerder bij ' + naam + '.';
    return { kort, uitleg: kort + ' De cijfers, klanten en mensen van die zaak ziet u hier daarom niet.' + blijft,
      hoe: terug(naam) + nieuw };
  }

  /* Het antwoord op een handeling die een zaak nodig heeft terwijl zij er niet is. */
  function zonderZaak(o) {
    const v = verbroken(o);
    return v ? { status: 403, error: v.kort + ' Daarom kan dit hier niet.', uitleg: v.hoe }
      : { status: 409, error: 'Er is nog geen zaak gekoppeld.' };
  }

  /* RTG kan een zaak stilzetten (../partnerstand.js). Haar eigen deur is dan dicht
     (opzet/leverancierpoort.js). Langs zijn onderneming leest de beheerder haar nog, maar
     namens haar iets vastleggen of versturen kan dan ook hier niet: tot 22 december 2026
     boekte een geschorste zaak zo gewoon facturen. Null zolang het mag. */
  const stil = (zaak) => (stilgezet(zaak) ? { status: 403, error: 'RTG heeft de werkplek van ' + (zaak.name || 'deze zaak') +
    ' gesloten. Namens die zaak kunt u daarom niets vastleggen of versturen; lezen kan hier nog wel.' } : null);

  /* Een handeling IN de zaak: `doe` krijgt de zaak, of komt niet aan de beurt. */
  const metZaak = (doe) => eenmaal((o, ...rest) => {
    const zaak = zaakVan(o);
    return zaak ? stil(zaak) || doe(zaak, ...rest) : zonderZaak(o);
  });
  /* Een handeling die ook zonder zaak al kon; alleen een verbroken band houdt haar tegen. */
  const tenzijVerbroken = (doe) => eenmaal((o, ...rest) => (verbroken(o) ? zonderZaak(o) : doe(o, ...rest)));

  return { eenmaal, beheert, zaakVan, bijZaak, zaakNaam, terug, verbroken, weigering: zonderZaak, stil, metZaak, tenzijVerbroken };
};

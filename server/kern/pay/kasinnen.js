/* EEN KASSACODE INNEN -- WELKE DRAGER DAN OOK.

   Dit bestand bestaat omdat er vier kassa-ingangen zijn en maar een manier hoort
   te zijn waarop een betaalcode binnenkomt. Sinds RTG Link draagt de QR van een
   lid een ondertekende verwijzing (kern/pay/kassacode.js) in plaats van de code
   zelf; de code van zes tekens blijft daarnaast bestaan, want een kassa zonder
   camera laat hem voorlezen. Twee dragers dus, en elke ingang moet ze allebei
   kennen.

   Het blok dat dat regelt stond eerst voluit in routes/supplier/kassa/verkoop.js.
   Toen de andere drie ingangen aan de beurt kwamen, zou het er drie keer bij
   worden overgeschreven -- en dan is de vraag niet OF ze uit elkaar gaan lopen
   maar wanneer (LAT.md regel 4). Nu staat het hier, en roepen alle vier het aan.

   WAT ER NIET VERANDERT: het innen zelf is en blijft `kasInt` in ./kassa.js.
   Ook langs de capabilityweg boekt dat bestand; wat de laag ertussen doet is de
   kaart tonen en een mens laten bevestigen. Er is EEN plek waar een kassacode
   wordt verzilverd, en die blijft het.

   DE IDEMPOTENTIESLEUTEL GAAT BIJ DE CAPABILITY NIET MEE. Die krijgt de laag van
   zichzelf, gebonden aan die ene verwijzing; een tweede sleutel van de kassa
   ernaast zou twee waarheden zijn over dezelfde vraag.

   `kern` komt hier als geheel binnen en niet als losse functies, met opzet: de
   linklaag wordt later gemonteerd dan RTG Pay, dus `kern.linkCapAanvaard` moet
   bij de AANROEP worden gelezen en niet bij het maken. Dat is dezelfde val die
   de gezinsdeur al een keer heeft laten struikelen (zie routes/link.js). */
'use strict';
const { kaal } = require('./kasbak');
const { STUK } = require('./kassacode');

const IS_TOKEN = (tekst) => String(tekst || '').slice(0, 5) === 'RTG1.';

/* EEN CODE BETAALT EEN VERKOOP. Komt dezelfde sleutel terug met een ander bedrag, dan geldt de uitkomst van toen
   (./kas-claim.js), en is wat er nu op de kassa ligt niet betaald. Bij allebei de dragers: een ondertekende code weigert
   een ANDERE kassa zelf al (./kassacode.js), maar haar eigen verzoek dat opnieuw begint krijgt de uitkomst van toen. */
const klopt = (p, centen) => p.error || p.centen === Math.round(Number(centen)) ? p : { status: 409, code: 'KASCODE_ANDERE_VERKOOP',
  error: 'Met deze code is al € ' + (p.centen / 100).toFixed(2).replace('.', ',') +
    ' betaald, voor een eerdere verkoop. Deze verkoop is niet betaald; vraag de klant om een nieuwe code.' };

module.exports = (kern) => {
  /* Geeft terug wat `kasInt` teruggeeft: { van, kosten, ... } of
     { status, error }. De aanroeper hoeft dus niet te weten welke drager het
     was -- en dat is precies de bedoeling. `bon` en `stuk` (./kas-bezit.js) mogen mee. */
  async function kasInnen({ supplierCode, supplierNaam, code, centen, oms, idem, bon, stuk }) {
    const tekst = String(code || '');
    if (IS_TOKEN(tekst) && typeof kern.linkCapAanvaard === 'function') {
      const r = await kern.linkCapAanvaard({ soort: 'supplier', code: supplierCode }, tekst, null,
        { centen, oms: oms || supplierNaam, bon, [STUK]: stuk });
      if (r.error) return r;
      /* GEEN STIL `|| {}`. Zonder uitkomst zou `betaler` leeg blijven en legde de
         kassa een bon aan die als betaald geldt zonder dat er iemand bij hoort --
         en dat valt pas op in de boekhouding. Een laag die ja zegt zonder
         uitkomst is stuk, en dat hoort te klinken (LAT.md regel 5). */
      return klopt(r.uitkomst || { status: 500, error: 'De betaling gaf geen uitkomst terug.' }, centen);
    }
    return klopt(await kern.pay.kasInt({ supplierCode, code: tekst, centen, oms: oms || supplierNaam, idem, bon, stuk }), centen);
  }
  /* Vooraf kijken, bij allebei de dragers: wie betaalt er (`van`), of waarom kan het niet. Er verandert niets. */
  async function kijk({ supplierCode, code, centen }) {
    if (!IS_TOKEN(code) || typeof kern.linkCapKijk !== 'function') return kern.pay.kasKijk({ supplierCode, code, centen });
    const r = await kern.linkCapKijk({ soort: 'supplier', code: supplierCode }, String(code));
    if (r.error) return r;
    return r.mag && r.kaart.handeling === 'geld.kassa' ? { ok: true, van: r.kaart.van } : { status: 403, error: 'Deze code is niet voor u bedoeld.' };
  }
  return Object.assign(kasInnen, { kijk });
};
// dezelfde code, hoe zij ook getypt is: een ondertekende code is letterlijk
module.exports.vorm = code => (IS_TOKEN(code) ? String(code) : kaal(code));

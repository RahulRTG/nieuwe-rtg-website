/* Beschikbare betaalrails en expliciete providerkeuze. Deze eigenaar houdt
   uitgeschakelde en ontbrekende rails dicht; transport, idempotentie en
   betaalbewijs blijven in ontvangst.js. */
'use strict';
module.exports = ({ stripe, mollie, adyen, standaard, uit, simulatie }) => {
  /* De simulatiebank (./synthetisch.js) is de vierde rail en gedraagt zich als
     de andere drie: hij is er of hij is er niet, en als hij er niet is zegt hij
     waarom. Zie de kop daar voor de drie grendels. */
  const simAan = !!(simulatie && simulatie.aan());
  const weigerUit = () => {
    if (uit) throw new Error('Betalen staat bewust uitgeschakeld. Er is niets afgeschreven.');
  };
  function mogelijkheden() {
    if (uit) return { standaard: 'uit', rails: [], uit: true,
      uitleg: 'Betalen staat bewust uitgeschakeld; er is geen betaalrail actief.' };
    const rails = [];
    if (stripe) rails.push({ id: 'stripe', label: 'Stripe · kaart, iDEAL of wallet', soort: 'doorsturen', echt: true });
    if (mollie) rails.push({ id: 'mollie', label: 'Mollie · iDEAL of bankbetaling', soort: 'doorsturen', echt: true });
    if (adyen) rails.push({ id: 'adyen', label: 'Adyen · kaart, iDEAL of wallet', soort: 'doorsturen', echt: true });
    /* De simulatiebank staat VOOR de demo in de lijst, en dat is met opzet: een
       testhal die stilzwijgend de altijd-slaagt-demo krijgt, bewijst niets. */
    if (!rails.length && simAan)
      rails.push({ id: 'simulatie', label: 'Simulatiebank · testhal, geen echt geld', soort: 'simulatie', echt: false });
    if (!rails.length && standaard === 'magnaat-test')
      rails.push({ id: 'magnaat-test', label: 'Magnaat Test-betaling', soort: 'test', echt: false });
    if (!rails.length) return { standaard: 'uit', rails: [], uit: true,
      uitleg: 'Geen echte betaalprovider actief; de betaalrail staat fail-closed.' };
    return { standaard, rails };
  }

  function kiesAanbieder(opdracht) {
    weigerUit();
    const gevraagd = String(opdracht && opdracht.aanbieder || '').toLowerCase();
    if (gevraagd) {
      if (gevraagd === 'stripe' && stripe) return 'stripe';
      if (gevraagd === 'mollie' && mollie) return 'mollie';
      if (gevraagd === 'adyen' && adyen) return 'adyen';
      if (gevraagd === 'magnaat-test' && standaard === 'magnaat-test' && !stripe && !mollie && !adyen)
        return 'magnaat-test';
      /* Wie de simulatiebank vraagt terwijl die dichtzit, hoort te horen WELKE
         grendel dichtzit -- niet "niet beschikbaar", want dan zoekt iemand een
         kwartier naar een sleutel die er niet toe doet. */
      if (gevraagd === 'simulatie') {
        if (simAan) return 'simulatie';
        throw new Error(simulatie ? simulatie.belet()
          : 'De simulatiebank is niet gekoppeld. Er is niets afgeschreven.');
      }
      throw new Error('Betaalprovider "' + gevraagd + '" is niet beschikbaar. Er is niets afgeschreven.');
    }
    if (String(opdracht && opdracht.methode || '').toLowerCase() === 'ideal' && mollie) return 'mollie';
    return standaard;
  }

  return { simAan, weigerUit, mogelijkheden, kiesAanbieder };
};

/* RTG Airport (deelmodule): WAT DE LUCHTHAVEN VAN EEN LID VERGEET (AVG art. 17).

   De vergeetroute (server/kern/vergeten.js) kende de luchthaven niet. Na
   "verwijder mijn gegevens" stonden sleutel en codenaam dus nog op elke
   vluchtorder, elke boeking en elk charter. De order hield ook de herhaalsleutel
   van de hele reis ('hr:<reis>:vlucht'), en daarmee was een rit die mobiliteit
   al had losgemaakt, alsnog aan het lid te knopen.

   DE PERSOON ERUIT, DE REST BLIJFT, net als bij een rit (../mobiliteit/vergeten).
   Vlucht, stoel, koffers, prijs en wat er wanneer wijzigde zijn de administratie
   van de vervoerder. Eruit gaan de sleutel, de codenaam en de herhaalsleutels,
   ook die in de historie. Vrije tekst van het lid staat hier niet, op de
   bestemming van een charter na, en die is het werk zelf.

   OOK EEN ORDER DIE NOG MOET VLIEGEN. Die blijft staan zonder reiziger, zoals een
   rit die nog loopt; annuleren vroeg het lid niet, en RTG doet het niet voor hem.
   De boeking houdt haar status en telt dus gewoon mee: bezet is het aantal levende
   boekingen (./order-regels), en zo raakt geen stoel dubbel verkocht.

   DE INSTAPKAART GAAT WEL WEG, met haar voorgangers. Er staat een afdruk van de
   ledensleutel in, en die sleutel is een volgnummer: dat rekent men zo terug. Er
   is ook geen lid meer dat hem kan tonen.

   Een transactie door de eigen schrijfweg (`metLuchthaven`), zodat een tweede
   server er niet tussen schrijft. Zij draait niet mee terug als de wissing botst, dus
   zij komt pas na het vastleggen (../vergeten/rest.js), en opnieuw als het niet lukte. */
'use strict';

const WEG = '(verwijderd)';

module.exports = ({ boardingPass }) => {
  function luchtVergeetLid(key) {
    if (!key) return { orders: 0, boekingen: 0, charters: 0 };
    return boardingPass.metLuchthaven(l => {
      const vanLid = rij => rij.filter(x => x && x.key === key);
      const orders = vanLid(l.orders), boekingen = vanLid(l.boekingen), charters = vanLid(l.charters);
      for (const x of [...orders, ...boekingen, ...charters]) { x.key = null; x.codenaam = WEG; delete x.idem; }
      for (const o of orders) for (const h of o.historie || []) delete h.idem;
      for (const b of boekingen) { b.toegang = null; b.pass_historie = []; }
      // koffers en loungebezoek dragen de codenaam nog een keer, op het boekingnummer
      const ids = new Set(boekingen.map(b => b.id));
      for (const x of [...l.koffers, ...l.lounge]) if (x && ids.has(x.boekingId)) x.codenaam = WEG;
      return { orders: orders.length, boekingen: boekingen.length, charters: charters.length };
    });
  }

  return { luchtVergeetLid };
};

/* De draad tussen een Mall-aanvraag en de offertestroom van vakwerk.

   Een aanvaarde aanvraag eindigde in een antwoord in tekst; het lid moest
   daarna in een ander scherm opnieuw beginnen om echt iets af te spreken. Voor
   een vakzaak ontstaat bij het aanvaarden nu een offerte. Andere zaken houden
   het gedocumenteerde antwoord: voor hen verandert er niets.

   BEIDE KANTEN OP. Geeft de zaak de aanvraag terug of trekt het lid hem in, dan
   gaat de offerte mee dicht. Valt de offerte of de afspraak weg, dan staat de
   aanvraag weer open met de overige reacties, zodat het lid direct een ander
   kan kiezen. Staat er een afspraak, dan kan de aanvraag niet onder die
   afspraak vandaan worden getrokken: eerst de afspraak annuleren. */
'use strict';
module.exports = ({ haalVakwerk, kijk, levensloop }) => {
  const vakwerk = () => (typeof haalVakwerk === 'function' ? haalVakwerk() : null);

  const bijOfferte = o => kijk().find(a => a.id === o.aanvraagId && a.offerteId === o.id);
  const actorVan = (a, door) => (door === 'lid' ? { key: a.key } : { code: door });
  function geboekt(o) {
    const a = bijOfferte(o); if (!a) return;
    a.boekingRef = o.boekingRef;
    levensloop.noteer(a, { key: a.key }, 'geboekt', 'Akkoord op de offerte; afspraak ' + o.boekingRef + '.');
  }
  function vrij(o, door) {
    const a = bijOfferte(o); if (!a) return;
    // al afgerond door de zaak: het antwoord blijft staan, de dode verwijzing niet
    if (a.status !== 'in_behandeling') { los(a); return; }
    const eigen = levensloop.eigenaar(a);
    if (eigen) { eigen.gekozen = false; eigen.ingetrokken = true; }
    a.status = 'open'; a.at = new Date().toISOString();
    los(a);
    levensloop.noteer(a, actorVan(a, door), 'vrijgekomen', 'De offerte of afspraak ging niet door. U kunt een andere reactie kiezen.');
  }
  function los(a) { delete a.offerteId; delete a.boekingRef; }

  /* Draait binnen de schrijfactie van de aanvraag. Geeft een terugdraaifunctie
     voor het geval de opslag weigert. */
  function volg(a, actie, s) {
    const v = vakwerk(); if (!v) return () => {};
    if (actie === 'aanvaard') {
      if (!v.isVak(s)) return () => {};
      const r = v.offerteUitAanvraag(s, a, (levensloop.eigenaar(a) || {}).prijs);
      if (r.error) throw new Error(r.error);
      a.offerteId = r.id;
      return r.terug;
    }
    const id = a.offerteId;
    if (id && ['teruggeven', 'sluit', 'heropen', 'wijzig'].includes(actie)) {
      los(a);
      return v.offerteSluit(id, actie === 'teruggeven' ? 'afgewezen' : 'ingetrokken');
    }
    return () => {};
  }
  return { volg, haken: { geboekt, vrij } };
};

/* Vakwerk, de lus om de offerte heen: waar hij vandaan komt en wat er gebeurt
   als het na het akkoord alsnog niet doorgaat.

   HEEN. Neemt een vakzaak een Mall-aanvraag in behandeling, dan ontstaat hier
   een offerte met dezelfde gegevens. Het lid typt niets opnieuw. De prijs uit
   de reactie reist mee als INDICATIE en niet als aanbod: pas het antwoord van
   de eigenaar is een prijs waar het lid akkoord op kan geven.

   TERUG. Een geannuleerde afspraak liet de offerte op "akkoord" staan. Dan ziet
   het lid een geboekte klus die er niet is, en telt de zaak een verkoop mee die
   niet doorging. Beide annuleerwegen (lid en zaak) komen daarom hier langs.

   De aanvraag zelf blijft van kern/mall/aanvragen.js. Die koppelt zich hier aan
   met koppelAanvraag(); zonder koppeling werkt de offerte gewoon op zichzelf.
   Hier wordt niet bewaard: de aanroeper bewaart, zodat offerte, boeking en
   aanvraag in dezelfde schrijfactie veranderen. */
'use strict';
module.exports = ({ lees, bewaarNieuw, haalWeg, nieuw }) => {
  let aanvraag = null;
  const koppelAanvraag = (haken) => { aanvraag = haken || null; };
  const metId = id => lees().find(o => o.id === id) || null;

  function offerteUitAanvraag(s, a, indicatie) {
    const o = nieuw(s, { key: a.key, codename: a.codename },
      { omschrijving: a.wat + (a.plek && a.plek.stad ? ' (' + a.plek.stad + ')' : ''), wens: a.wanneer });
    Object.assign(o, { aanvraagId: a.id, budget: a.budget || null, indicatie: indicatie || null });
    const r = bewaarNieuw(o);
    return r.error ? r : { ok: true, id: o.id, terug: () => haalWeg(o.id) };
  }

  /* De offerte volgt de aanvraag: teruggegeven of gesloten. Een offerte met
     akkoord gaat hier nooit dicht; daar hangt een afspraak aan. */
  function offerteSluit(id, status) {
    const o = metId(id);
    if (!o || !['aangevraagd', 'aangeboden'].includes(o.status)) return () => {};
    const voor = o.status;
    o.status = status;
    return () => { o.status = voor; };
  }

  // de aanvraag volgt de offerte
  const naGeboekt = o => { if (o.aanvraagId && aanvraag) aanvraag.geboekt(o); };
  const naVrij = (o, door) => { if (o.aanvraagId && aanvraag) aanvraag.vrij(o, door); };

  function boekingVervallen(b, door) {
    const o = b && lees().find(x => x.boekingRef === b.ref && x.status === 'akkoord');
    if (!o) return false;
    o.status = 'geannuleerd'; o.geannuleerdAt = new Date().toISOString();
    naVrij(o, door);
    return true;
  }

  return { api: { koppelAanvraag, offerteUitAanvraag, offerteSluit, boekingVervallen }, naGeboekt, naVrij };
};

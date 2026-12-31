/* Guest OS (deellaag van ./bezorgen.js): DEZELFDE KNOP NOG EENS, bij bezorgen en afhalen.

   Het scherm vraagt bij elke tik eerst de bestelling en dan pas de betaling. Wie na een stille bank of een
   herstart van de server opnieuw tikt, komt dus alleen langs deze weg terug bij de betaling die nog loopt.
   Daarom wordt een herhaling herkend VOOR alles wat een nieuwe bestelling keurt: een vol tijdslot, een zaak
   die intussen dicht is, een gerecht dat op is en die lopende betaling zelf houden haar niet tegen. Er komt
   geen lege rekening bij en een promotiecode telt niet nog eens mee.

   De opdracht staat op de rekening van toen (kern/horeca/gastherhaling.js) en wordt over de rekeningen van de
   zaak heen gezocht. Een bewaard antwoord gaat alleen naar het lid van wie die bestelling is, en op hetzelfde
   kanaal; hoort de sleutel ergens anders bij, dan gebeurt er niets.

   EEN DING KAN DEZELFDE KNOP WEL VERANDEREN: HOE DE GAST BETAALT. Werd zijn kaart geweigerd en kiest hij nu
   voor betalen bij de zaak, dan is er geen betaling meer om op te wachten en mag de keuken beginnen. Zonder
   dat las hij "Bevestigd" en hoorde de keuken nooit iets. */
'use strict';
const { eigenVeld } = require('../../kern/util');

module.exports = ({ kern, horeca, orderlaag, naad, betaalBuiten, save }) => {
  /* Bij betaling op locatie mag de keuken meteen aan de slag. Bij online betalen blijft de bon achter de harde
     grendel tot de provider definitief heeft bevestigd -- processing of authorized is nadrukkelijk niet genoeg. */
  function zetBetaalwijze(rek, wijze) {
    rek.betaalVoorkeur = wijze === 'online' ? 'online' : 'ontvangst';
    if (rek.betaalVoorkeur !== 'online') betaalBuiten.maakVrij(rek);
  }

  function herhaling(req, res, s, kanaal, handle) {
    const b = req.body || {}, online = b.betalingWijze === 'online';
    const opdracht = orderlaag.herhaling.vind(s.code, b.idem);
    if (!opdracht || opdracht.half) return false;
    const eerder = opdracht.uit, rek = eigenVeld(horeca.Hlees(s.code).rekeningen, opdracht.context.rekening);
    if (!rek || rek.kanaal !== kanaal || !naad.isVan(rek, handle)) {
      res.status(409).json({ error: 'Deze herhaalsleutel hoort bij een andere bestelling. Er is niets geplaatst.', code: 'sleutel-ander' });
      return true;
    }
    if (rek.stopt || rek.status === 'geannuleerd') {
      res.status(409).json({ error: 'Deze bestelling is geannuleerd. Begin een nieuwe bestelling; er is niets geplaatst.', code: 'geannuleerd' });
      return true;
    }
    if (!!b.zakelijk !== !!rek.zakelijk) {
      res.status(409).json({ error: 'Deze bestelling staat er al, maar op een andere rekening. Bekijk haar bij Lopend; er is niets nieuws geplaatst.', code: 'rekening-ander' });
      return true;
    }
    /* Online gaat het scherm hierna door naar de betaling, en die pakt de lopende op. Kiest de gast intussen voor
       betalen bij de zaak, dan hoort hij eerst dat er nog een betaling openstaat. */
    const loopt = online ? null : betaalBuiten.bewaakRekening(rek);
    if (loopt) { res.status(loopt.status).json(loopt); return true; }
    if (!online && rek.status === 'open' && rek.betaalVoorkeur === 'online') {
      zetBetaalwijze(rek, b.betalingWijze);
      kern.rtgEten.lus.nieuweBestelling(s.code, rek);
      orderlaag.audit(rek, { actor: handle, bron: 'gast', wat: 'betaalwijze', van: 'online', naar: rek.betaalVoorkeur });
      save();
    }
    res.json(Object.assign({}, eerder, { herhaald: true }));
    return true;
  }

  return { herhaling, zetBetaalwijze };
};

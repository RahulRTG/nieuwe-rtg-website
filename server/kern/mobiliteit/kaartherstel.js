/* Mobility OS (deelmodule): een kaartaankoop die misschien half is gelukt. Hoe
   heet zij, is zij betaald, en hoe gaat zij dicht (./kaartje, ./heelreis-stappen).

   MET EEN IDEM VOLGEN HET ID EN DE SLEUTEL UIT DE HERHAALSLEUTEL. De idem-poort
   is na een crash leeg; met een vers id weigerde de geldlaag de herhaling
   ("sleutel hoort bij een andere boeking"), en viel de crash tussen boeking en
   kaartje, dan was er betaald zonder kaartje (scripts/lib/voltooi/ov.js).

   HIER WORDT NIETS GEKOCHT. Wie na een uitval opruimt, mag daarvoor niet opnieuw
   betalen. `kaartStaak` doet daarom eerst de deur dicht: uit een gestaakte aankoop
   komt geen kaartje meer, ook niet uit een verzoek dat nog liep (./kaartkoop). Pas
   dan is "betaald" of "niet betaald" een antwoord waar geld op mag bewegen. */
'use strict';
const { maakSleutel } = require('../../db/economische-identiteit');
const { bevestigdeBoeking } = require('./betaalbewijs');

module.exports = ({ crypto, id, schoon, pay, opslag, bewerkCollectie }) => {
  function aankoopVan(codenaam, idem) {
    const naam = idem ? schoon(idem, 60) : null;
    const nr = naam ? 'kt' + crypto.createHash('sha256').update(codenaam + '\u0000' + naam).digest('hex').slice(0, 16) : id('kt');
    return { id: nr, sleutel: maakSleutel('pay-handeling', naam ? ['ovkaart', codenaam, naam] : ['ovkaart', nr]) };
  }
  const kaartBeweging = (codenaam, vervoerder, centen, koop) => ({ van: 'lid:' + codenaam, naar: 'partner:' + vervoerder, centen,
    soort: 'ovkaart', ref: koop.id, economischeSleutel: koop.sleutel });

  /* Is het kaartje er al, dan is dat het antwoord en blijft het zoals het is. */
  const staak = nr => bewerkCollectie({ mobKaartAankopen: 'kaart', mobKaartjes: 'lijst' }, data => {
    const k = data.mobKaartjes.find(x => x.id === nr);
    if (!k) data.mobKaartAankopen[nr] = { gestaakt: true };
    return k ? { id: k.id, prijs: k.prijs } : null;
  }, { duurzaam: true });
  const kaartGestaakt = nr => (opslag.lees('mobKaartAankopen')[nr] || {}).gestaakt === true;

  async function kaartStaak({ codenaam, vervoerder, centen, idem }) {
    const koop = aankoopVan(codenaam, idem), b = kaartBeweging(codenaam, vervoerder, centen, koop), er = await staak(koop.id);
    if (er) return { ok: true, id: er.id, prijs: er.prijs };
    const uit = await pay.boekBekend(b);
    if (bevestigdeBoeking(uit, b)) return { ok: true, id: koop.id, prijs: centen };
    return uit?.onbekend === true && uit.ok !== true ? { onbekend: true } : { status: 503, error: 'Of dit kaartje is betaald, is nu niet te zien.' };
  }
  /* Het geld is terug, dus het kaartje geldt niet meer. Dat ligt meteen vast: het
     antwoord op een boeking die niet doorging is een fout, en een gewone wijziging gaat
     op PostgreSQL met dat antwoord verloren. Dan had het lid zijn geld en zijn kaartje. */
  const kaartTerug = (nr, klopt, terug) => bewerkCollectie({ mobKaartjes: 'lijst' }, data => {
    const k = data.mobKaartjes.find(x => x.id === nr);
    if (!k || !klopt(k)) return false;
    if (!(k.terugbetaald && k.terugbetaald.volledig)) k.terugbetaald = terug;
    return true;
  }, { duurzaam: true });
  /* WAT ER NOG TERUG MOET, LIGT VAST VOOR ER GELD BEWEEGT. Kwam er tussen de boeking en
     het merk hierboven een storing, dan telde een herhaling een ander bedrag onder
     dezelfde sleutel: dan bleef de reis steken, of kreeg het lid meer dan de prijs. Een
     storing slaat dit kaartje vanaf hier over (./storing). */
  const kaartTerugClaim = (nr, klopt, prijs) => bewerkCollectie({ mobKaartjes: 'lijst' }, data => {
    const k = data.mobKaartjes.find(x => x.id === nr);
    if (!k || !klopt(k)) return null;
    if (!Number.isSafeInteger(k.heelTerug)) k.heelTerug = prijs - ((k.terugbetaald && k.terugbetaald.centen) || 0);
    return { centen: k.heelTerug };
  }, { duurzaam: true });
  return { kaartTerugClaim, aankoopVan, kaartBeweging, kaartStaak, kaartGestaakt, kaartTerug };
};

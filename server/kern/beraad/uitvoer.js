/* Beraad: eigen inbreng meenemen, met de vraag en het besluit als context.

   De bron blijft eigenaar van deze projectie. Eerst het huidige lidmaatschap,
   daarna de gewone zichtgrens: een export mag geen ingetrokken woorden van
   anderen, verborgen telling of individuele stem van een ander vrijgeven.
   Alleen rondes waaraan deze persoon bijdroeg gaan mee; wie zelf het beraad
   opende neemt ook zijn vraag met de bijbehorende rondes mee. De context noemt
   geen andere deelnemers. Vertrokken leden houden hun bestaande terugkoppeling
   via beraad/mijn; deze export verruimt dat recht niet. */
'use strict';

function maakUitvoer({ genootschap, lijstKijk, zicht }) {
  const eigenItems = (lijst) => lijst.filter(x => x.vanMij).map(x => ({
    tekst: x.tekst, op: x.at, ingetrokken: x.ingetrokken
  }));

  function eigenUitvoer(sess, groepId) {
    const gr = genootschap.groepMet(groepId);
    if (!sess || !sess.key || !gr || !genootschap.isLid(gr, sess.key)) {
      return { status: 404, error: 'Dit genootschap ken ik niet, of je bent er geen lid van.' };
    }
    const beraden = [];
    for (const b of lijstKijk()) {
      if (b.drager.soort !== 'genootschap' || String(b.drager.id) !== String(gr.id)) continue;
      const v = zicht.beraad(b, sess.key);
      const rondes = [];
      for (let i = 0; i < v.rondes.length; i++) {
        const r = v.rondes[i], bron = b.rondes[i];
        const inbreng = eigenItems(r.inbreng), bezwaren = eigenItems(r.bezwaren), openPunten = eigenItems(r.openPunten);
        const eigenVoorstel = !!(bron.voorstel && bron.voorstel.door === sess.key);
        const eigenBesluit = !!(bron.eindstand && bron.eindstand.door === sess.key);
        if (!v.vanMij && !inbreng.length && !bezwaren.length && !openPunten.length &&
            !eigenVoorstel && !eigenBesluit && !r.mijnStem && !r.mijnTerugkoppeling) continue;
        rondes.push({
          nr: r.nr, stand: r.stand, geopend: r.geopend,
          inbreng, bezwaren, openPunten,
          voorstel: r.voorstel ? { versie: r.voorstel.versie, tekst: r.voorstel.tekst,
            op: r.voorstel.at, vanMij: eigenVoorstel } : null,
          mijnStem: r.mijnStem, uitslag: r.uitslag,
          eindstand: r.eindstand ? { stand: r.eindstand.stand, toelichting: r.eindstand.toelichting,
            op: r.eindstand.at, vanMij: eigenBesluit } : null,
          mijnTerugkoppeling: r.mijnTerugkoppeling
        });
      }
      if (rondes.length) beraden.push({ vraag: v.vraag, geopend: v.at, doorMijGeopend: v.vanMij,
        gevoelig: v.gevoelig, zichtbaarheid: v.zichtbaarheid, rondes });
    }
    return { ok: true, beraden };
  }

  return { eigenUitvoer };
}

module.exports = { maakUitvoer };

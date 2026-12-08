/* Rekenen vóór uitvoeren: geen opslag, route, bevoegdheid of save.
   De route controleert de open rekening en de som, en voert pas daarna uit.
   Gebruik dezelfde regelSom als de geldkern: gecorrigeerde regels blijven
   bewijs op de bon, maar dragen geen geld of aandeel in een korting.
   Nieuwe bedragen bewaren de bronrekening en hun verdeelberekening: de route
   maakt de oorspronkelijke bon leeg. Dit is rekenherkomst, geen classificatie
   als RTG-inkomsten of derdenkosten; daarvoor ontbreekt economisch bewijs. */
'use strict';

module.exports = ({ id, nu, regelSom, kortingCenten, waarde }) => {
  const bruto = regels => regels.reduce((som, regel) => som + regelSom(regel), 0);

  function samenvoegen(rekeningen) {
    const kortingen = [];
    for (const bron of rekeningen) {
      let resterend = kortingCenten(bron);
      for (const k of (bron.kortingen || [])) {
        // De geldkern begrenst korting op de eigen bon; dat plafond mag
        // bij samenvoegen niet ineens de andere tafel gaan subsidiëren.
        const plafondVoor = resterend;
        const eigenKorting = kortingCenten({ regels: bron.regels, kortingen: [k] });
        const centen = Math.min(plafondVoor, eigenKorting);
        resterend -= centen;
        const verdeling = { soort: 'samenvoegen', kortingId: k.id || null, plafondVoor, eigenKorting };
        kortingen.push({ id: id(3), reden: k.reden || 'korting', centen,
          at: k.at || nu(), vastgezetBij: 'samenvoegen', bron: 'horecarekening:' + bron.id,
          verdeling });
      }
    }
    return { regels: rekeningen.flatMap(r => r.regels), kortingen };
  }

  function splitsen(r, body, door) {
    const perPersoon = Math.max(0, Math.min(50, parseInt(body.perPersoon, 10) || 0));
    const delen = Array.isArray(body.delen) ? body.delen : null;
    if (!perPersoon && !delen) return { error: 'Splits per persoon (perPersoon: 3) of per product (delen: [[regelId, ...], ...]).' };
    const nieuw = [];
    if (delen) {
      if (!delen.length || delen.some(deel => !Array.isArray(deel) || !deel.length))
        return { error: 'Elk splitsdeel moet een niet-lege lijst van regels zijn.' };
      const alle = r.regels.map(x => x.id);
      const gezien = delen.flatMap(deel => deel.map(String));
      const missend = alle.filter(x => !gezien.includes(x));
      const dubbel = gezien.filter((x, i) => gezien.indexOf(x) !== i);
      const onbekend = gezien.filter(x => !alle.includes(x));
      if (dubbel.length) return { error: 'Een regel staat in twee delen: ' + dubbel[0] };
      if (onbekend.length) return { error: 'Onbekende regel: ' + onbekend[0] };
      if (missend.length) return { error: 'Deze regels zitten in geen enkel deel: ' + missend.join(', ') + '. Splitsen laat niets achter.' };
      const kort = kortingCenten(r), brutoTot = bruto(r.regels);
      let verdeeldBruto = 0, verdeeldKorting = 0;
      delen.forEach((deel, i) => {
        const regels = r.regels.filter(x => deel.map(String).includes(x.id));
        // Rond de cumulatieve verdeling af: losse afgeronde aandelen kunnen
        // samen meer zijn dan de korting, of restgeld bij een nuldeel leggen.
        verdeeldBruto += bruto(regels);
        const totHier = i === delen.length - 1 ? kort : (brutoTot ? Math.round(kort * verdeeldBruto / brutoTot) : 0);
        const deelKorting = totHier - verdeeldKorting;
        const verdeling = { soort: 'producten', brutoVoor: brutoTot, kortingVoor: kort,
          brutoTotHier: verdeeldBruto, kortingAlVerdeeld: verdeeldKorting };
        verdeeldKorting = totHier;
        nieuw.push({ regels, kortingen: deelKorting ? [{ id: id(3), reden: 'aandeel korting', centen: deelKorting,
          at: nu(), bron: 'horecarekening:' + r.id, verdeling }] : [] });
      });
    } else {
      const w = waarde(r), basis = Math.floor(w / perPersoon), rest = w - basis * perPersoon;
      for (let i = 0; i < perPersoon; i++) {
        const deelBedrag = basis + (i < rest ? 1 : 0);
        const verdeling = { soort: 'personen', nettoVoor: w, delen: perPersoon, deel: i + 1, basis, rest };
        nieuw.push({ regels: [{ id: id(3), naam: 'Deel ' + (i + 1) + ' van ' + perPersoon + (r.tafel ? ' (' + r.tafel + ')' : ''),
          aantal: 1, centen: deelBedrag, lijstprijs: deelBedrag, groep: null, gang: 0, station: null,
          notitie: null, allergie: null, gastNr: i + 1, stand: 'uitgegeven', at: nu(), door,
          bron: 'horecarekening:' + r.id,
          verdeling }], kortingen: [] });
      }
    }
    return { nieuw };
  }
  return { samenvoegen, splitsen };
};

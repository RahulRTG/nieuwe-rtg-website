/* Publiek commercieel verblijfsaanbod per stad voor de Mall.
   Boeking, prijsregels en hostbeheer houden hun bestaande eigenaren. */
'use strict';
module.exports = ({ huizen, commercieel, TYPES, hostNaam, landNaam, logiesBtw, ratingVan, servicePct }) => {
  /* ---------- de plek in de Mall ----------
     De Mall toont het commerciele verblijfsaanbod als een eigen verdieping:
     per stad de zaken die er verhuren, met hun vanaf-prijs. Boeken gebeurt
     gewoon in RTG Thuis, op codenaam en met dezelfde regels. */
  function mallAanbod() {
    const comm = Object.values(huizen()).filter(h => h.live && commercieel(h));
    const perStad = new Map();
    for (const h of comm) {
      const stad = h.plaats;
      if (!perStad.has(stad)) perStad.set(stad, []);
      perStad.get(stad).push({
        id: h.id, titel: h.titel, type: h.type, typeLabel: TYPES[h.type] || h.type,
        zaak: hostNaam(h.host), land: h.land, landNaam: landNaam(h.land),
        prijs: h.prijs, maandprijs: (h.zakelijk || {}).maandprijs || 0,
        maxGasten: h.maxGasten, slaapkamers: h.slaapkamers,
        doelgroep: (h.zakelijk || {}).doelgroep || null,
        opFactuur: !!(h.zakelijk || {}).opFactuur,
        btwPct: logiesBtw(h.land), visual: h.visual || 0,
        // het cijfer komt uit de reviews van RTG Thuis zelf; de Mall toont het mee
        rating: ratingVan(h.id)
      });
    }
    const steden = [...perStad.entries()]
      .map(([stad, huizenLijst]) => ({
        stad, aantal: huizenLijst.length,
        vanaf: Math.min(...huizenLijst.map(x => x.prijs)),
        huizen: huizenLijst.sort((a, b) => a.prijs - b.prijs).slice(0, 12)
      }))
      .sort((a, b) => b.aantal - a.aantal || a.stad.localeCompare(b.stad));
    const particulier = Object.values(huizen()).filter(h => h.live && !commercieel(h)).length;
    return {
      ok: true, steden, aantal: comm.length, particulier,
      zaken: [...new Set(comm.map(h => hostNaam(h.host)))].length,
      pagina: '/apps/thuis.html',
      opmerking: 'De commerciele tak van RTG Thuis: zaken die beroepsmatig verhuren, met logies-btw in de prijs. Betalen en een factuur spreek je af met de zaak. Naast dit aanbod staan ' + particulier + ' huizen van leden zelf, zonder btw. Voor het lid zijn beide ' + (servicePct ? servicePct() : 0) + '% servicekosten.'
    };
  }

  return { mallAanbod };
};

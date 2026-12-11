/* Bestemmingen zoeken en POI-lagen tonen binnen de geladen dekking. Routekeuze
   en het laden van netten blijven bij de navigatiemotor. */
'use strict';
module.exports = ({ gebiedStuk, eigenPlekken, nederland, meters, flitsRond }) => {
  function bestemmingen(query, hier) {
    const stuk = gebiedStuk(hier); if (stuk) return stuk;
    const q = zonderTekens(query);
    let rij = eigenPlekken();
    const laagZoek = ['laad', 'laadpaal', 'tank', 'tankstation', 'halte', 'ov', 'gemeente', 'overheid', 'leverancier'].includes(q);
    if (nederland && !laagZoek && (String(query || '').trim().length >= 2 || !query)) rij.push(...nederland.zoekPlekken(query));
    if (q) rij = rij.map(p => ({ ...p, zoekScore: scoreZoek(p, q) })).filter(p => p.zoekScore > 0);
    if (hier && hier.lat != null) rij.forEach(p => { p.afstandM = Math.round(meters(hier, p)); });
    rij.sort((a, b) => (b.zoekScore || 0) - (a.zoekScore || 0) || (a.afstandM ?? 9e9) - (b.afstandM ?? 9e9));
    return { status: 200, bestemmingen: rij.slice(0, 40) };
  }

  function zonderTekens(v) {
    return String(v || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function scoreZoek(p, q) {
    const naam = zonderTekens(p.naam), extra = zonderTekens((p.extra || '') + ' ' + p.soort + ' ' + p.laag);
    if (naam === q) return 100;
    if (naam.startsWith(q)) return 82;
    if (naam.includes(q)) return 64;
    const woorden = q.split(/\s+/).filter(Boolean);
    return woorden.every(w => (naam + ' ' + extra).includes(w)) ? 42 + woorden.length : 0;
  }

  function poiLagen(lagen, hier) {
    const stuk = gebiedStuk(hier); if (stuk) return stuk;
    const wens = Array.isArray(lagen) && lagen.length ? lagen : ['tank', 'laad', 'civic', 'ov', 'leverancier'];
    const uit = {};
    const alles = eigenPlekken();
    for (const laag of wens) {
      if (laag === 'flits') continue;
      let rij = alles.filter(p => p.laag === laag);
      if (hier && hier.lat != null) { rij.forEach(p => { p.afstandM = Math.round(meters(hier, p)); }); rij.sort((a, b) => a.afstandM - b.afstandM); }
      uit[laag] = rij.slice(0, 30);
    }
    if (wens.includes('flits') && flitsRond && hier && hier.lat != null) {
      const f = flitsRond({ lat: hier.lat, lng: hier.lng }, hier.land);
      uit.flits = (f.meldingen || []).map(m => ({ naam: m.naam, soort: m.soort, laag: 'flits', lat: m.lat, lng: m.lng, icoon: m.icoon, afstandM: Math.round((m.afstandKm || 0) * 1000) }));
    }
    return { status: 200, lagen: uit };
  }

  return { bestemmingen, poiLagen };
};

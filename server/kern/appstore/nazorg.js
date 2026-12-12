'use strict';

/* Een ingetrokken app kan nog inhoud of een teruggaverecht achterlaten. Deze
   projectie houdt die uitgang vindbaar zonder de app opnieuw uitvoerbaar te
   maken. De winkelcatalogus en de actieve startschermlijst blijven ongewijzigd. */
function maakNazorg({ S, app, versie, uitgever, eigen, geld, distributie }) {
  return function nazorg(key) {
    if (!key) return [];
    const s = S();
    const rij = eigen(s.verleend, key) || {};
    const rechten = geld ? geld.mijnRechten(key) : [];
    const sleutels = new Set([...Object.keys(rij), ...rechten.map(r => r.sleutel)]);
    // Ook na verwijderen van de installatie blijft bewaarde inhoud bereikbaar.
    for (const [sleutel, pot] of Object.entries(s.opslag || {})) {
      if (eigen(pot, key)) sleutels.add(sleutel);
    }
    const berichten = eigen(s.bakjes, key) || {};
    for (const sleutel of Object.keys(berichten)) sleutels.add(sleutel);
    for (const a of Object.values(s.apps || {})) {
      if ((a.feedback || []).some(f => f.key === key) || ['bijdragen', 'meldingen', 'voorstellen', 'blokkades', 'media'].some(veld => (a.samen?.[veld] || []).some(b => b.key === key))) sleutels.add(a.sleutel);
    }
    const uit = [];
    for (const sleutel of sleutels) {
      const a = app(sleutel);
      const v = a && a.live ? versie(a.live) : null;
      const beschikbaar = !!v && v.status === 'gepubliceerd' && distributie.mag(key, sleutel);
      const teruggaven = rechten.filter(r => r.sleutel === sleutel);
      const gedeeld = (a?.samen?.bijdragen || []).filter(b => b.key === key && b.stand !== 'gewist').length + (a?.samen?.meldingen || []).filter(m => m.key === key).length;
      const resterend = ['voorstellen', 'blokkades', 'media'].some(veld => (a?.samen?.[veld] || []).some(b => b.key === key));
      const meldingen = a ? (a.feedback || []).filter(f => f.key === key).length : 0;
      if (beschikbaar && eigen(rij, sleutel) && !teruggaven.length) continue;
      const pot = eigen(s.opslag, sleutel);
      const inhoud = pot ? eigen(pot, key) : null;
      const waarden = inhoud ? Object.keys(inhoud).length : 0;
      const aantalBerichten = Array.isArray(berichten[sleutel]) ? berichten[sleutel].length : 0;
      if (!eigen(rij, sleutel) && !waarden && !aantalBerichten && !teruggaven.length && !meldingen && !gedeeld && !resterend) continue;
      const u = a ? uitgever(a.org) : null;
      uit.push({ sleutel, naam: (a && a.naam) || (teruggaven[0] && teruggaven[0].naam) || sleutel,
        uitgever: u ? { org: u.org, naam: u.naam } : null,
        beschikbaar, meldingen, gedeeld, geinstalleerd: !!eigen(rij, sleutel), waarden, berichten: aantalBerichten,
        reden: beschikbaar ? 'De app is beschikbaar. Je bewaarde inhoud, meldingen en eerdere teruggaven blijven hier bereikbaar.'
          : (a && a.ingetrokken && a.ingetrokken.reden) || 'Deze app is niet meer beschikbaar.',
        teruggaven });
    }
    return uit.sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));
  };
}

module.exports = { maakNazorg };

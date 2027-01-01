/* De browser-kant van de Website-maker: leden bekijken en vinden de
   gepubliceerde sites. Staat apart van webmaker.js omdat dit ander werk is
   dan bouwen: hier wordt niets veranderd behalve de bezoekteller, en alles
   wat naar buiten gaat is al online gezet door zijn maker. */
module.exports = ({ store, lees, save, slug, publiek, rijp, meting, vindbaar }) => {
  function gids(opties = {}) {
    if (opties.overzicht === true && !lees) throw new Error('webmaker: leesbron ontbreekt');
    const s = opties.overzicht === true ? lees() : store();
    if (s !== undefined && (!s || typeof s !== 'object' || !Array.isArray(s.lijst)))
      throw new Error('webmaker: ongeldige leesvorm');
    return (s ? s.lijst : []).filter(d => d.online && d.adres)
      .sort((a, b) => (b.bezoeken || 0) - (a.bezoeken || 0))
      .slice(0, opties.overzicht === true ? 4 : 200)
      .map(d => ({ adres: d.adres, titel: d.titel, bezoeken: d.bezoeken || 0, blokken: (d.blokken || []).length, zaak: !!d.zaakCode }));
  }
  // het online adres van de site van een zaak (voor zoeken en de actiebalk)
  function adresVanZaak(code) {
    const d = store().lijst.find(x => x.zaakCode === code && x.online && x.adres);
    return d ? d.adres : '';
  }
  /* ZOEKEN over de online sites (MARKETING.md par. 3.5). Alleen wat toch al in
     de gids staat -- zoeken opent geen offline sites.

     Elk woord van de zoekopdracht moet ergens raken, en de plek waar het raakt
     bepaalt het gewicht, in deze vaste volgorde: titel boven adres boven een
     trefwoord boven de beschrijving. Is de hele opdracht precies de titel, dan
     staat de site bovenaan. Bij gelijke stand beslist de titel, op alfabet.
     Bezoekcijfers tellen niet mee en betaalde plaatsing bestaat niet: een zaak
     komt hoger door te zeggen wat ze is, niet door populair te zijn of te
     betalen. `waarom` zegt per resultaat waar het raakte.

     Zoeken TELT, zonder zoeker (./webmaker-vindbaar.js): welke sites
     verschenen, of dat de opdracht niets opleverde. */
  const GEWICHT = { titel: 30, adres: 20, trefwoord: 15, beschrijving: 5 };
  function zoek(q) {
    const z = String(q || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (z.length < 2) return [];
    const termen = z.split(' ').filter(t => t.length >= 2);
    if (!termen.length) return [];
    const uit = [];
    for (const d of store().lijst) {
      if (!d.online || !d.adres) continue;
      const titel = (d.titel || '').toLowerCase();
      const v = vindbaar ? vindbaar.van(d.id) : null;
      const tw = v ? v.trefwoorden : [];
      const besch = v ? v.beschrijving.toLowerCase() : '';
      let score = titel === z ? 100 : 0;
      const waarom = new Set();
      let alle = true;
      for (const t of termen) {
        const plek = titel.includes(t) ? 'titel' : d.adres.includes(slug(t)) ? 'adres'
          : tw.some(k => k.split(' ').includes(t) || k === t) ? 'trefwoord'
          : tw.some(k => k.includes(t)) ? 'trefwoord'
          : besch.includes(t) ? 'beschrijving' : null;
        if (!plek) { alle = false; break; }
        score += GEWICHT[plek]; waarom.add(plek);
      }
      if (alle) uit.push({ d, score, waarom: [...waarom] });
    }
    uit.sort((a, b) => b.score - a.score || (a.d.titel || '').localeCompare(b.d.titel || ''));
    const top = uit.slice(0, 20);
    if (vindbaar) { vindbaar.telZoek(z, top.map(r => r.d.id)); save(); }
    return top.map(r => ({ adres: r.d.adres, titel: r.d.titel, bezoeken: r.d.bezoeken || 0, waarom: r.waarom,
      beschrijving: (vindbaar && vindbaar.van(r.d.id) || {}).beschrijving || '' }));
  }
  // welke zaak hoort bij een online adres (voor het formulier: wie ontvangt)
  function zaakVanAdres(adresIn) {
    const a = slug(adresIn);
    const d = store().lijst.find(x => x.adres === a && x.online);
    return d ? (d.zaakCode || '') : '';
  }
  // welke site staat er op dit adres (voor de formulierteller)
  function idVanAdres(adresIn) {
    const a = slug(adresIn);
    const d = store().lijst.find(x => x.adres === a && x.online);
    return d ? d.id : '';
  }
  // wiens site staat er op dit adres (voor de persoon-balk en het formulier)
  function eigenaarVanAdres(adresIn) {
    const a = slug(adresIn);
    const d = store().lijst.find(x => x.adres === a && x.online);
    return d ? (d.eigenaar || '') : '';
  }
  function open(adresIn, pad, bezoeker) {
    const a = slug(adresIn);
    const d = store().lijst.find(x => x.adres === a && x.online);
    if (!d) return { error: 'Geen RTG-site op dit adres.', status: 404 };
    /* Stond er een publicatie gepland en is dat moment geweest, dan gaat hij
       NU naar buiten -- voordat deze bezoeker de oude stand te zien krijgt.
       De veger doet hetzelfde op een tik, maar een bezoeker hoort niet op een
       tik te hoeven wachten. */
    if (rijp) rijp(d);
    /* Tellen wat er gebeurt, niet wie het deed: de bezoeker gaat hier alleen
       heen om het EIGEN bezoek van de maker niet mee te tellen, en wordt
       nergens bewaard (kern/webmaker-meting.js). */
    if (!bezoeker || bezoeker !== d.eigenaar) d.bezoeken = (d.bezoeken || 0) + 1;
    if (meting) meting.bezoek(d, pad, bezoeker);
    save();
    return { ok: true, site: publiek(d) };
  }
  return { gids, adresVanZaak, zaakVanAdres, eigenaarVanAdres, idVanAdres, zoek, open };
};

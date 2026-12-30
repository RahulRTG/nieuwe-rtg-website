/* Wat iedereen van een zakelijke aankoop ziet: de zaak die betaalt, de medewerker die
   bestelde en de verkoper. Elke lijst komt uit het kenmerk (./index.js); een aankoop die
   prive is, heeft er geen en staat hier dus nooit in. */
'use strict';

module.exports = ({ deps, nu, bronnen, alles, telt, wie }) => {
  const nieuwste = (a, b) => (a.sinds < b.sinds ? 1 : -1);
  const STATUS = { vrij: 'geen akkoord nodig', wacht: 'wacht op akkoord', akkoord: 'goedgekeurd', geweigerd: 'niet goedgekeurd', geannuleerd: 'geannuleerd', verlopen: 'vervallen' };
  // `leverancier`: wie het leverde, op elke rij met een bedrag; anders is dat geld niet te volgen (DOORBELASTING.json)
  const stuk = (kaart, z, verkoper) => { const f = z.factuur && kaart.get(z.factuur.id);
    return z.factuur ? { id: z.factuur.id, leverancier: verkoper, nummer: z.factuur.nummer, totaal: f ? f.totaal : null, stand: f ? f.stand || null : null,
      creditnotas: z.creditnotas || [], bezwaar: z.bezwaar || null } : null; };
  const kaartVan = (lijst) => new Map((lijst || []).map(f => [f.id, f]));
  const basis = (b, rij, facturen) => { const z = rij.zakelijk;
    return { soort: b.soort, id: b.id(rij), titel: b.titel(rij), waar: b.naam, leverancier: b.verkoper(rij), wanneer: b.wanneer(rij), centen: z.centen, sinds: z.sinds,
      status: z.status, statusTekst: STATUS[z.status], uitleg: z.uitleg || null, toelichting: z.toelichting || null, besluitDoor: z.besluitDoor || null,
      stand: b.stand(rij), kostenplaats: z.kostenplaats, reden: z.reden, factuur: stuk(facturen, z, b.verkoper(rij)) }; };

  /* De zaak die betaalt. De naam is die van haar eigen personeelslijst. */
  function voorZaak(org, actor, maandIn) {
    const maand = /^\d{4}-\d{2}$/.test(String(maandIn || '')) ? String(maandIn) : nu().slice(0, 7);
    const facturen = kaartVan(deps.facturatie().voorSupplier(org).gekocht), wacht = [], besteld = [], tel = { persoon: new Map(), kostenplaats: new Map() };
    let centen = 0, aantal = 0;
    for (const [b, rij] of alles()) {
      const z = rij.zakelijk; if (z.org !== org) continue;
      const r = { ...basis(b, rij, facturen), door: wie(z) };
      if (z.status === 'wacht') { wacht.push({ ...r, eigen: (actor.staffId != null && actor.staffId === z.staffId) || (!!actor.lidKey && actor.lidKey === b.key(rij)) }); continue; }
      const f = r.factuur, aandacht = !!f && (['open', 'terug'].includes((f.stand || {}).wat) || (f.bezwaar && f.bezwaar.status === 'open'));
      if (z.sinds.slice(0, 7) !== maand && !aandacht && !(telt(b, rij) && b.kanIntrekken(rij))) continue;
      besteld.push({ ...r, intrekken: telt(b, rij) && b.kanIntrekken(rij) });
      if (z.sinds.slice(0, 7) !== maand || !telt(b, rij)) continue;
      aantal++; centen += z.centen;
      for (const [soort, naam] of [['persoon', r.door], ['kostenplaats', z.kostenplaats || 'zonder kostenplaats']]) {
        const t = tel[soort].get(naam) || { naam, aantal: 0, centen: 0 }; t.aantal++; t.centen += z.centen; tel[soort].set(naam, t); }
    }
    const lijst = m => [...m.values()].sort((a, b) => b.centen - a.centen);
    return { ok: true, maand, wacht: wacht.sort(nieuwste), besteld: besteld.sort(nieuwste).slice(0, 200), totaal: { aantal, centen }, perPersoon: lijst(tel.persoon), perKostenplaats: lijst(tel.kostenplaats) };
  }

  /* De medewerker: alleen zijn eigen aankopen. De factuur is van zijn bedrijf. */
  function mijn(key, max = 50) {
    const uit = [], geen = new Map();
    for (const [b, rij] of alles()) if (key && b.key(rij) === key) { const r = basis(b, rij, geen); delete r.factuur; uit.push({ ...r, bedrijf: rij.zakelijk.orgNaam }); }
    return { ok: true, aankopen: uit.sort(nieuwste).slice(0, max) };
  }

  /* De verkoper: wat hij aan bedrijven factureerde. Zonder kostenplaats en zonder reden: die
     zijn van de koper. */
  function verkocht(code) {
    const facturen = kaartVan(deps.facturatie().voorSupplier(code).verkocht), uit = [];
    for (const [b, rij] of alles()) { const z = rij.zakelijk;
      if (b.verkoper(rij) !== code || !z.factuur) continue;
      uit.push({ soort: b.soort, id: b.id(rij), titel: b.titel(rij), leverancier: code, wanneer: b.wanneer(rij), sinds: z.sinds, bedrijf: z.orgNaam, centen: z.centen,
        restCenten: deps.restCenten(z), factuur: stuk(facturen, z, code) }); }
    return { ok: true, verkocht: uit.sort(nieuwste).slice(0, 100) };
  }

  return { voorZaak, mijn, verkocht, soorten: () => [...bronnen.keys()] };
};

/* RTG Mall, deelbestand "zaakproducten": WAT DEZE ZAAK VERKOOPT, per product, met de plek
   waar een lid het bestelt. De Salon hangt er producten mee aan een bericht
   (../salon/producten.js). Een leeslaag: prijs en voorraad komen bij elke vraag uit de rijen
   van de zaak zelf en er wordt hier niets besteld. Uitverkocht blijft staan en zegt dat. */
'use strict';
const { aanbodVoorLid } = require('../ledenvoordeel');
const { naarCenten } = require('../geld/eenheid');

module.exports = (ctx) => {
  const bezorgwijzen = require('../modebezorg/instellingen')().wijzen;
  const { db, isBoer, isRetail, verborgen, haalZaakKaart, zaakMet } = ctx;
  const prijsCenten = euro => naarCenten(Math.max(0, Number(euro) || 0));
  const pagina = (weg, s, id) => weg + '?zaak=' + encodeURIComponent(s.code) + '&product=' + encodeURIComponent(id);

  function zaakProducten(code) {
    const s = zaakMet(code);
    if (!s) return [];
    const uit = [], caps = db.capsVan(s) || [];
    // een rij uit de zaak zelf: soort, pagina, id, naam, bedrag, en wat er verder bij hoort
    const erbij = (soort, weg, id, naam, bedrag, eenheid, op) => uit.push({ soort, leverancier: s.code, id: String(id), naam: String(naam || '').slice(0, 140),
      centen: bedrag || null, eenheid: eenheid || null, uitverkocht: !!op, pagina: pagina(weg, s, id) });
    if (caps.includes('menu')) for (const m of haalZaakKaart(s.code)) erbij('gerecht', '/apps/bestellen.html', m.id, m.naam, m.centen, m.eenheid, m.uitverkocht);
    if (verborgen(s)) return uit;   // staat niet in de Mall, dus daar valt niets te bestellen
    if (isBoer(s)) for (const p of (s.boerderij && s.boerderij.producten) || [])
      if (prijsCenten(p.prijs)) erbij('oogst', '/apps/mall.html', p.id, p.naam, prijsCenten(p.prijs), p.eenheid, !((p.voorraad || 0) > 0));
    if (isRetail(s)) for (const a of s.artikelen || [])
      erbij('artikel', '/apps/mall.html', a.id, a.naam, prijsCenten(a.publiekePrijs || a.price), null, (ctx.stand.voorraad(a.varianten, s, a) || {}).uit);
    if (bezorgwijzen(s)) for (const p of uit) if (p.soort === 'artikel') p.online = true;   // hier direct te bestellen
    if (caps.includes('services')) for (const d of aanbodVoorLid(s, s.services || []))
      erbij('dienst', '/apps/mall.html', d.id, d.name, prijsCenten(d.price), d.duurMin && d.duurMin + ' min');
    return uit;
  }

  return { zaakProducten };
};

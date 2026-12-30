/* RTG Mall, deelbestand "zaakproducten": WAT DEZE ZAAK VERKOOPT, per product, met de plek
   waar een lid het bestelt. De Salon hangt er producten mee aan een bericht
   (../salon/producten.js). Een leeslaag: prijs en voorraad komen bij elke vraag uit de rijen
   van de zaak zelf en er wordt hier niets besteld. Uitverkocht blijft staan en zegt dat. */
'use strict';
const { aanbodVoorLid } = require('../ledenvoordeel');
const { naarCenten } = require('../geld/eenheid');

module.exports = (ctx) => {
  const { db, isBoer, isRetail, verborgen, haalZaakKaart } = ctx;
  const prijsCenten = euro => naarCenten(Math.max(0, Number(euro) || 0));
  const pagina = (weg, s, id) => weg + '?zaak=' + encodeURIComponent(s.code) + '&product=' + encodeURIComponent(id);

  function zaakProducten(code) {
    const s = (db.data.suppliers || []).find(x => x && x.code === String(code || ''));
    if (!s) return [];
    const uit = [], caps = db.capsVan(s) || [];
    const erbij = (soort, weg, r) => uit.push({ soort, id: String(r.id), naam: String(r.naam || '').slice(0, 140), centen: r.centen || null,
      eenheid: r.eenheid || null, uitverkocht: !!r.uitverkocht, pagina: pagina(weg, s, r.id) });
    if (caps.includes('menu')) for (const m of haalZaakKaart(s.code)) erbij('gerecht', '/apps/bestellen.html', m);
    if (verborgen(s)) return uit;   // staat niet in de Mall, dus daar valt niets te bestellen
    if (isBoer(s)) for (const p of (s.boerderij && s.boerderij.producten) || [])
      if (prijsCenten(p.prijs)) erbij('oogst', '/apps/mall.html', { id: p.id, naam: p.naam, centen: prijsCenten(p.prijs), eenheid: p.eenheid, uitverkocht: !((p.voorraad || 0) > 0) });
    if (isRetail(s)) for (const a of s.artikelen || [])
      erbij('artikel', '/apps/mall.html', { id: a.id, naam: a.naam, centen: prijsCenten(a.publiekePrijs || a.price), uitverkocht: !!(ctx.stand.voorraad(a.varianten, s, a) || {}).uit });
    if (caps.includes('services')) for (const d of aanbodVoorLid(s, s.services || []))
      erbij('dienst', '/apps/mall.html', { id: d.id, naam: d.name, centen: prijsCenten(d.price), eenheid: d.duurMin ? d.duurMin + ' min' : null });
    return uit;
  }

  return { zaakProducten };
};

/* VAN KASSABON NAAR REGELS: de som is altijd het bedrag van de bon.

   De kassa stuurt de artikelen tegen hun gewone prijs en daarnaast het totaal,
   waar een korting op de hele bon al af is. Wie alleen de artikelen optelt,
   telt te veel omzet en geeft te veel btw aan. De factuur, de maandboekhouding
   en het dagrapport vragen de verdeling daarom allemaal hier.

   De korting gaat naar verhouding in de stukprijzen en wordt geen losse regel
   met een min ervoor. Zo houdt elk artikel zijn eigen btw-tarief en blijft elke
   factuurregel positief: een creditnota kan niets met een regel van nul of
   lager (../facturatie/creditnota.js).

   Rekenen in hele centen. Wat na het afronden naar beneden overblijft, komt er
   per stuk een cent bij; daarvoor splitst hooguit een regel in tweeen. */
'use strict';

const { naarCenten } = require('../geld/eenheid');

// [{ item, aantal, stuk }] met `stuk` in centen; leeg als er niets te verdelen is.
function verdeel(items, totaalC) {
  let rijen = (Array.isArray(items) ? items : [])
    .map((item) => ({ item, aantal: BigInt(Math.max(1, Math.trunc(Number(item.qty) || 1))), prijs: BigInt(Math.max(0, naarCenten(item.price))) }));
  // Zonder enkele prijs telt ieder stuk even zwaar; naast geprijsde artikelen is nul gratis.
  if (rijen.every((r) => !r.prijs)) rijen = rijen.map((r) => ({ ...r, prijs: 1n }));
  rijen = rijen.filter((r) => r.prijs);
  if (!rijen.length || !(totaalC > 0)) return [];

  const doel = BigInt(totaalC), som = rijen.reduce((n, r) => n + r.prijs * r.aantal, 0n);
  let rest = doel;
  for (const r of rijen) { r.stuk = r.prijs * doel / som; rest -= r.stuk * r.aantal; }
  const uit = [];
  for (const { item, aantal, stuk } of rijen) {
    const erbij = rest < aantal ? rest : aantal;
    rest -= erbij;
    for (const [n, s] of [[erbij, stuk + 1n], [aantal - erbij, stuk]])
      if (n > 0n && s > 0n) uit.push({ item, aantal: Number(n), stuk: Number(s) });
  }
  return uit;
}

function bonregels(items, totaal, omschrijving) {
  const regels = verdeel(items, naarCenten(totaal))
    .map((r) => ({ omschrijving: r.item.name || 'Artikel', aantal: r.aantal, stuk: r.stuk / 100, ...(r.item.btwCat ? { btwCat: r.item.btwCat } : {}) }));
  return regels.length ? regels : [{ omschrijving: omschrijving || 'Verkoop', aantal: 1, stuk: naarCenten(totaal) / 100 }];
}

/* De omzet per artikel van een bewaarde bon: [{ item, bedrag }]. Een bon zonder
   korting houdt zijn eigen regels, en een tegenboeking (negatief) ook. Een retour
   (routes/supplier/kassa/premium.js) noemt de artikelen met hun gewone prijs en draagt
   het min op het totaal: dan gaat elke regel eraf in plaats van erbij. */
function bonomzet(bon) {
  const items = bon.items || [], totaalC = naarCenten(bon.total);
  const los = items.map((item) => ({ item, bedrag: (item.price || 0) * (item.qty || 1) }));
  if (totaalC < 0 && los.some((r) => r.bedrag > 0))
    return verdeel(items, -totaalC).map((r) => ({ item: r.item, bedrag: -r.aantal * r.stuk / 100 }));
  if (!(totaalC > 0) || naarCenten(los.reduce((n, r) => n + r.bedrag, 0)) === totaalC) return los;
  return verdeel(items, totaalC).map((r) => ({ item: r.item, bedrag: r.aantal * r.stuk / 100 }));
}

/* De factuur van een kassabon, voor beide partijen. De koper wordt gekoppeld als er een codenaam bij de betaling zat,
   anders krijgt alleen de zaak de bon. */
const factuurVan = (zaak, sale, codenaam = sale.betaler) => ({ supplierCode: zaak.code, supplierNaam: zaak.name, codenaam,
  koper: { naam: codenaam || sale.room || 'Kasklant' }, regels: bonregels(sale.items, sale.total, sale.desc),
  methode: sale.method, ref: sale.id });

module.exports = { bonregels, bonomzet, factuurVan };

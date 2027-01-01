/* Modebezorg (deelmodule): DE STUKKEN ACHTER EEN BEZORGING. Twee wegen naar dezelfde rij in
   `retailApart`: de winkel legde iets apart (../retail/klant.js), of het lid koos zelf een
   kleur en maat in de winkel (`online`, besluit van de eigenaar, 31 december 2026).

   De prijs komt van het artikel en nooit uit het verzoek. Een online stuk gaat pas uit de
   voorraad als het lid het bedrag heeft bevestigd, en komt terug zodra de bestelling niet
   doorgaat. Een stuk dat de winkel apart legde, blijft dan gewoon apart liggen. */
'use strict';
const MAX_PER_MAAT = 10, MAX_STUKS = 25;

module.exports = ({ db, findSupplier, apartLijst, id, nu, schoon }) => {
  const maatVan = (s, vsku) => { for (const a of (s && s.artikelen) || []) for (const v of (a && a.varianten) || []) if (v && v.vsku === vsku) return { a, v }; return null; };
  const wachtOpDrop = a => !!(a.drop && !a.drop.gereleased && new Date(a.drop.datum + 'T' + (a.drop.tijd || '10:00') + ':00').getTime() > Date.parse(nu()));

  // wat het lid koos, met de prijs en de voorraad van nu; er verandert nog niets
  function kiesOnline(s, itemsIn) {
    const per = new Map();
    for (const it of (Array.isArray(itemsIn) ? itemsIn : []).slice(0, MAX_STUKS)) {
      const vsku = String((it && it.vsku) || ''), n = Number((it && it.aantal) || 1);
      if (!vsku || !Number.isInteger(n) || n < 1) return { status: 400, error: 'Kies een kleur, een maat en een aantal.' };
      per.set(vsku, (per.get(vsku) || 0) + n);
    }
    if (!per.size) return { status: 400, error: 'Kies minstens een artikel.' };
    const regels = [];
    for (const [vsku, aantal] of per) {
      const hit = maatVan(s, vsku);
      if (!hit) return { status: 404, error: 'Deze kleur en maat zijn er niet meer.' };
      const { a, v } = hit;
      if (wachtOpDrop(a)) return { status: 409, error: '"' + a.naam + '" is nog niet te koop.' };
      if (!(Number(a.price) > 0)) return { status: 409, error: '"' + a.naam + '" heeft nog geen prijs.' };
      if (aantal > MAX_PER_MAAT) return { status: 400, error: 'U kunt hooguit ' + MAX_PER_MAAT + ' stuks van een maat bestellen.' };
      if ((v.voorraad || 0) < aantal) return { status: 409, error: v.voorraad > 0 ? 'Van deze maat zijn er nog ' + v.voorraad + '.' : 'Deze maat is uitverkocht.' };
      regels.push({ vsku, artikelId: a.id, naam: schoon(a.naam, 80) || 'Artikel', maat: schoon(v.maat, 12), kleur: schoon(v.kleur, 24), prijs: Number(a.price), aantal });
    }
    return { regels };
  }

  function legOnline(s, { key, codenaam, ref, regels }) {
    for (const r of regels) {
      maatVan(s, r.vsku).v.voorraad -= r.aantal;
      for (let i = 0; i < r.aantal; i++) apartLijst().unshift({ id: id('AP'), online: true, bezorgRef: ref, supplierCode: s.code, supplierName: s.name, key, codenaam,
        vsku: r.vsku, artikelId: r.artikelId, artikelNaam: r.naam, kleur: r.kleur, maat: r.maat, price: r.prijs, status: 'apart', door: 'Online', at: nu() });
    }
  }

  const van = ref => apartLijst().filter(r => r && r.bezorgRef === ref);
  const inVerkoop = r => { const hit = maatVan(findSupplier(r.supplierCode), r.vsku); if (hit) hit.v.voorraad = (hit.v.voorraad || 0) + 1; r.status = 'vervallen'; r.retourAt = nu(); };
  // de bestelling gaat niet door: online terug in de verkoop, apart gelegd blijft apart
  function laatLos(ref) {
    for (const r of van(ref)) { if (r.online) { if (r.status === 'apart') inVerkoop(r); } else delete r.bezorgRef; }
  }
  // de winkel heeft het stuk weer in handen, of het is onderweg kwijtgeraakt: dan geen voorraad erbij
  const neemTerug = (ref, kwijt) => { for (const r of van(ref)) if (r.status === 'apart') { if (kwijt) r.status = 'kwijt'; else inVerkoop(r); } };
  const ligtKlaar = b => van(b.ref).filter(r => r.status === 'apart').length === b.items.reduce((n, i) => n + (i.aantal || 1), 0);
  const geleverd = (ref, at) => { for (const r of van(ref)) if (r.status === 'apart') { r.status = 'bezorgd'; r.bezorgdAt = at; } };

  return { kiesOnline, legOnline, laatLos, neemTerug, ligtKlaar, geleverd };
};

/* Het kantoor beheert winkelartikelen en de menselijke orderstand.
   De betaalde aankoop blijft bij de bestaande verkoopeigenaar. */
'use strict';
module.exports = ({ schoon, naarCenten, A, B, rid, nu, audit, euro, save, artikelBeeld }) => {
  /* ---------- het kantoor ---------- */
  function artikelZet(b, wie) {
    b = b || {};
    const naam = schoon(b.naam, 80);
    if (naam.length < 2) return { status: 400, error: 'Hoe heet dit artikel?' };
    const centen = naarCenten(b.euro);
    if (!centen) return { status: 400, error: 'Wat kost het? Een artikel zonder prijs kan niet verkocht worden.' };
    const voorraad = Math.max(0, Math.round(Number(b.voorraad) || 0));
    const bestaand = b.id ? A().find(x => x.id === String(b.id)) : null;
    const a = bestaand || { id: rid(), at: nu() };
    Object.assign(a, { naam, uitleg: schoon(b.uitleg, 300) || null, centen, voorraad,
      doel: schoon(b.doel, 120) || null, open: b.open !== false,
      door: schoon(wie, 60) || 'kantoor', bij: nu() });
    if (!bestaand) A().push(a);
    audit(a.door, bestaand ? 'winkel.artikel-gewijzigd' : 'winkel.artikel', a.id, naam + ', ' + euro(centen));
    save();
    return { ok: true, artikel: artikelBeeld(a) };
  }

  function bestellingen() {
    return { ok: true, bestellingen: B().slice(-200).reverse().map(o => ({
      id: o.id, koper: o.codenaam || 'account gewist', artikel: o.naam, aantal: o.aantal,
      euro: euro(o.centen), stand: o.stand, at: o.at, bron: o.bron || null,
      afhalen: o.afhalen || null, reden: o.reden || null })) };
  }

  return { artikelZet, bestellingen };
};

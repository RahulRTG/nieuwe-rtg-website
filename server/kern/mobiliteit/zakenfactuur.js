/* Mobility OS (deelmodule): VAN GEREDEN RIT NAAR FACTUUR VOOR HET BEDRIJF.

   Het maandoverzicht (./zakelijk.js) hield op bij een optelsom. De werkgever wist
   wat er was gereden en kreeg nooit een rekening; de vervoerder kon nergens zijn
   geld vragen.

   DE VERVOERDER FACTUREERT, want hij reed. Een factuur per bedrijf en per maand,
   met een regel per rit, in het BESTAANDE factuurregister (kern/facturatie.js).
   Daar staat hij bij beide zaken in de lijst, en daar wordt hij ook afgeboekt.
   Hier wordt niets geteld of genummerd en er beweegt geen geld.

   HOOGUIT EEN FACTUUR PER RIT. Factuur en verwijzing op de rit leggen samen vast;
   een tweede druk vindt geen open ritten meer. Een rit die later klaar is, komt op
   een volgende factuur. */
'use strict';
const { opRekening } = require('./ritgeld');
const tijdzone = require('../tijdzone');
const MAX_REGELS = 60;   // zoveel regels draagt een factuur (kern/facturatie/motor.js)

/* Een rit die niet doorging kan ook op de factuur: te laat geannuleerd of niet gekomen, voor
   het bedrag dat bij het boeken is afgesproken (./ritkosten.js). */
const kostenOp = o => !!(o.ritKosten && o.ritKosten.stand === 'rekening');
const bedragVan = o => (kostenOp(o) ? o.ritKosten.centen : o.prijs);
const maandVanRit = o => tijdzone.datumVan(o.voltooidAt || (kostenOp(o) && o.ritKosten.at) || o.gemaakt).slice(0, 7);
const teFactureren = o => opRekening(o) && o.organisatie && !o.factuur && ((o.status === 'voltooid' && o.prijs > 0) || kostenOp(o));
const kopje = o => (kostenOp(o) ? (o.ritKosten.soort === 'noshow' ? 'Niet gekomen: ' : 'Te laat geannuleerd: ') : '');

module.exports = (ctx) => {
  const { opslag, schoon, findSupplier, logActivity } = ctx;

  /* Wat deze vervoerder nog kan factureren, per bedrijf en maand. */
  function zakenritOpen(vervoerder) {
    const per = new Map();
    for (const o of opslag.lees('mobOpdrachten')) {
      if (o.vervoerder !== vervoerder || !teFactureren(o)) continue;
      const maand = maandVanRit(o), k = o.organisatie + '|' + maand, zaak = findSupplier(o.organisatie);
      const rij = per.get(k) || { organisatie: o.organisatie, naam: (zaak && zaak.name) || o.organisatie, maand, aantal: 0, centen: 0 };
      rij.aantal++; rij.centen += bedragVan(o); per.set(k, rij);
    }
    return { ok: true, open: [...per.values()].sort((a, b) => a.maand.localeCompare(b.maand) || a.naam.localeCompare(b.naam)) };
  }

  async function zakenritFactuur(vervoerder, actor, body = {}, actueel) {
    const org = schoon(body.organisatie, 20).toUpperCase(), maand = String(body.maand || '');
    if (!org || !/^\d{4}-\d{2}$/.test(maand)) return { status: 400, error: 'Kies een bedrijf en een maand.' };
    const koper = findSupplier(org), zelf = findSupplier(vervoerder);
    if (!koper) return { status: 404, error: 'Dit bedrijf kennen wij niet.' };
    const facturatie = ctx.facturatieVan && ctx.facturatieVan();
    if (!facturatie || !facturatie.metCollecties) return { status: 503, error: 'Factureren is nu niet beschikbaar. Er is niets gemaakt.' };
    let aantal = 0;
    const uit = await facturatie.metCollecties({ mobOpdrachten: 'lijst' }, { actueel }, (w, motor, naCommit) => {
      const ritten = w.mobOpdrachten.filter(o => o.vervoerder === vervoerder && o.organisatie === org && teFactureren(o) && maandVanRit(o) === maand)
        .sort((a, b) => String(a.voltooidAt).localeCompare(String(b.voltooidAt))).slice(0, MAX_REGELS);
      if (!ritten.length) return { status: 409, error: 'Er staan geen open ritten voor dit bedrijf in deze maand.' };
      const r = motor.boekInBundel({ soort: 'dienst', verkoperCode: vervoerder, verkoperNaam: zelf && zelf.name,
        koper: { supplierCode: org, naam: koper.name }, classificatie: 'zakelijk', methode: 'factuur', betaald: false,
        ref: 'ritten-' + maand,
        // de kostenplaats staat op de regel; wie er reisde ziet het bedrijf in zijn overzicht
        regels: ritten.map(o => ({ omschrijving: (kopje(o) + o.ref + ' ' + ctx.ritRoute(o) + (o.kostenplaats ? ' (' + o.kostenplaats + ')' : '')).slice(0, 120),
          aantal: 1, stuk: bedragVan(o) / 100 })) });
      if (r.uit.error) return r.uit;
      for (const o of ritten) o.factuur = { id: r.uit.factuur.id, nummer: r.uit.factuur.nummer };
      aantal = ritten.length;
      naCommit(r.seinen);
      return r.uit;
    });
    if (uit.error) return uit;
    logActivity(vervoerder, actor, 'factureerde ' + aantal + ' ritten aan ' + koper.name);
    if (typeof ctx.notifySupplier === 'function')
      ctx.notifySupplier(org, { icon: 'rekening', title: 'Factuur voor uw ritten', alleenVoor: { staffId: null },
        body: ((zelf && zelf.name) || vervoerder) + ': ' + aantal + (aantal === 1 ? ' rit' : ' ritten') + ' in ' + maand + '.', link: '/apps/leverancier.html#tab=facturen' });
    return { ok: true, aantal, factuur: uit.factuur, waarschuwing: uit.waarschuwing };
  }

  /* De stand van de betaling bij een rit in het overzicht van de werkgever. */
  function ritFactuurStand(o) {
    if (!o.factuur) return null;
    const f = ctx.facturatieVan && ctx.facturatieVan(), rij = f && f.vind && f.vind(o.factuur.id);
    return { nummer: o.factuur.nummer, id: o.factuur.id, betaald: rij ? rij.betaald === true : null };
  }
  return { zakenritOpen, zakenritFactuur, ritFactuurStand };
};

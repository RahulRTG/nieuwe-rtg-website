/* Wat koper en verkoper elkaar over een factuur laten weten: klopt niet, klopt wel, is voldaan.
   Hier wordt nooit geboekt; crediteren en afboeken staan in ./factuur.js. */
'use strict';
module.exports = ({ deps, fout, nu, vind, aankoopVanOrg, aanZaak }) => {
  const { schoon, save, notifySupplier, facturatie } = deps;
  const aanVerkoper = (b, rij, title, body) => notifySupplier(b.verkoper(rij), { icon: 'rekening', title, body, alleenVoor: { staffId: null } });

  /* Het bedrijf zegt dat de factuur niet klopt; de verkoper crediteert of legt uit. */
  function bezwaar(org, body) {
    const g = aankoopVanOrg(org, body), z = g && g[1].zakelijk, reden = schoon(body.reden, 300);
    if (!z || !z.factuur) return fout(404, 'Deze factuur kennen we niet.');
    if (z.bezwaar) return z.bezwaar.status === 'open' ? { ok: true, herhaald: true } : fout(409, 'De verkoper heeft hier al op geantwoord. Neem contact op als u er samen niet uitkomt.');
    if (reden.length < 3) return fout(400, 'Schrijf kort wat er niet klopt; de verkoper leest dit.');
    z.bezwaar = { status: 'open', reden, at: nu() };
    save();
    aanVerkoper(g[0], g[1], 'Een factuur klopt niet volgens de klant', z.orgNaam + ' over factuur ' + z.factuur.nummer + ': ' + reden);
    return { ok: true };
  }
  function antwoord(verkoperCode, body) {
    const g = vind(body.soort, body.id), z = g && g[0].verkoper(g[1]) === verkoperCode && g[1].zakelijk, tekst = schoon(body.antwoord, 300);
    if (!z || !z.bezwaar) return fout(404, 'Hier ligt geen vraag van het bedrijf.');
    if (z.bezwaar.status !== 'open') return z.bezwaar.status === 'uitgelegd' ? { ok: true, herhaald: true } : fout(409, 'Hier is al op geantwoord.');
    if (tekst.length < 3) return fout(400, 'Schrijf kort waarom de factuur wel klopt; het bedrijf leest dit.');
    Object.assign(z.bezwaar, { status: 'uitgelegd', antwoord: tekst, besluitAt: nu() });
    save();
    aanZaak(z, 'Antwoord op uw vraag over factuur ' + z.factuur.nummer + ': ' + tekst);
    return { ok: true };
  }

  /* Het bedrijf meldt dat het betaald heeft; afboeken doet de verkoper. */
  function voldaan(org, body) {
    const g = aankoopVanOrg(org, body), z = g && g[1].zakelijk;
    if (!z || !z.factuur) return fout(404, 'Deze factuur kennen we niet.');
    if (!facturatie().koperMeldtVoldaan(z.factuur.id, org)) return { ok: true, herhaald: true };
    aanVerkoper(g[0], g[1], 'Factuur voldaan', z.orgNaam + ' meldt factuur ' + z.factuur.nummer + ' als voldaan. Staat het geld op uw rekening, zet de factuur dan bij Facturen op betaald.');
    return { ok: true };
  }

  return { bezwaar, antwoord, voldaan };
};

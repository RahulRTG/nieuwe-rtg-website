/* De handelsketen, deel "factuur": de twee stappen die aan de centrale factuur
   hangen. De leverancier factureert, en de koper meldt dat hij voldaan heeft. De
   andere stappen (../handelsketen.js) raken geen factuur aan. Afgesplitst omdat een
   productbestand niet over de 10 KB hoort (keuringsregel). */
'use strict';

module.exports = ({ facturatie, mag, meld, save, getal, nu, publiek }) => {
  /* ---------- de leverancier: factureren ---------- */
  function factureren(s, id, body) {
    const { h, fout } = mag(s, id, 'factureren');
    if (fout) return fout;
    /* De prijs uit de gunning is de afspraak. Een factuur die daarvan afwijkt is
       geen detail maar een andere afspraak, dus die weigeren we hier -- anders
       is "gegund voor 240" een schatting geworden en niemand die het merkt. */
    const bedrag = getal(body.bedrag, 1000000);
    if (Math.abs(bedrag - h.gegundAan.prijs) > 0.005)
      return { status: 409, error: 'Het gegunde bedrag is \u20ac ' + h.gegundAan.prijs.toFixed(2) +
        '. Wijkt de factuur af, dan hoort daar een nieuwe afspraak bij.' };

    /* De factuur gaat de CENTRALE facturatielaag in en krijgt daar zijn nummer.
       Eerst deed deze keten dat zelf, met een eigen reeks -- en dan bestaan er
       twee soorten facturen in huis die geen van beide de andere kennen
       (LAT-regel 4). Nu staat een handelsfactuur gewoon in het factuuroverzicht
       van beide zaken, met de aanvraagreferentie eraan. */
    const geboekt = facturatie && typeof facturatie.boek === 'function'
      ? facturatie.boek({
        soort: 'dienst', verkoperCode: s.code, verkoperNaam: s.name,
        koper: { supplierCode: h.koper.code, naam: h.koper.naam },
        totaal: bedrag, omschrijving: h.titel, ref: h.ref
      })
      : null;
    if (geboekt && geboekt.error) return { status: 409, error: geboekt.error };
    const f = geboekt && geboekt.factuur;
    if (!f || !f.nummer) return { status: 500, error: 'De factuur kon niet worden geboekt.' };
    h.factuur = { nummer: f.nummer, id: f.id || null, bedrag, at: nu() };
    h.status = 'gefactureerd';
    meld(h, h.koper.code, 'Factuur ontvangen', s.name + ': € ' + bedrag.toFixed(2) + ' (' + h.factuur.nummer + ')');
    save();
    return { handel: publiek(h, s) };
  }

  /* ---------- de koper: betalen ---------- */
  /* De centrale factuur krijgt de melding mee (../facturatie/koperopgave.js) en blijft
     openstaan: afboeken doet alleen de leverancier. Zonder die stap stond er bij beide
     zaken alleen "open", en maande de leverancier een koper die al voldaan had. */
  function betalen(s, id) {
    const { h, fout } = mag(s, id, 'betalen');
    if (fout) return fout;
    h.betaaldAt = nu();
    h.status = 'betaald';
    if (facturatie && typeof facturatie.koperMeldtVoldaan === 'function') facturatie.koperMeldtVoldaan(h.factuur.id, s.code);
    meld(h, h.gegundAan.code, 'Factuur voldaan', h.koper.naam + ' meldt ' + h.factuur.nummer +
      ' als voldaan. Staat het geld op uw rekening, zet de factuur dan bij Facturen op betaald.');
    save();
    return { handel: publiek(h, s) };
  }

  return { factureren, betalen };
};

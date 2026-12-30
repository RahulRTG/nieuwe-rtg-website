/* De handelsketen, deel "factuur": de twee stappen die aan de centrale factuur
   hangen. De leverancier factureert, en de koper meldt dat hij voldaan heeft. De
   andere stappen (../handelsketen.js) raken geen factuur aan. Afgesplitst omdat een
   productbestand niet over de 10 KB hoort (keuringsregel). */
'use strict';

module.exports = ({ facturatie, mag, magStap, meld, save, getal, nu, publiek, notifySupplier, sseToSupplier }) => {
  /* ---------- de leverancier: factureren ---------- */
  /* De factuur gaat de CENTRALE facturatielaag in en krijgt daar zijn nummer (LAT-regel 4);
     factuur en handelsverwijzing staan in dezelfde fysieke commit vast. */
  async function factureren(s, id, body, opties = {}) {
    if (!facturatie?.metCollecties) return { status: 503, error: 'De factuurcommit is niet beschikbaar.' };
    return facturatie.metCollecties({ handel: 'lijst' }, opties, (w, motor, naCommit) => {
    const huidig = w.suppliers.find(x => x.code === s.code);
    const h = w.handel.find(x => x.id === String(id || ''));
    if (!h || !huidig) return { status: 404, error: 'Deze aanvraag of zaak kennen we niet.' };
    const geweigerd = magStap(h, huidig, 'factureren'); if (geweigerd) return geweigerd;
    s = huidig;
    /* De prijs uit de gunning is de afspraak. Een factuur die daarvan afwijkt is
       geen detail maar een andere afspraak, dus die weigeren we hier -- anders
       is "gegund voor 240" een schatting geworden en niemand die het merkt. */
    const bedrag = getal(body.bedrag, 1000000);
    // een erkende afkeuring gaat van de afspraak af (./keuring.js)
    const afspraak = h.gegundAan.prijs - (h.keuring && h.keuring.status === 'erkend' ? h.keuring.bedrag : 0);
    if (Math.abs(bedrag - afspraak) > 0.005)
      return { status: 409, error: 'Het afgesproken bedrag is \u20ac ' + afspraak.toFixed(2) +
        '. Wijkt de factuur af, dan hoort daar een nieuwe afspraak bij.' };

    const r = motor.boekInBundel({ soort: 'dienst', verkoperCode: s.code, verkoperNaam: s.name,
      koper: { supplierCode: h.koper.code, naam: h.koper.naam },
      totaal: bedrag, omschrijving: h.titel, ref: h.ref });
    if (r.uit.error) return r.uit;
    const f = r.uit.factuur; naCommit(r.seinen);
    h.factuur = { nummer: f.nummer, id: f.id || null, bedrag, at: nu() };
    h.status = 'gefactureerd';
    h.log.push({ wat: 'Factuur ontvangen', wie: h.koper.code, at: nu() });
    naCommit(() => {
      notifySupplier?.(h.koper.code, { icon: 'logistiek', title: 'Factuur ontvangen',
        body: s.name + ': € ' + bedrag.toFixed(2) + ' (' + f.nummer + ')' });
      sseToSupplier?.(h.koper.code, 'sync', { scope: 'handel' });
    });
    return { handel: publiek(h, s) };
    });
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

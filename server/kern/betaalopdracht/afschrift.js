/* De betaalopdracht, deel "afschrift": wat de BANK zegt dat er van de rekening
   ging, naast wat RTG denkt te hebben verstuurd. De enige controle die niet
   afhangt van wat de rail zelf meldt, en de enige die een dubbele uitbetaling
   ziet die buiten RTG om ontstond.

   Dit deel LEEST ALLEEN. Het sluit niets en boekt niets terug: een bestand dat een
   mens uploadt is geen uitspraak van de bank zelf, en het besluit van de eigenaar
   van 24 september 2026 is dat zo'n regel met vier ogen wordt overgenomen
   (routes/kantoren/bank-afstemming.js). Elke regel `sluitbaar` draagt precies wat
   die weg nodig heeft.

   De regels komen uit de lezers van BankingOS (kern/bankingos/bankbestand.js):
   camt.053 en MT940, met saldocontrole. Hier staat dus geen tweede lezer. */
'use strict';

module.exports = (ctx) => {
  const { STATUS } = ctx;
  const plat = x => String(x || '').trim().toUpperCase();

  function vergelijkAfschrift(regels, { vanaf = null, tot = null } = {}) {
    const index = new Map(), rij = ctx.leesRij();
    const wijs = (sleutel, o) => { const k = plat(sleutel); if (k) index.set(k, index.has(k) && index.get(k) !== o ? null : o); };
    for (const o of rij) { wijs(o.id, o); wijs(o.ledgerRef, o); wijs(o.settlementRef, o); }

    const uit = { klopt: 0, sluitbaar: [], verschil: [], dubbel: [], retour: [], onbekend: [], ontbreekt: [] };
    // `bron` zegt van wie het bedrag op de regel komt: het afschrift, of de opdracht zelf
    const gezien = new Map();
    for (const r of regels || []) {
      const o = index.get(plat(r.ref)) || null;
      const kort = { bron: 'bankafschrift', ref: r.ref || '', centen: r.centen, valuta: String(r.valuta || '').toLowerCase(), datum: r.datum || null };
      if (!o) { if (r.centen < 0) uit.onbekend.push(kort); continue; }   // bijschrijvingen zijn niet van deze rij
      const basis = Object.assign({ id: o.id, status: o.status, verwacht: o.centen }, kort);
      if (r.centen > 0) { uit.retour.push(basis); continue; }
      gezien.set(o.id, (gezien.get(o.id) || 0) + 1);
      if (gezien.get(o.id) > 1 || o.status === STATUS.TERUGGEBOEKT) { uit.dubbel.push(basis); continue; }
      if (-r.centen !== o.centen || kort.valuta !== String(o.valuta || '').toLowerCase()) { uit.verschil.push(basis); continue; }
      if (o.status === STATUS.AFGEWIKKELD) uit.klopt++;
      else uit.sluitbaar.push(Object.assign({ uitspraak: 'uitgevoerd' }, basis, { providerRef: kort.ref, centen: o.centen }));
    }
    /* Afgewikkeld volgens RTG in deze periode, maar de bank laat er niets van zien.
       Alleen binnen de periode van het afschrift: daarbuiten zegt het niets. */
    if (vanaf && tot) {
      for (const o of rij) {
        if (o.status !== STATUS.AFGEWIKKELD || gezien.has(o.id) || !o.klaarAt) continue;
        const dag = new Date(o.klaarAt).toISOString().slice(0, 10);
        if (dag >= vanaf && dag <= tot) uit.ontbreekt.push({ id: o.id, bron: o.bron, centen: o.centen, valuta: o.valuta, datum: dag });
      }
    }
    const aandacht = uit.verschil.length + uit.dubbel.length + uit.retour.length + uit.onbekend.length + uit.ontbreekt.length;
    return Object.assign({ ok: true, regels: (regels || []).length, sluit: !aandacht && !uit.sluitbaar.length, aandacht }, uit);
  }
  return { vergelijkAfschrift };
};

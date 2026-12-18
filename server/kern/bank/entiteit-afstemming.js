'use strict';
// De bank bezit de toewijzingen op haar rekening. Facturatie blijft eigenaar
// van de betaalopgave; WorkOS geeft alleen die vers gelezen bron door.
module.exports = ({ lezen, save, inBundel, crypto, nu, opdrachten }) => {
  const hash = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const bronbeeld = require('./afstembron')({ opdrachten, hash });
  const fout = (error, status = 400) => ({ error, status });
  const vind = id => Object.values(lezen.rekeningen()).find(r => r.codenaam === 'entiteit:' + id);
  const historie = r => r.afstemmingen || [];
  const actief = r => {
    const hersteld = new Set(historie(r).filter(x => x.soort === 'ontkoppeling').map(x => x.correctieVan));
    return historie(r).filter(x => x.soort === 'koppeling' && !hersteld.has(x.id));
  };
  const bankbron = (id, r) => bronbeeld(lezen.grootboek().find(b => b.id === id && (b.van === r.iban || b.naar === r.iban)), r.iban, lezen.grootboek());
  function beeld({ entiteitId, factuurId, offset = 0, boekingId }) {
    const r = vind(entiteitId);
    if (!r) return { ok: true, beschikbaar: false, uitleg: 'Deze entiteit heeft geen RTG-rekening. Een betaalopgave blijft zonder rekeningbron onbevestigd.' };
    if (!Number.isSafeInteger(offset) || offset < 0) return fout('Ongeldige positie in het afschrift.');
    const alle = lezen.grootboek().filter(b => (b.van === r.iban || b.naar === r.iban) && (!boekingId || b.id === boekingId));
    const koppelingen = actief(r);
    const regels = alle.slice(offset, offset + 50).map(b => {
      const bron = bankbron(b.id, r), toegewezenMinor = koppelingen.filter(k => k.boekingId === b.id).reduce((n, k) => n + k.bedragMinor, 0);
      return { ...bron, toegewezenMinor, beschikbaarMinor: Math.max(0, b.centen - toegewezenMinor) };
    });
    return { ok: true, beschikbaar: true, iban: r.iban, aantal: alle.length, offset, regels,
      volgende: offset + regels.length < alle.length ? offset + regels.length : null,
      historie: historie(r).filter(k => k.factuurId === factuurId).map(k => ({ ...k,
        actief: koppelingen.some(x => x.id === k.id), bank: bankbron(k.boekingId, r) })),
      uitleg: 'Afstemming vergelijkt betaalopgaven met de RTG-rekening. Externe afschriftimport en een maandafsluiting staan hier los van.' };
  }
  function afstemmingVoorbeeld(b) {
    const r = vind(b.entiteitId);
    if (!r) return fout('Deze entiteit heeft geen RTG-rekening.', 409);
    if (!b.actor || !b.bron?.factuurId) return fout('Een bevoegde persoon en actuele factuurbron zijn verplicht.', 403);
    if (!['bank-koppel', 'bank-ontkoppel'].includes(b.soort)) return fout('Kies koppelen of ontkoppelen.');
    const reden = typeof b.reden === 'string' ? b.reden.trim() : '';
    if (!reden || reden.length > 500) return fout('Geef een toelichting van maximaal 500 tekens.');
    // Reserveer ook ruimte voor herstel van iedere bestaande koppeling.
    if (historie(r).length >= 20000 || (b.soort === 'bank-koppel' && historie(r).length + actief(r).length >= 20000))
      return fout('Het bewaarlimiet is bereikt. Archiveer gecontroleerd vóór nieuwe afstemmingen.', 429);
    let opgave = b.bron, boekingId = b.boekingId, correctieVan = null;
    if (b.soort === 'bank-ontkoppel') {
      const oud = actief(r).find(k => k.id === b.koppelingId && k.factuurId === b.bron.factuurId);
      if (!oud) return fout('Kies een actieve koppeling van deze factuur.', 409);
      opgave = { ...oud, bronVersie: oud.opgaveVersie }; boekingId = oud.boekingId; correctieVan = oud.id;
    } else {
      if (!b.bron.actueel || !b.bron.opgaveId || !b.bron.bronVersie || !['ontvangst', 'terugbetaling'].includes(b.bron.richting) ||
          !Number.isSafeInteger(b.bron.bedragMinor) || b.bron.bedragMinor < 1) return fout('Kies een actuele, niet herstelde betaalopgave.', 409);
      if (actief(r).some(k => k.factuurId === b.bron.factuurId && k.opgaveId === b.bron.opgaveId))
        return fout('Deze betaalopgave heeft al een actieve koppeling.', 409);
    }
    const bank = bankbron(boekingId, r);
    if (b.soort === 'bank-koppel') {
      if (!bank.geldig || bank.richting !== opgave.richting) return fout('De rekeningbron is niet bevestigd of heeft de verkeerde richting.', 409);
      const gebruikt = actief(r).filter(k => k.boekingId === boekingId).reduce((n, k) => n + k.bedragMinor, 0);
      if (gebruikt + opgave.bedragMinor > bank.bedragMinor) return fout('Deze rekeningmutatie heeft onvoldoende onverdeeld bedrag.', 409);
    }
    const plan = { soort: b.soort, factuurId: opgave.factuurId, opgaveId: opgave.opgaveId, richting: opgave.richting,
      bedragMinor: opgave.bedragMinor, opgaveVersie: opgave.bronVersie, boekingId, bankVersie: bank.bronVersie || null,
      correctieVan, actor: b.actor, reden };
    return { ok: true, plan, bank, bronVersie: hash({ iban: r.iban, bron: b.bron, plan, historie: historie(r) }),
      let: b.soort === 'bank-koppel' ? 'Bevestig alleen als tegenpartij, referentie en bedrag bij deze opgave horen. Er wordt geen geld verplaatst.' :
        'Ontkoppelen bewaart de eerdere toewijzing en maakt het gereserveerde bedrag vrij. De betaalopgave blijft bestaan.' };
  }
  function afstemmingBoek(b) {
    if (!inBundel?.({ duurzaam: true })) return fout('Afstemming vraagt duurzame opslag.', 503);
    const p = afstemmingVoorbeeld(b); if (p.error) return p;
    if (!Object.hasOwn(b, 'akkoord') || b.akkoord !== true || b.bronVersie !== p.bronVersie) return fout('Controleer en bevestig het actuele afstemmingsvoorbeeld.', 409);
    const r = vind(b.entiteitId);
    const regel = { ...p.plan, id: crypto.randomUUID(), soort: b.soort === 'bank-koppel' ? 'koppeling' : 'ontkoppeling', at: new Date(nu()).toISOString() };
    r.afstemmingen = [...historie(r), regel];
    if (typeof save.sleutels === 'function') save.sleutels(['bankRekeningen']); else save();
    return { ok: true, afstemming: regel };
  }
  return { entiteitAfstemmingBeeld: beeld, entiteitAfstemmingVoorbeeld: afstemmingVoorbeeld, entiteitAfstemmingInBundel: afstemmingBoek };
};

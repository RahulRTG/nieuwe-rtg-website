/* De bestaande opzeg-eigenaar, nu op exacte contractbinding. Betaalstart en
   opzegging delen de contract-/schemaverzameling; geen bestaande provider-
   opdracht, factuur of betalingsbewijs wordt door opzeggen gewist. */
'use strict';
const { maakContracten } = require('../commercie/contract');
const VORM = { contracten: 'lijst', aanmeldingen: 'lijst', lidmaatschapBetalingen: 'lijst', betaalWaarheid: 'kaart' };
const fout = (status, error) => ({ status, error });
module.exports = ({ db, save, nu, bewerkCollectie }) => {
  /* Het schema en het contract waar deze handeling over gaat, voor opzeggen en intrekken. */
  function doel(waarden, aanmeldingId, b, motor) {
    const rijen = waarden.lidmaatschapBetalingen.filter(r => r.aanmeldingId === aanmeldingId &&
      (!b.contractId || r.contractId === b.contractId));
    if (rijen.length !== 1) return fout(409, 'Kies de exacte overeenkomst; deze aanmelding heeft geen eenduidig betaalschema.');
    const rij = rijen[0], c = motor.vind(rij.contractId);
    if (!c || c.aanmeldingId !== aanmeldingId) return fout(404, 'De gekoppelde overeenkomst ontbreekt.');
    if (c.automatischAbonnement && !b.contractId) return fout(409, 'De exacte overeenkomst is vereist voor opzegging.');
    if (b.accountId != null) {
      const a = waarden.aanmeldingen.find(x => x.id === aanmeldingId && Number(x.accountId) === b.accountId);
      if (!a || c.accountId != null && c.accountId !== b.accountId) return fout(404, 'De eigen overeenkomst ontbreekt.');
    }
    return { rij, c };
  }
  /* DE OPZEGGING INTREKKEN. De termijnen die bij het opzeggen verdwenen, komen onveranderd
     terug; er wordt niets opnieuw gerekend. */
  function pasIntrekkingToe(waarden, aanmeldingId, b, motor) {
    const d = doel(waarden, aanmeldingId, b, motor);
    if (d.error) return d;
    const { rij, c } = d;
    if (c.status !== motor.STATUS.OPZEGGEND && c.opzeggingIngetrokken?.versie === b.versie) return { ok: true, herhaald: true };
    const error = b.controle(c, motor, waarden, rij);
    if (error) return fout(409, error);
    const r = motor.herroepOpzegging(c);
    if (r.error) return fout(409, r.error);
    c.opzeggingIngetrokken = { versie: b.versie, at: new Date(nu ? nu() : Date.now()).toISOString() };
    rij.termijnen = rij.termijnen.concat(rij.bijOpzegging).sort((x, y) => Date.parse(x.vervalt) - Date.parse(y.vervalt));
    delete rij.bijOpzegging;
    delete rij.gastBijOpzegging;
    return { ok: true };
  }
  function pasToe(waarden, aanmeldingId, b, motor) {
    const d = doel(waarden, aanmeldingId, b, motor);
    if (d.error) return d;
    const { rij, c } = d;
    if (!motor.LOPEND.has(c.status)) return fout(409, 'Deze overeenkomst loopt niet meer.');
    if (typeof b.controle === 'function') {
      const error = b.controle(c, motor);
      if (error) return fout(409, error);
    }
    if (!Array.isArray(rij.termijnen)) return fout(409, 'Het betaalschema vraagt controle.');
    if (c.status === motor.STATUS.OPZEGGEND) return { ok: true, alOpgezegd: true,
      contract: motor.publiek(c), eindigtOp: c.eindigtOp, vervallen: 0 };
    const r = motor.zegOp(c);
    if (r.error) return fout(400, r.error);
    const opdrachten = Object.values(waarden.betaalWaarheid || {}).filter(w => w?.context?.contractId === c.id);
    const gestart = t => t.status !== 'gepland' || t.betaalWaarheidId || t.invoiceId || t.setup || t.providerId || t.betaaldAt ||
      opdrachten.some(w => w.context?.invoiceId === t.invoiceId || w.context?.termijn === (t.nr ?? t.maand));
    const voor = rij.termijnen.length;
    const houdt = t => !Number.isFinite(Date.parse(t.vervalt)) ||
      Date.parse(t.vervalt) < Date.parse(c.eindigtOp) || gestart(t);
    rij.bijOpzegging = rij.termijnen.filter(t => !houdt(t));   // bewaard voor wie zich bedenkt
    rij.gastBijOpzegging = b.isGast === true;
    rij.termijnen = rij.termijnen.filter(houdt);
    return { ok: true, alOpgezegd: false, contract: motor.publiek(c), eindigtOp: c.eindigtOp,
      vervallen: voor - rij.termijnen.length };
  }
  const deur = (stap, wat = 'De opzegging') => function opzegstap(id, bevestiging = {}) {
    const aanmeldingId = String(id || ''), b = bevestiging || {};
    if (typeof bewerkCollectie === 'function') {
      try {
        const r = bewerkCollectie(VORM, waarden => {
          const lokaal = { data: waarden };
          return stap(waarden, aanmeldingId, b, maakContracten({ db: lokaal, save() {}, nu }));
        });
        return r && typeof r.then === 'function' ? r.catch(() => fout(503, wat + ' is niet bevestigd. Controleer de stand en herhaal dezelfde bevestiging.')) : r;
      } catch (_) { return fout(503, wat + ' is niet bevestigd. Controleer de stand en herhaal dezelfde bevestiging.'); }
    }
    // De oude interne seed-/legacy-opbouw heeft niet altijd een typed store.
    // Automatische overeenkomsten mogen nooit via die onbeschermde terugval.
    const kandidaten = (db.data.contracten || []).filter(c => c.aanmeldingId === aanmeldingId);
    if (kandidaten.some(c => c.automatischAbonnement)) return fout(503, 'De duurzame opzegroute is niet aangesloten.');
    const r = stap({ ...db.data, aanmeldingen: db.data.aanmeldingen || [],
      lidmaatschapBetalingen: db.data.lidmaatschapBetalingen || [] }, aanmeldingId, b,
    maakContracten({ db, save, nu }));
    if (r.ok) save();
    return r;
  };
  return { zegOpLidmaatschap: deur(pasToe), trekOpzeggingIn: deur(pasIntrekkingToe, 'De intrekking') };
};

/* Een selectie is een projectie van bestaande regels en betaalontvangsten.
   Deze laag boekt en bewaart niets. De centsom blijft bij horeca/verdeling;
   de claim vóór het wachten blijft de bestaande onbesliste gastintentie.
   Onverdeelde oude betalingen of een gewijzigde geldbasis vragen afstemming,
   nooit een achteraf bedachte toewijzing aan een gerecht. */
'use strict';

module.exports = ({ horeca, beleid }) => {
  const { berekenRegels } = require('../horeca/verdeling')({ horeca });
  const zelfdeBasis = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const idFout = regelId => typeof regelId !== 'string' || !regelId.trim() || regelId.length > 80
    ? { status: 400, code: 'selectie-ongeldig', error: 'Kies één geldige regel van deze rekening.' } : null;

  function lees(rek, regelId, bedrag) {
    const ongeldig = idFout(regelId);
    if (ongeldig) return ongeldig;
    const regel = (rek.regels || []).find(r => r.id === regelId);
    if (!regel) return { status: 409, code: 'selectie-onbekend', error: 'Die regel staat niet op deze rekening.' };
    const fout = (code, error) => ({ status: 409, code, error, openstaand: horeca.openstaand(rek) });
    const afstemmen = () => fout('selectie-afstemmen',
      'De eerdere betalingen of de rekening zijn gewijzigd. Stem de verdeling eerst af met de bediening.');
    if (regel.gecorrigeerd) return fout('selectie-gecorrigeerd', 'Deze regel is gecorrigeerd en hoeft niet betaald te worden.');
    const { basis, delen } = berekenRegels(rek);
    const ids = basis.regels.map(r => r.regelId);
    if (ids.some(id => idFout(id)) || new Set(ids).size !== ids.length ||
        basis.regels.some(r => !Number.isSafeInteger(r.centen) || r.centen < 0) ||
        delen.reduce((s, d) => s + d.centen, 0) !== basis.teBetalen ||
        !Array.isArray(rek.betalingen) || (rek.terugbetalingen || []).length) return afstemmen();
    const perRegel = new Map(delen.map(d => [d.regelId, d.centen])), ontvangen = new Map();
    for (const b of rek.betalingen) {
      if (!b || !perRegel.has(b.regelId) || !zelfdeBasis(b.selectieBasis, basis) ||
          b.regelTotaal !== perRegel.get(b.regelId) || !Number.isSafeInteger(b.centen) || b.centen <= 0)
        return afstemmen();
      ontvangen.set(b.regelId, (ontvangen.get(b.regelId) || 0) + b.centen);
      if (ontvangen.get(b.regelId) > b.regelTotaal) return afstemmen();
    }
    const totaal = perRegel.get(regelId) || 0, centen = totaal - (ontvangen.get(regelId) || 0);
    if (centen <= 0) return fout('selectie-voldaan', 'Deze regel staat al voldaan. Kies alleen wat nog openstaat.');
    if (bedrag != null && (!['number', 'string'].includes(typeof bedrag) ||
        !Number.isSafeInteger(Number(bedrag)) || Number(bedrag) !== centen))
      return fout('selectie-bedrag', 'Het bedrag past niet bij het actuele restant van deze regel. Bekijk de rekening opnieuw.');
    return { regelId, centen, totaal, basis };
  }

  // Een verzoek houdt zijn oorspronkelijke actor vast, maar leest na elk
  // wachten de huidige rekening, tafelsessie en beleidsrechten. De callback
  // komt van de bestaande routepoort, nooit uit de aanvraag van de gast.
  function bewaak(zaakcode, rek, deelnemer, toegang, gekozen) {
    const actor = deelnemer && { nr: deelnemer.nr, account: deelnemer.account,
      handle: deelnemer.handle, hash: deelnemer.hash };
    const geenToegang = () => ({ status: 403, code: 'gast-toegang-veranderd',
      error: 'Je tafeltoegang is gewijzigd. Vraag de bediening om deze betaling af te stemmen.' });
    const toegankelijk = () => {
      try {
        if ((gekozen || toegang !== undefined) && (typeof toegang !== 'function' || toegang() !== true)) return false;
        return horeca.Hlees(zaakcode, true).rekeningen[rek.id] === rek && !!actor &&
          (rek.deelnemers || []).includes(deelnemer) &&
          Object.keys(actor).every(k => actor[k] === deelnemer[k]);
      } catch (_) { return false; }
    };
    function controle({ selectie, regelId, bedrag, centen }) {
      if (!toegankelijk()) return geenToegang();
      if (rek.status !== 'open') return { status: 409, code: 'gesloten', error: 'Deze rekening is al ' + rek.status + '.' };
      const mag = beleid.magAfrekenen(zaakcode);
      if (!mag.mag) return { status: 403, code: mag.code, error: mag.uitleg };
      if (selectie) {
        const actueel = lees(rek, regelId, bedrag);
        if (actueel.error) return actueel;
        if (!zelfdeBasis(actueel.basis, selectie.basis) || actueel.centen !== selectie.centen)
          return { status: 409, code: 'selectie-gewijzigd', error: 'De rekening veranderde. Bekijk de verdeling opnieuw.' };
      }
      if (horeca.openstaand(rek) < centen) return { status: 409, code: 'rekening-veranderd', error: 'De rekening veranderde terwijl je betaalde.' };
      return null;
    }
    return { toegankelijk, geenToegang, controle };
  }

  return { idFout, lees, zelfdeBasis, bewaak };
};

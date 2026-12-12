/* Begrensde beelden van een taak en speler; antwoorden blijven in het interne dossier. */
'use strict';
module.exports = ({ publiekeDienst }) => {
  function publiekeStap(stap) {
    return stap ? {
      soort: stap.soort || 'keuze', vraag: stap.vraag,
      opties: Array.isArray(stap.opties) ? stap.opties.slice() : [],
      doel: stap.soort === 'software' ? stap.doel : undefined,
      schermNaam: stap.soort === 'software' ? stap.schermNaam : undefined,
      schermPad: stap.soort === 'software' ? stap.schermPad : undefined,
      velden: stap.soort === 'formulier' ? (stap.velden || []).map(v => ({
        id: v.id, label: v.label, type: v.type, verplicht: !!v.verplicht,
        min: v.min, max: v.max, placeholder: v.placeholder,
        opties: Array.isArray(v.opties) ? v.opties.slice() : undefined
      })) : undefined
    } : null;
  }

  function publiekeTaak(taak) {
    const huidig = taak.stappen[taak.stap] || null;
    return {
      id: taak.id, functieId: taak.functieId, functieNaam: taak.functieNaam,
      titel: taak.titel, briefing: taak.briefing, apparaat: taak.apparaat,
      spelvorm: taak.spelvorm, veiligheidsniveau: taak.veiligheidsniveau,
      omgeving: 'trainingskopie', status: taak.status, stap: taak.stap,
      stappen: taak.stappen.length, punten: taak.punten, huidig: publiekeStap(huidig),
      feedback: taak.feedback || '', dagdienst: !!taak.dagdienst,
      workflowId: taak.workflowId || null, afdeling: taak.afdeling || null, rol: taak.rol || null,
      economischEffect: taak.economischEffect ? Object.assign({}, taak.economischEffect) : null,
      dossier: taak.dossier ? Object.assign({}, taak.dossier) : null,
      gestart: taak.gestart, voltooid: taak.voltooid || null
    };
  }

  function publiekeSpeler(p) {
    const klaar = p.taken.filter(t => t.status === 'klaar');
    return {
      xp: p.xp, reputatie: p.reputatie, virtueelBudget: p.virtueelBudget,
      niveau: Math.max(1, Math.floor(p.xp / 600) + 1),
      voltooid: klaar.length,
      dienstenVoltooid: p.dienstenVoltooid || 0,
      kantoor: p.kantoor ? Object.assign({}, p.kantoor) : null,
      dienst: publiekeDienst(p.dienst),
      actieveTaak: p.taken.find(t => t.status === 'bezig') ? publiekeTaak(p.taken.find(t => t.status === 'bezig')) : null,
      recent: klaar.slice(0, 6).map(publiekeTaak)
    };
  }

  return { publiekeTaak, publiekeSpeler };
};

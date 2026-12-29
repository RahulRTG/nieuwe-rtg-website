/* De afzonderlijke leden- en boardroomingangen binden hun eigen actorcontext. Een ledenaanroep kan zichzelf geen boardroomrecht meegeven. */
'use strict';
module.exports = ({ controle, spelers, tekst }) => {
  function lidControleContext(key) {
    // wie nog nooit speelde heeft geen kantoor; kijken maakt geen speler aan
    const p = spelers()[tekst(key, 100)] || {};
    return {
      key: tekst(key, 100), boardroom: false,
      kantoorId: p.kantoor && p.kantoor.id || '',
      rol: p.kantoor && p.kantoor.rol || ''
    };
  }

  function boardroomControleContext(actor) {
    return { key: tekst(actor, 100) || 'boardroom', boardroom: true, kantoorId: '', rol: 'Boardroom-regisseur' };
  }

  const deuren = {
    controleOverzicht: (key, filters) => controle.overzicht(lidControleContext(key), filters),
    controleZet: (key, puntId, wijziging) => controle.zet(lidControleContext(key), puntId, wijziging),
    controleTaakMaak: (key, puntId, invoer) => controle.taakMaak(lidControleContext(key), puntId, invoer),
    controleTaakZet: (key, taakId, status, bewijs) => controle.taakZet(lidControleContext(key), taakId, status, bewijs),
    controleZelftest: (key, puntId) => controle.zelftest(lidControleContext(key), puntId),
    boardroomControleOverzicht: (actor, filters) => controle.overzicht(boardroomControleContext(actor), filters),
    boardroomControleZet: (actor, puntId, wijziging) => controle.zet(boardroomControleContext(actor), puntId, wijziging),
    boardroomControleTaakMaak: (actor, puntId, invoer) => controle.taakMaak(boardroomControleContext(actor), puntId, invoer),
    boardroomControleTaakZet: (actor, taakId, status, bewijs) => controle.taakZet(boardroomControleContext(actor), taakId, status, bewijs),
    boardroomControleZelftest: (actor, puntId) => controle.zelftest(boardroomControleContext(actor), puntId),
    boardroomControlePlanGaten: (actor, invoer) => controle.planGaten(boardroomControleContext(actor), invoer),
  };
  return { lidControleContext, boardroomControleContext, deuren };
};

/* Wijzigen en toewijzen binnen de trainingswereld. Elke schrijfweg raadpleegt de gedeelde rechtenpoort en schrijft via de eigen audit. */
'use strict';
module.exports = ({ actorContext, puntRuw, puntMetOverride, rechtenVoor, state, kantoorOpId, schoon, STATUSSEN, TESTSTATUSSEN, TAAKSTATUSSEN, nu, audit, save, publiekPunt, taakAantallen, rollenVoor, nieuwId, publiekTaak, zelfdeKantoor }) => {
  function zet(context, puntId, wijziging = {}) {
    const ctx = actorContext(context);
    const bron = puntRuw(puntId);
    if (!bron) return { status: 404, error: 'Dit codecontrolepunt bestaat niet meer in de actuele scan.' };
    let punt = puntMetOverride(bron);
    const rechten = rechtenVoor(ctx, punt);
    const wilHerindelen = wijziging.kantoorId !== undefined || wijziging.rol !== undefined;
    if (wilHerindelen && !rechten.magHerindelen) return { status: 403, error: 'Alleen de boardroom mag een codepunt naar een ander kantoor of rol verplaatsen.' };
    if (!wilHerindelen && !rechten.magWijzigen) return { status: 403, error: rechten.reden || 'Deze rol mag dit controlepunt niet wijzigen.' };
    const s = state();
    const o = Object.assign({}, s.overrides[bron.id] || {});
    const wijzigingen = [];
    if (wijziging.kantoorId !== undefined) {
      const kantoor = kantoorOpId(schoon(wijziging.kantoorId, 80));
      if (!kantoor) return { status: 400, error: 'Kies een kantoor uit de actuele RTG-kantoorstructuur.' };
      o.kantoorId = kantoor.id;
      if (wijziging.rol === undefined) o.rol = kantoor.naam + '-coördinator';
      wijzigingen.push('kantoor ' + kantoor.naam);
      punt = Object.assign({}, punt, { kantoor });
    }
    if (wijziging.rol !== undefined) {
      const rol = schoon(wijziging.rol, 100);
      if (!rol) return { status: 400, error: 'Een verantwoordelijke rol is verplicht.' };
      o.rol = rol;
      wijzigingen.push('rol ' + rol);
    }
    if (wijziging.aan !== undefined) {
      if (typeof wijziging.aan !== 'boolean') return { status: 400, error: 'De schakelstand moet aan of uit zijn.' };
      o.aan = wijziging.aan;
      if (!wijziging.aan) o.status = 'gestopt';
      else if (o.status === 'gestopt') o.status = 'operationeel';
      wijzigingen.push(wijziging.aan ? 'sandbox aan' : 'sandbox uit');
    }
    if (wijziging.status !== undefined) {
      const status = schoon(wijziging.status, 30);
      if (!STATUSSEN.includes(status)) return { status: 400, error: 'Onbekende controlestatus.' };
      o.status = status;
      if (status === 'gestopt') o.aan = false;
      wijzigingen.push('status ' + status);
    }
    if (wijziging.teststatus !== undefined) {
      const teststatus = schoon(wijziging.teststatus, 30);
      if (!TESTSTATUSSEN.includes(teststatus)) return { status: 400, error: 'Onbekende teststatus.' };
      o.teststatus = teststatus;
      o.laatsteCheck = nu();
      wijzigingen.push('test ' + teststatus);
    }
    if (!wijzigingen.length) return { status: 400, error: 'Geef een status-, schakel-, test- of rolwijziging door.' };
    o.bijgewerkt = nu();
    o.door = ctx.key;
    s.overrides[bron.id] = o;
    audit(ctx.key, 'controlepunt-gewijzigd', punt.naam + ' · ' + wijzigingen.join(' · '), bron.id, null);
    save();
    return { ok: true, punt: publiekPunt(ctx, bron, taakAantallen()), waarschuwing: 'Alleen de Magnaat-trainingsstand is gewijzigd; productie bleef ongewijzigd.' };
  }

  function taakMaak(context, puntId, invoer = {}) {
    const ctx = actorContext(context);
    const punt = puntMetOverride(puntRuw(puntId));
    if (!punt) return { status: 404, error: 'Dit codecontrolepunt bestaat niet.' };
    const rechten = rechtenVoor(ctx, punt);
    if (!rechten.magTakenMaken) return { status: 403, error: rechten.reden || 'Alleen de coördinator van dit kantoor kan taken maken.' };
    const prioriteit = ['laag', 'normaal', 'hoog', 'kritiek'].includes(invoer.prioriteit) ? invoer.prioriteit : 'normaal';
    const toegestaan = rollenVoor(punt.kantoor, punt.rol).concat('Iedereen');
    const toegewezenRol = schoon(invoer.toegewezenRol, 100) || punt.rol;
    if (!toegestaan.includes(toegewezenRol) && !ctx.boardroom) return { status: 400, error: 'Wijs de taak toe aan een rol uit dit kantoor.' };
    const taak = {
      id: nieuwId('ctl-taak'), puntId: punt.id,
      titel: schoon(invoer.titel, 160) || 'Controleer · ' + punt.naam,
      omschrijving: schoon(invoer.omschrijving, 500) || 'Voer een synthetische werking-, grens- en overdrachtstest uit. Leg bewijs vast zonder productiegegevens.',
      kantoorId: punt.kantoor.id, kantoorNaam: punt.kantoor.naam,
      toegewezenRol, prioriteit, status: 'open', bewijs: '',
      gemaaktDoor: ctx.key, gemaakt: nu(), bijgewerkt: nu(), afgerond: null
    };
    state().taken.unshift(taak);
    if (state().taken.length > 2000) state().taken.length = 2000;
    const o = state().overrides[punt.id] || {};
    o.teststatus = 'bezig'; o.bijgewerkt = nu();
    state().overrides[punt.id] = o;
    audit(ctx.key, 'testtaak-gemaakt', taak.titel + ' → ' + toegewezenRol, punt.id, taak.id);
    save();
    return { ok: true, taak: publiekTaak(taak) };
  }

  function taakZet(context, taakId, status, bewijs) {
    const ctx = actorContext(context);
    const taak = state().taken.find(t => t.id === schoon(taakId, 100));
    if (!taak) return { status: 404, error: 'Deze controletaak bestaat niet.' };
    const punt = puntMetOverride(puntRuw(taak.puntId));
    if (!punt) return { status: 409, error: 'Het gekoppelde codepunt staat niet meer in de scan.' };
    const eigenRol = taak.toegewezenRol === ctx.rol || taak.toegewezenRol === 'Iedereen';
    const mag = ctx.boardroom || (zelfdeKantoor(ctx, punt) && (ctx.niveau >= 2 || eigenRol));
    if (!mag) return { status: 403, error: 'Deze taak is niet aan uw kantoorrol toegewezen.' };
    status = schoon(status, 30);
    if (!TAAKSTATUSSEN.includes(status)) return { status: 400, error: 'Onbekende taakstatus.' };
    bewijs = schoon(bewijs, 600);
    if (status === 'klaar' && bewijs.length < 8) return { status: 400, error: 'Leg kort testbewijs vast voordat de taak wordt afgerond.' };
    taak.status = status;
    taak.bewijs = bewijs || taak.bewijs;
    taak.bijgewerkt = nu();
    taak.afgerond = status === 'klaar' ? nu() : null;
    const o = state().overrides[punt.id] || {};
    if (status === 'klaar') { o.teststatus = 'geslaagd'; o.laatsteCheck = nu(); }
    else if (status === 'geblokkeerd') { o.teststatus = 'mislukt'; o.laatsteCheck = nu(); o.status = 'aandacht'; }
    else o.teststatus = 'bezig';
    o.bijgewerkt = nu();
    state().overrides[punt.id] = o;
    audit(ctx.key, 'testtaak-' + status, taak.titel + (bewijs ? ' · ' + bewijs : ''), punt.id, taak.id);
    save();
    return { ok: true, taak: publiekTaak(taak), punt: publiekPunt(ctx, puntRuw(punt.id), taakAantallen()) };
  }

  return { zet, taakMaak, taakZet };
};

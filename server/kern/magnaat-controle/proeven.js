/* Statische zelfproeven en begrensde planning van dekkingsgaten. Deze laag heeft geen uitvoerrail naar productie. */
'use strict';
module.exports = ({ actorContext, puntRuw, puntMetOverride, rechtenVoor, state, graph, schoon, nu, audit, save, publiekPunt, taakAantallen, nieuwId, publiekTaak }) => {
  function zelftest(context, puntId) {
    const ctx = actorContext(context);
    const bron = puntRuw(puntId);
    const punt = puntMetOverride(bron);
    if (!punt) return { status: 404, error: 'Dit codecontrolepunt bestaat niet meer in de actuele scan.' };
    const rechten = rechtenVoor(ctx, punt);
    if (!rechten.magZien) return { status: 403, error: 'Dit codepunt hoort bij een andere kantoorruimte.' };
    if (!punt.aan) return { status: 423, error: 'Zet dit codepunt eerst aan voordat u de veilige zelftest uitvoert.' };
    if (!rechten.magUitvoeren) return { status: 403, error: rechten.reden || 'Deze kantoorrol mag de zelftest niet uitvoeren.' };

    const controles = [
      { naam: 'Registerkoppeling', geslaagd: !!(punt.id && punt.sleutel && punt.naam) },
      { naam: 'Kantoor en eigenaar', geslaagd: !!(punt.kantoor && punt.kantoor.id && punt.rol) }
    ];
    if (punt.soort === 'api') {
      controles.push(
        { naam: 'API-route', geslaagd: /^\/api\//.test(punt.route || '') },
        { naam: 'HTTP-methode', geslaagd: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(punt.methode) },
        { naam: 'Routebestand', geslaagd: /^server\/.*\.js$/.test(punt.bestand || '') }
      );
    } else if (punt.soort === 'scherm') {
      controles.push(
        { naam: 'App-route', geslaagd: /^\/apps\/.*\.html$/.test(punt.route || '') },
        { naam: 'Schermbestand', geslaagd: /^public\/apps\/.*\.html$/.test(punt.bestand || '') }
      );
    } else if (punt.soort === 'functie') {
      controles.push(
        { naam: 'Functievlag', geslaagd: !!punt.sleutel },
        { naam: 'Functieregister', geslaagd: punt.bestand === 'server/functies.js' }
      );
    } else if (punt.soort === 'werkproces') {
      controles.push(
        { naam: 'Procesfamilie', geslaagd: !!punt.familie },
        { naam: 'Procesroute', geslaagd: /^\/api\//.test(punt.route || '') }
      );
    }
    const geslaagd = controles.every(c => c.geslaagd);
    const s = state();
    const o = s.overrides[bron.id] || {};
    o.teststatus = geslaagd ? 'geslaagd' : 'mislukt';
    o.laatsteCheck = nu();
    o.bijgewerkt = o.laatsteCheck;
    o.laatsteTest = controles.map(c => ({ naam: c.naam, geslaagd: c.geslaagd }));
    if (!geslaagd && (!o.status || o.status === 'operationeel')) o.status = 'aandacht';
    s.overrides[bron.id] = o;
    audit(ctx.key, 'veilige-zelftest-' + (geslaagd ? 'geslaagd' : 'mislukt'), punt.naam + ' · ' + controles.filter(c => !c.geslaagd).map(c => c.naam).join(', '), punt.id, null);
    save();
    return {
      ok: true, geslaagd, controles,
      punt: publiekPunt(ctx, bron, taakAantallen()),
      bewijs: 'Statische route-, register- en eigenaarscontrole in de Magnaat-trainingsomgeving; productie is niet aangeroepen.'
    };
  }

  /* Maak na een codescan een begrensde, idempotente werkvoorraad van de meest
     concrete werkprocesgaten. Zo verdwijnt een nieuwe routefamilie niet in een
     cijfer; het juiste kantoor krijgt een taak. De taak blijft synthetisch en
     verleent geen enkele productiebevoegdheid. */
  function planGaten(context, invoer = {}) {
    const ctx = actorContext(context);
    if (!ctx.boardroom) return { status: 403, error: 'Alleen de boardroom zet platformbrede dekkingsgaten om in werkvoorraad.' };
    const limiet = Math.min(50, Math.max(1, Math.floor(Number(invoer.limiet) || 25)));
    const kantoorId = schoon(invoer.kantoorId, 80);
    const stand = state();
    const kandidaten = graph().controlepunten.filter(p => {
      const punt = puntMetOverride(p);
      return punt.soort === 'werkproces' && punt.dekking && !punt.dekking.volledig &&
        (!kantoorId || punt.kantoor.id === kantoorId);
    }).sort((a, b) => {
      const pa = puntMetOverride(a), pb = puntMetOverride(b);
      return pb.dekking.ontbreekt.length - pa.dekking.ontbreekt.length ||
        (pa.risico === 'rood' ? 0 : pa.risico === 'geel' ? 1 : 2) -
          (pb.risico === 'rood' ? 0 : pb.risico === 'geel' ? 1 : 2) ||
        pa.naam.localeCompare(pb.naam);
    });
    const gemaakt = [];
    for (const bron of kandidaten) {
      if (gemaakt.length >= limiet) break;
      if (stand.taken.some(t => t.puntId === bron.id && t.autoDekking && t.status !== 'klaar')) continue;
      const punt = puntMetOverride(bron);
      const taak = {
        id: nieuwId('ctl-taak'), puntId: punt.id,
        titel: 'Dekkingsgat · ' + punt.naam,
        omschrijving: 'Maak aantoonbaar: ' + punt.dekking.ontbreekt.join(', ') + '. Gebruik alleen synthetische dossiers en leg het bewijs vast.',
        kantoorId: punt.kantoor.id, kantoorNaam: punt.kantoor.naam,
        toegewezenRol: punt.rol, prioriteit: punt.risico === 'rood' ? 'kritiek' : 'hoog',
        status: 'open', bewijs: '', autoDekking: true,
        gemaaktDoor: ctx.key, gemaakt: nu(), bijgewerkt: nu(), afgerond: null
      };
      stand.taken.unshift(taak); gemaakt.push(taak);
      const o = stand.overrides[punt.id] || {};
      o.teststatus = 'bezig'; o.bijgewerkt = nu(); stand.overrides[punt.id] = o;
    }
    if (stand.taken.length > 2000) stand.taken.length = 2000;
    if (gemaakt.length) {
      audit(ctx.key, 'dekkingsplan-gemaakt', gemaakt.length + ' werkprocesgat(en) toegewezen aan de verantwoordelijke kantoren.', null, null);
      save();
    }
    return { ok: true, aangemaakt: gemaakt.length, bekeken: kandidaten.length,
      taken: gemaakt.map(publiekTaak), waarschuwing: 'Alle taken blijven in de Magnaat-trainingsomgeving.' };
  }

  return { zelftest, planGaten };
};

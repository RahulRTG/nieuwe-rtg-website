/* Klokgestuurde overgang van veiligheidswacht naar genade en alarm.
   Behoudt melding, mislukte alarmering en duurzame statusovergangen. */
'use strict';
module.exports = ({ lijst, meldAan, alarm, nu, sociaal, save }) => {
  /* De sweep: dit draait op de klok van de server en is de reden dat het
     werkt zonder telefoon. Idempotent met opzet: elke overgang kijkt eerst
     naar de huidige status, dus twee sweeps achter elkaar (of een tweede
     server die meedraait) laten hooguit een dubbele melding zien, nooit een
     dubbele toestand. */
  function sweep(nuMs) {
    const t = nuMs || Date.now();
    let veranderd = 0;
    for (const w of lijst()) {
      if (w.status === 'loopt' && new Date(w.deadline).getTime() <= t) {
        // trede 1: eerst jij, met genadetijd
        w.status = 'genade';
        w.genadeTot = new Date(t + (w.marge || 0) * 60000).toISOString();
        meldAan(w.handle, {
          title: w.soort === 'thuis' ? 'Ben je goed thuisgekomen?' : 'Tijd voor je check-in',
          body: w.marge > 0
            ? 'Je bent over tijd. Check in binnen ' + w.marge + ' minuten, anders waarschuw ik je kring.'
            : 'Je bent over tijd; ik waarschuw nu je kring.',
          scope: 'veiligheid', soort: 'genade', wachtId: w.id
        });
        veranderd++;
      }
      if (w.status === 'genade' && new Date(w.genadeTot).getTime() <= t) {
        // trede 2: de kring
        w.status = 'alarm';
        w.alarmAt = nu();
        const r = alarm.alarmSlaan({
          handle: w.handle,
          codenaam: sociaal.codenaamVan(w.handle) || w.codenaam,
          soort: w.soort,
          notitie: w.label
        });
        /* En als het TOCH misgaat (de kring is leeggelopen nadat de wacht
           begon): niet stil op 'alarm' zetten. De stand zegt dan wat er echt
           gebeurde, en het logboek ook -- anders staat er "alarm" terwijl er
           niemand is gewaarschuwd, en dat is een gerustheid die niet klopt. */
        if (r && r.id) w.alarmId = r.id;
        else if (r && r.error) {
          w.status = 'alarm-mislukt';
          w.alarmFout = String(r.error).slice(0, 140);
          console.error('[veiligheid] wacht van ' + w.handle + ' sloeg GEEN alarm: ' + r.error);
          try { meldAan(w.handle, { title: 'Je wacht kon niemand waarschuwen', body: 'De wacht liep af, maar je kring is leeg. Zet iemand in je kring.', icon: 'alarm' }); } catch (e) {}
        }
        veranderd++;
      }
    }
    if (veranderd) save();
    return veranderd;
  }

  return { sweep };
};

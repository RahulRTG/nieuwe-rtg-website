/* Procesfouten en alarmbezorging bezitten één opstartgrens. Deze eigenaar
   ontvangt alleen de logger en de bestaande stopspoeling-afhankelijkheden;
   domeinroutes en request-state horen hier niet thuis. */
'use strict';
module.exports = ({ log, save, flushBijAfsluiten, accounts, inBundel, env = process.env, proces = process }) => {
/* Fout-aggregatie zit ALTIJD aan in server/log.js (in-memory, zichtbaar op het
   techniekbord: ERR-01 + de storingslijst) -- dat dekt het groeperen en tonen.
   Daarbovenop kan optioneel EXTERNE bezorging via de eigen fout-melder
   (server/foutmelder.js): een dunne webhook-POST, aan te zetten met
   ERR_WEBHOOK_URL. Zonder blijft de eigen aggregatie gewoon draaien. */
/* ALTIJD MAKEN, OOK ZONDER WEBHOOK. Hier stond dit hele blok achter
   `if (env.ERR_WEBHOOK_URL)`, en dan bestond er zonder die variabele
   geen melder-object -- dus kon het techniekbord ook niet TONEN dat er geen
   externe alarmering is. Een ontbrekend alarm hoort zichtbaar te zijn, niet
   afwezig. Zonder url is de melder inert (actief:false) en zegt de zelfproef
   precies wat eraan ontbreekt. */
const foutmelder = (() => {
  try { return require('../foutmelder').maakFoutmelder({ url: env.ERR_WEBHOOK_URL || '' }); }
  catch (e) {
    log.warn('de fout-melder kon niet starten (' + (e && e.message) + ').');
    return { melden() {}, async zelfproef() { return { ok: false, reden: 'de fout-melder kon niet starten' }; },
      stand: () => ({ actief: false, geprobeerd: 0, bezorgd: 0, mislukt: 0, laatsteFout: 'niet gestart' }), actief: false };
  }
})();
if (foutmelder.actief) {
  log.onError((err, ctx) => foutmelder.melden(err, ctx));
  log.info('Fout-tracker: eigen webhook-melder actief.');
}

// Vangnet: een niet-afgevangen belofte-afwijzing (bijv. een externe AI- of
// vertaalaanroep die faalt) beeindigt in Node 22 standaard het proces. Voor een
// webserver is dat een crash-DoS: een enkel verzoek zou de actieve server
// kunnen platleggen. We loggen zo'n afwijzing en laten de server doordraaien;
// het verzoek dat hem veroorzaakte krijgt geen antwoord, maar de rest wel.
proces.on('unhandledRejection', reason => {
  log.uitzondering(reason instanceof Error ? reason : new Error(String(reason)), { bron: 'unhandledRejection' });
});
// Een niet-afgevangen synchrone uitzondering laat de staat mogelijk half klaar
// achter; we loggen hem mét stack en stoppen netjes, zodat de proces-manager
// (Docker/systemd) ons herstart in plaats van door te draaien op kapotte staat.
/* Vooraf geladen: een require IN de handler kan zelf falen (EMFILE) als de
   crash juist door uitgeputte bestandsdescriptors komt. */
const stopspoeling = require('./stopspoeling');
proces.on('uncaughtException', err => {
  log.uitzondering(err, { bron: 'uncaughtException', fataal: true });
  // dezelfde spoeling als SIGTERM, begrensd, altijd exitcode 1 (opzet/stopspoeling.js)
  stopspoeling.bijCrash({ save, flushBijAfsluiten, accounts, inBundel });
});

  return foutmelder;
};

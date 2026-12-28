/* De luidheid van eigenaarsherstel (EIGENAAR.md par. 5.3).
   De ceremonie beslist wat er gebeurt; hier staan alleen bord, log en mail.
   Geen quorumdelen, verifier of registratievenster naar een meldkanaal.
   Het begrensde journaal blijft in dezelfde collectie en wordt door de
   aanroeper opgeslagen, nooit met een zelfstandige tweede save. Hij geeft de
   stand `s` mee waarop hij zelf schrijft. */
'use strict';

module.exports = ({ log, beveiligVan, mailVan, eigenaarEmail, klok }) => {
  const beveilig = () => { try { return typeof beveiligVan === 'function' ? beveiligVan() : null; } catch (e) { return null; } };

  function waarschuw(code, niveau, zin) {
    if (log && log.warn) log.warn(code, { zin });
    const b = beveilig();
    if (b) b.meld(code, niveau, zin, { bron: 'eigenaarherstel' });
  }
  /* Een misgok na een misgok is dezelfde regel met een tel: anders duwt een
     vreemde met vijftig pogingen de regel "er is een herstel gestart" eruit. */
  function noteer(s, code) {
    const at = new Date(klok()).toISOString(), kop = s.log[0];
    if (kop && kop.code === code && code === 'eigenaarherstel-mislukt') return void Object.assign(kop, { at, aantal: (kop.aantal || 1) + 1 });
    s.log.unshift({ code, at });
    if (s.log.length > 50) s.log.length = 50;
  }
  function meld(s, code, niveau, zin) { waarschuw(code, niveau, zin); noteer(s, code); }

  function mailStart(klaarOp) {
    const mail = typeof mailVan === 'function' ? mailVan() : null;
    if (mail && mail.send) {
      try {
        mail.send(eigenaarEmail(), 'Herstel van uw RTG-eigenaarsaccount gestart',
          'Iemand is met een geldig herstelquorum een herstel van het eigenaarsaccount gestart.\n\n' +
          'Het wordt pas bruikbaar op ' + klaarOp + '.\n\n' +
          'Bent u dit niet zelf? Log in en breek het af met een van uw passkeys. Zolang u dat doet ' +
          'binnen de wachttijd, gebeurt er niets.');
      } catch (e) { /* de melding op het bord staat er sowieso */ }
    }
  }

  return { meld, waarschuw, noteer, mailStart };
};

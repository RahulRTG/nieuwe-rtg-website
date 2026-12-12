/* Synchrone intrekking van tenanttoegang via SCIM. Een herhaling bevestigt
   opnieuw de opslag, ook als de vorige schrijfpoging alleen in RAM is gelukt. */
'use strict';
module.exports = ({ haalTenant, ruimte, lidVanKey, sluit, nu, dag, handmatig, journaal, save, REDEN_SCIM }) => {
  /* ---------- intrekken ----------
     Draait SYNCHROON binnen het SCIM-verzoek, en dat is de hele belofte: als de
     IdP een 204 terugkrijgt, is de toegang in elke werkruimte van deze tenant
     al weg. Een wachtrij zou hier betekenen dat "uit dienst" een tijdvenster
     krijgt waarin iemand nog kan werken, en dat venster is bij een ontslag om
     dringende reden precies het probleem. */
  function deprovisioneer(org, rtgKey, reden) {
    const t = haalTenant(org);
    if (!t) return { ok: false, reden: 'geen tenant', geraakt: [] };
    const geraakt = [];
    let gevonden = 0;
    for (const code of t.werkruimtes) {
      const w = ruimte(code);
      if (!w) continue;
      const l = lidVanKey(w, rtgKey);
      if (!l) continue;
      gevonden++;
      /* Een retry na een gooiende save ziet de RAM-mutatie van de eerste
         poging al. `status === uit dienst` mag hem dan niet langs save laten
         glippen: pas de herhaalde schrijfactie maakt de eerdere 503
         herstelbaar. Een al handmatig gesloten lid houden we inhoudelijk met
         rust; alleen het opnieuw bevestigen van de opslag is hier nodig. */
      if (l.status === 'uit dienst' && !l.token && !(l.sessies || []).length) continue;
      l.status = 'uit dienst'; sluit(l);
      l.uitReden = reden || REDEN_SCIM; l.uitAt = nu(); l.laatsteDag = dag();
      l.rollen = handmatig(l);
      journaal(w, 'idp-deprovisioning', l.id, l.uitReden);
      geraakt.push({ werkruimte: code, lidId: l.id });
    }
    /* Ook als alles bij deze retry in RAM al dicht stond: de vorige save kan
       juist zijn mislukt. Niets schrijven zou de IdP nu een vals succes geven. */
    if (gevonden) save();
    return { ok: true, org: t.org, geraakt, bevestigd: gevonden };
  }

  return { deprovisioneer };
};

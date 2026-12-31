/* Mobility OS (deelmodule): DE VERVOERDER ZEGT EEN RIT AF. Naast ./dispatch-acties.js, dat
   een rit toewijst of overboekt; hier stopt hij, en de reiziger leest waarom. */
'use strict';

module.exports = ({ schoon, opdrachtMet, opdrachtBeeld, opdrachtNaar, logActivity, ritRoute }) => {
  /* De vervoerder zegt af. Zonder deze knop bleef een rit die hij niet kan rijden
     op zijn bord staan, met een reiziger die op de stoep wacht. */
  function dispatchZegAf(vervoerder, actor, body = {}) {
    const o = opdrachtMet(schoon(body.ref, 30));
    if (!o) return { status: 404, error: 'Opdracht niet gevonden.' };
    if (o.vervoerder !== vervoerder) return { status: 403, error: 'Deze opdracht hoort bij een andere vervoerder.' };
    if (o.status === 'geannuleerd') return { ok: true, herhaald: true, opdracht: opdrachtBeeld(o, true) };
    if (o.uitApp) return { status: 409, error: 'Weiger deze rit bij Ritten in uw zaak-app. Is hij betaald, dan krijgt het lid daar zijn geld terug.' };
    if (!['aangevraagd', 'geprijsd', 'aangeboden', 'geaccepteerd', 'onderweg', 'aangekomen', 'vervangend-voertuig'].includes(o.status))
      return { status: 409, error: 'Een rit die al rijdt of klaar is, zegt u niet meer af.' };
    const reden = schoon(body.reden, 200);
    if (!reden) return { status: 400, error: 'Schrijf op waarom u afzegt. De reiziger leest dit.' };
    const r = opdrachtNaar(o.ref, 'geannuleerd', 'vervoerder', { reden,
      bericht: 'De vervoerder zegt uw rit van ' + ritRoute(o) + ' af: ' + reden + '. U betaalt niets. U kunt de rit opnieuw aanvragen.' });
    if (r.error) return r;
    logActivity(vervoerder, actor, 'zegde rit ' + o.ref + ' af');
    return r;
  }

  return dispatchZegAf;
};

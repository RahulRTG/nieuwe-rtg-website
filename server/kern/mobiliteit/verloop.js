/* Mobility OS (deelmodule): EEN AANVRAAG WAAR NIEMAND OP KOMT, HOUDT OP.

   Een rit zonder chauffeur bleef voor altijd "wij zoeken een chauffeur". Het lid
   kon daar niets mee, en op het bord van de vervoerders bleef een rit staan die
   al uren niet meer nodig was.

   WANNEER. Een rit op een afgesproken tijd: een half uur na die tijd. Een rit voor
   nu: een half uur na de aanvraag, even lang als een onbetaalde aanvraag in de
   gewone rittenlijst (kern/lidacties/ritten.js). Een voertuig op aanvraag heeft
   een mens nodig en krijgt drie dagen; een rit die op akkoord wacht een dag. Dat
   laatste is geen stille goedkeuring: er gaat niets door, er houdt iets op.

   WIE NIET. Een rit uit de ledenapp volgt zijn eigen lijst (./appbrug.js): die
   verdwijnt alleen van het bord als hij na een half uur nog niet is betaald, want
   dan weigert ook de betaling (kern/lidacties/ritbetalen.js). Een telefoonboeking en een pendel zijn van de vervoerder of de planner zelf.

   Vanaf het moment zelf is hij niet meer toe te wijzen (ritVerlopen wordt overal
   uitgerekend); de vaste stand en het bericht komen met de onderhoudsronde. */
'use strict';
const { moment } = require('../tijdzone');
const WACHT = ['aangevraagd', 'geprijsd', 'aangeboden'];
const MIN = 60000, RUST = 30 * MIN, DAG = 24 * 60 * MIN;

/* Een vertrektijd zonder zone is een tijd van hier. */
function vertrekMs(tekst) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(String(tekst || ''));
  const t = m ? moment(m[1], Number(m[2]) * 60 + Number(m[3])).getTime() : Date.parse(String(tekst || ''));
  return Number.isFinite(t) ? t : null;
}
function verloopMoment(o) {
  if (!o || !WACHT.includes(o.status) || o.uitApp || ['dispatcher', 'pendelplanner'].includes(o.geboektDoor)) return null;
  const overgezet = (o.overgeboekt || []).slice(-1)[0];
  const begin = Date.parse((overgezet && overgezet.at) || o.gemaakt);
  if (!Number.isFinite(begin)) return null;
  const vertrek = vertrekMs(o.vertrekWens);
  const opAkkoord = o.goedkeuring && o.goedkeuring.status === 'wacht';
  const venster = opAkkoord ? DAG : (o.boeking && o.boeking !== 'direct' ? 3 * DAG : RUST);
  // nooit korter dan een half uur na de aanvraag, ook niet bij een tijd die al voorbij was
  return Math.max(begin + RUST, vertrek != null ? vertrek + RUST : begin + venster);
}

module.exports = (ctx) => {
  const { opslag, nu } = ctx;
  const nooitBetaald = o => {
    if (!o || !o.appRit || !WACHT.includes(o.status)) return false;
    const r = opslag.vreemd.appRitten().find(x => x.ref === o.appRit);
    return !!r && r.status === 'wacht-op-betaling' && Date.now() - Date.parse(r.at) > RUST;
  };
  const voorbij = o => { const t = verloopMoment(o); return t != null && Date.now() > t; };
  const ritVerlopen = o => voorbij(o) || nooitBetaald(o);
  const rijen = () => opslag.lees('mobOpdrachten').filter(voorbij);

  /* Voor de klok (server/opzet/start.js). Elke rit gaat langs de gewone weg naar
     een andere stand; een tweede ronde vindt hem niet meer. */
  function ritVerloopRonde() {
    const klaar = rijen();
    for (const o of klaar) {
      const opAkkoord = !!(o.goedkeuring && o.goedkeuring.status === 'wacht');
      const waar = ctx.ritRoute(o), zaak = o.vervoerder;
      o.verlopen = { at: nu(), reden: opAkkoord ? 'geen-akkoord' : 'geen-chauffeur' };
      ctx.opdrachtNaar(o.ref, 'geannuleerd', 'systeem', { reden: opAkkoord ? 'niet op tijd goedgekeurd' : 'geen chauffeur gevonden',
        bericht: opAkkoord
          ? 'Uw rit van ' + waar + ' is niet op tijd goedgekeurd en gaat niet door. U kunt hem opnieuw aanvragen.'
          : 'Wij vonden geen chauffeur voor uw rit van ' + waar + '. U betaalt niets. U kunt hem opnieuw aanvragen, of een andere tijd kiezen.' });
      if (zaak) ctx.vervoerderHoort(zaak, 'Rit vervallen', o.ref + ' (' + waar + ') is niet op tijd aangenomen en staat niet meer open.');
    }
    return { verlopen: klaar.length, kosten: ctx.ritKostenRonde() };
  }
  return { ritVerlopen, ritVerloopRonde, ritVerloopNodig: () => rijen().length > 0 || ctx.ritKostenNodig() };
};
module.exports.verloopMoment = verloopMoment;

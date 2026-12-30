/* EEN OPZEGGING INTREKKEN, DOOR HET LID ZELF (30 december 2026).

   Tot de einddatum loopt er nog een afspraak. Wie zich bedenkt, houdt precies die
   afspraak: hetzelfde bedrag, dezelfde termijnen, dezelfde opzegtermijn. Er wordt niets
   nieuws aangeboden en niets opnieuw geprijsd. Is dat niet zo, dan kan intrekken niet en
   staat hier waarom; de ledenbalie helpt dan verder.

   GEEN NIEUWE TOEGANG. De pas is tot de einddatum gewoon van het lid. Werd hij na het
   opzeggen gast, dan geeft intrekken hem geen pas terug: dat is toegang, en daarover beslist een mens.

   Het werk zelf doet ./betaalschema-opzeg.js, in dezelfde transactie als het opzeggen. */
'use strict';
const persoonlijk = c => !c.aanbod || c.aanbod.scope.soort === 'persoon';

/* Waarom deze opzegging niet terug kan, of null. `rij` is het betaalschema, `contracten`
   en `aanmeldingen` zijn de rijen waarin een andere lopende afspraak kan staan. */
function intrekbezwaar({ c, rij, accountId, contracten, aanmeldingen, motor, isGast, nu }) {
  if (!c || c.status !== motor.STATUS.OPZEGGEND) return 'Deze afspraak is niet opgezegd.';
  if (!(Date.parse(c.eindigtOp) > nu)) return 'De einddatum is voorbij. Intrekken kan niet meer.';
  const einde = motor.eindeVerbintenis(c);
  if (c.verlenging !== motor.VERLENGING.STILZWIJGEND && !c.automatischAbonnement && !(Date.parse(einde) > nu))
    return 'De afgesproken periode is voorbij. Voor een nieuwe periode hoort een nieuwe afspraak.';
  if (!rij || !Array.isArray(rij.bijOpzegging)) return 'Deze opzegging is van voor 30 december 2026. De ledenbalie kan hem terugzetten.';
  if (!persoonlijk(c)) return null;
  // Was de pas bij het opzeggen al gast, dan verandert intrekken daar niets aan.
  if (isGast(accountId) && !rij.gastBijOpzegging) return 'De pas is intussen een gastpas. Daarvoor is een nieuwe aanvraag nodig.';
  const mijn = new Set(aanmeldingen.filter(a => Number(a.accountId) === Number(accountId)).map(a => a.id));
  if (contracten.some(x => x.id !== c.id && persoonlijk(x) && mijn.has(x.aanmeldingId) && motor.LOPEND.has(x.status)))
    return 'Er loopt al een nieuwe afspraak. Die blijft gelden.';
  return null;
}

module.exports = ({ contracten, lezer, trekOpzeggingIn, accounts, isGast, naarGast, meldLid, meldKantoor, PASSEN, B, A, nu }) => {
  const { referentie } = require('./lidabonnement-opzeg');
  const { aanmeldingVan, contractVan, beeld, datum } = lezer;
  const klok = () => new Date(nu()).getTime();
  const eigen = (accountId, contractId) => {
    const a = aanmeldingVan(accountId, contractId), c = a && contractVan(a.id, contractId);
    return { a, c };
  };

  /* Voor het scherm, voor de knop: kan het, en wat loopt er dan door. Verandert niets. */
  function intrekVoorbeeld(accountId, c) {
    const rij = B().find(r => r.contractId === c.id && r.aanmeldingId === c.aanmeldingId);
    const reden = intrekbezwaar({ c, rij, accountId, contracten: contracten.rij(), aanmeldingen: A(), motor: contracten, isGast, nu: klok() });
    return reden ? { kan: false, reden } : { kan: true, tot: datum(c.eindigtOp), termijnenTerug: rij.bijOpzegging.length };
  }

  /* De bevestiging draagt dezelfde referentie als het voorbeeld. Een tweede druk vindt een
     afspraak die weer loopt en zegt dat, zonder een tweede bericht. */
  function trekInZelf(accountId, bevestiging) {
    const b = bevestiging || {}, { a, c } = eigen(accountId, b.contractId);
    if (!b.contractId || !b.opzegVersie || !a || !c)
      return { status: 409, error: 'De eigen afspraak ontbreekt of is gewijzigd. Bekijk je lidmaatschap opnieuw.' };
    const klaar = (herhaald) => { const na = contractVan(a.id, c.id);
      return { ok: true, ...(herhaald ? { alIngetrokken: true } : {}), abonnement: na ? beeld(a, na) : null }; };
    const alGedaan = x => x.opzeggingIngetrokken && x.opzeggingIngetrokken.versie === b.opzegVersie && x.status !== contracten.STATUS.OPZEGGEND;
    if (alGedaan(c)) return klaar(true);
    const uit = trekOpzeggingIn(a.id, { contractId: c.id, accountId: Number(accountId), versie: b.opzegVersie,
      controle: (nuC, motor, waarden, rij) => {
        if (nuC.status === motor.STATUS.OPZEGGEND && referentie(nuC, datum(nuC.eindigtOp)).opzegVersie !== b.opzegVersie)
          return 'De afspraak is gewijzigd. Bekijk je lidmaatschap opnieuw.';
        return intrekbezwaar({ c: nuC, rij, accountId, contracten: waarden.contracten, aanmeldingen: waarden.aanmeldingen,
          motor, isGast, nu: klok() });
      } });
    const af = r => {
      if (r.error) return r;
      if (!r.herhaald) naIntrekken(accountId, contractVan(a.id, c.id) || c);
      return klaar(r.herhaald);
    };
    return uit && typeof uit.then === 'function' ? uit.then(af) : af(uit);
  }

  /* Beide partijen horen het, elk een keer en opgeslagen. Het kantoor leest de codenaam. */
  function naIntrekken(accountId, c) {
    naarGast.opzeggingVervalt(accountId, c.id);
    require('./naargast-bericht')({ meldLid, PASSEN, datum }).ingetrokken(accountId, c);
    const u = accounts.getUserById(Number(accountId)) || {};
    meldKantoor({ icon: 'pas', title: 'Opzegging ingetrokken', body: (u.codename || 'Een lid') + ' heeft de opzegging van de ' +
      ((PASSEN[c.pas] || {}).naam || 'pas') + ' ingetrokken. De afspraak loopt door zoals hij was.' });
  }

  return { intrekVoorbeeld, trekInZelf };
};
module.exports.intrekbezwaar = intrekbezwaar;

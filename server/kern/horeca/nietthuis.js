/* Horeca (kern): DE MISLUKTE LEVERING -- er deed niemand open.

   "Niet thuis" was een keuze in het afleverbewijs en verder niets: de bestelling
   bleef onderweg of heette bezorgd, en niemand hoefde iets te beslissen. Nu is
   het een eigen stand met precies twee uitgangen, en de ZAAK kiest:

     opnieuw   de tas gaat terug naar de zaak en staat weer klaar; wie rijdt,
               neemt haar opnieuw aan en vinkt haar opnieuw af
     retour    de bezorging stopt. Over het geld beslist een manager: terug langs
               de bestaande terugstorting (supplier/refund), of niet, met een
               reden die de gast leest

   Een aangenomen rit die niet is vertrokken, kan de bezorger teruggeven. De tas
   blijft ingepakt; alleen zijn naam en zijn vinkje gaan eraf.

   Het bezorgpunt blijft staan zolang er nog gereden kan worden en gaat weg zodra
   de bezorging stopt (NAVIGATIE.md N20). */
'use strict';

const NIET_THUIS = 'niet thuis';
const HERINNER_NA = 24 * 3600000;
const nee = (error, code) => ({ status: 409, error, code });

module.exports = ({ nu, nuMs }) => {
  const isEigenRit = (o, actor) => !!actor.manager || !o.bezorger || !o.bezorger.staffId || o.bezorger.staffId === (actor.staffId || null);

  function meldNietThuis(o, actor, notitie) {
    if (o.levering !== 'bezorgen') return nee('Dit is geen bezorging.', 'geen-bezorging');
    if (o.status === NIET_THUIS) return { ok: true, herhaald: true };
    if (o.status !== 'onderweg') return nee('Niemand thuis kan pas als de levering onderweg is.', 'niet-onderweg');
    if (!isEigenRit(o, actor)) return { status: 403, error: 'Deze rit staat op naam van een collega.' };
    o.status = NIET_THUIS; delete o.etaMin;
    (o.nietThuis = Array.isArray(o.nietThuis) ? o.nietThuis : []).push({ at: nu(), door: actor.name, notitie: notitie || null });
    return { ok: true };
  }

  function besluitNietThuis(o, actor, besluit, reden) {
    const laatste = (o.nietThuis || [])[(o.nietThuis || []).length - 1];
    if (laatste && laatste.besluit && o.status !== NIET_THUIS) return { ok: true, herhaald: true };
    if (o.status !== NIET_THUIS) return nee('Bij deze levering is niets te beslissen.', 'niets-te-beslissen');
    if (besluit === 'opnieuw') { o.status = 'klaar'; delete o.bezorger; delete o.pakcheck; }
    else if (besluit === 'retour') {
      if (!reden) return { status: 400, error: 'Waarom krijgt de gast zijn geld niet terug? Dat leest de gast.' };
      o.status = 'retour'; o.finishedAt = nu(); if (o.geo) o.geo = null;
    } else return { status: 400, error: 'Kies: opnieuw bezorgen of terug naar de zaak.' };
    Object.assign(laatste, { besluit, reden: reden || null, beslistAt: nu(), beslistDoor: actor.name });
    return { ok: true };
  }

  function geefRitTerug(o, actor) {
    if (!o.bezorger) return { ok: true, herhaald: true };
    if (!['nieuw', 'in bereiding', 'klaar'].includes(o.status))
      return nee(o.status === 'onderweg' ? 'U bent al vertrokken. Is er niemand thuis, kies dan "Niemand thuis".' : 'Deze rit is al afgerond.', 'al-vertrokken');
    if (!isEigenRit(o, actor)) return { status: 403, error: 'Deze rit staat op naam van een collega.' };
    delete o.bezorger; delete o.pakcheck;
    return { ok: true };
  }

  /* Wie leest, ziet ook wat blijft liggen: na een dag hoort de zaak het nog een keer. */
  function wachtTeLang(o) {
    const l = o.status === NIET_THUIS && (o.nietThuis || [])[(o.nietThuis || []).length - 1];
    if (!l || l.herinnerdAt || nuMs() - (Date.parse(l.at) || nuMs()) < HERINNER_NA) return false;
    l.herinnerdAt = nu();
    return true;
  }

  return { NIET_THUIS, meldNietThuis, besluitNietThuis, geefRitTerug, wachtTeLang };
};

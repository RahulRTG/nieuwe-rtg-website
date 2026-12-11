/* De ene toelatingscatalogus voor bedrijven. Een KVK-inschrijving is de vaste
   ondergrens; gereguleerde activiteiten krijgen daar hun eigen openbare bron
   bij. De uitkomst is nooit "RTG heeft een vergunning afgegeven": RTG legt
   alleen vast wat in het bevoegde register of bij de bevoegde instantie is
   gecontroleerd. */
'use strict';

const { nu: klokNu } = require('../lib/klok');
const { BRONNEN, BEWIJS_EISEN, eisenVoor, specifiekeIds, vlaggenUit } = require('./bedrijfscontrole-catalogus');

function startControle({ genre, data, kvkNummer, vestigingsnummer, registratieReferentie, extraEisen, bewijzen, at }) {
  const refs = bewijzen && typeof bewijzen === 'object' ? bewijzen : {};
  const defs = eisenVoor(genre, data).concat(Array.isArray(extraEisen) ? extraEisen : [])
    .filter((e, i, alle) => alle.findIndex(x => x.id === e.id) === i);
  return {
    versie: 2,
    status: 'controle_nodig',
    vlaggen: vlaggenUit(data),
    eisen: defs.map(def => ({
      ...def, verplicht: true, status: 'open',
      referentie: ['kvk', 'handelsregister'].includes(def.id) ?
        (registratieReferentie || kvkNummer + ' / ' + vestigingsnummer) :
        (def.aanvrager ? String(refs[def.id] || '').trim().slice(0, 120) : null),
      gecontroleerd: null
    })),
    historie: [],
    gestartAt: at
  };
}

function eisKlaar(eis, nu) {
  if (!eis) return false;
  if (eis.status === 'niet_van_toepassing' && eis.magNietVanToepassing) return true;
  if (eis.status !== 'geverifieerd' || !eis.gecontroleerd) return false;
  if (eis.gecontroleerd.geldigTot && Date.parse(eis.gecontroleerd.geldigTot) < nu) return false;
  return true;
}

function herbereken(toelating, nu) {
  if (!toelating || !Array.isArray(toelating.eisen)) return { status: 'controle_nodig', open: ['oude-aanvraag'] };
  const tijd = nu == null ? klokNu() : nu;
  const open = toelating.eisen.filter(e => e.verplicht && !eisKlaar(e, tijd)).map(e => e.id);
  toelating.status = open.length ? 'controle_nodig' : 'klaar_voor_besluit';
  return { status: toelating.status, open };
}

function controleer(toelating, data, door, at) {
  if (!toelating || !Array.isArray(toelating.eisen)) return { status: 409, error: 'Deze oude aanvraag heeft geen toelatingsdossier. Laat het bedrijf opnieuw aanvragen.' };
  const eis = toelating.eisen.find(e => e.id === String((data || {}).onderdeel || ''));
  if (!eis) return { status: 400, error: 'Onbekend controleonderdeel.' };
  const uitkomst = String(data.uitkomst || '');
  if (!['geverifieerd', 'niet_van_toepassing', 'afgekeurd'].includes(uitkomst)) return { status: 400, error: 'Kies geverifieerd, niet van toepassing of afgekeurd.' };
  if (uitkomst === 'niet_van_toepassing' && !eis.magNietVanToepassing) return { status: 409, error: 'Dit verplichte registerbewijs kan niet als niet van toepassing worden afgevinkt.' };
  const referentie = String(data.referentie || '').trim().slice(0, 180);
  if (referentie.length < 3) return { status: 400, error: 'Leg de geraadpleegde bron, het nummer of de reden vast.' };
  const geldigTot = String(data.geldigTot || '').trim().slice(0, 10) || null;
  if (geldigTot && !/^\d{4}-\d{2}-\d{2}$/.test(geldigTot)) return { status: 400, error: 'Gebruik voor geldig tot JJJJ-MM-DD.' };
  eis.status = uitkomst;
  eis.gecontroleerd = { door, at, referentie, geldigTot };
  toelating.historie = (toelating.historie || []).concat({ onderdeel: eis.id, uitkomst, door, at, referentie }).slice(-100);
  const stand = herbereken(toelating, Date.parse(at));
  return { ok: true, toelating, open: stand.open };
}

function magGoedkeuren(aanvraag, nu) {
  if (!aanvraag || !aanvraag.businessPass || !aanvraag.businessPass.key)
    return { ok: false, error: 'De aanvraag heeft geen Business Pass-bewijs.' };
  const stand = herbereken(aanvraag.toelating, nu == null ? klokNu() : nu);
  if (stand.open.length) return { ok: false, open: stand.open,
    error: 'Goedkeuren is geblokkeerd: rond eerst alle officiële en interne controles af (' + stand.open.join(', ') + ').' };
  return { ok: true };
}

module.exports = { BRONNEN, BEWIJS_EISEN, eisenVoor, specifiekeIds, vlaggenUit,
  startControle, herbereken, controleer, magGoedkeuren };

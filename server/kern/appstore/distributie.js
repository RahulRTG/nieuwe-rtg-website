'use strict';

/* Appgebonden toegang, geen leden- of organisatieregister. De bestaande
   uitgeverspoort bepaalt wie mag uitnodigen; het lid aanvaardt zelf. Dit
   entitlement geeft nooit een brugmachtiging of een installatie. */
const crypto = require('crypto');
const { vindOpHash } = require('../bearercode');
const maakJournaal = require('./journaal');
const digest = v => crypto.createHash('sha256').update(String(v)).digest('hex');
const nee = () => ({ status: 404, error: 'Deze app is niet beschikbaar.' });
function maakDistributie({ S, app, versie, uitgever, nu, norm, bewerkCollectie, store, bus, log }) {
  /* Claim en journaal worden samen bevestigd op de actuele database onder het
     collectieslot. Zonder bevestigende opslag geeft deze credentialdeur niets uit. */
  const gereed = typeof bewerkCollectie === 'function' &&
    (['sqlite', 'postgres'].includes(store) || (store === 'ontwikkeling' && process.env.NODE_ENV !== 'production'));
  const { publiceer } = maakJournaal({ S, nu, norm, bus, log });
  function bewerk(sleutel, fn) {
    if (!gereed) return { status: 503, error: 'App-uitnodigingen vragen een bevestigende collectietransactie.' };
    let berichten = [];
    const resultaat = bewerkCollectie({ appstore: 'kaart' }, ({ appstore: s }) => {
      berichten = [];
      const a = s.apps && Object.hasOwn(s.apps, String(sleutel)) ? s.apps[sleutel] : null;
      if (!a) return nee();
      const { boek } = maakJournaal({ S: () => s, nu, norm });
      return fn(a, (...args) => { berichten.push(args); return boek(...args); });
    });
    const bevestigd = uit => { for (const args of berichten) publiceer(...args); return uit; };
    return resultaat && typeof resultaat.then === 'function' ? resultaat.then(bevestigd) : bevestigd(resultaat);
  }
  const stand = a => {
    const v = a && (a.live ? versie(a.live) : Object.values(S().versies).reverse().find(x => x.sleutel === a.sleutel));
    return v ? (v.manifest.publicatie || 'openbaar') : 'prive';
  };
  const eigenaar = (a, org) => a && a.org === norm(org);
  function bewijs(key, sleutel) {
    const a = app(sleutel);
    if (!key || !a) return null;
    if (a.makerKey === key) return 'maker';
    const r = (a.toegang || []).find(r => r.key === key && !r.ingetrokken && Date.parse(r.tot) > Date.parse(nu()));
    return r ? r.id : null;
  }
  function mag(key, sleutel) {
    const a = app(sleutel);
    const u = a && uitgever(a.org);
    if (!a) return false;
    if (stand(a) === 'openbaar') return true;
    if (!u || u.status !== 'toegelaten') return false;
    return !!bewijs(key, sleutel);
  }
  function overzicht(org, sleutel) {
    const a = app(sleutel);
    if (!eigenaar(a, org)) return nee();
    return { status: 200, publicatie: stand(a), rechten: (a.toegang || []).map(r => ({
      id: r.id, label: r.label, tot: r.tot, aanvaard: !!r.key,
      actief: !r.ingetrokken && Date.parse(r.tot) > Date.parse(nu()) })) };
  }
  function nodigUit(org, sleutel, label, dagen = 30) {
    return bewerk(sleutel, (a, boek) => {
      if (!eigenaar(a, org)) return nee();
      if (!Number.isInteger(dagen) || dagen < 1 || dagen > 365) return { status: 400, error: 'Kies 1 tot 365 dagen toegang.' };
      if ((a.toegang || []).filter(r => !r.ingetrokken && Date.parse(r.tot) > Date.parse(nu())).length >= 100)
        return { status: 409, error: 'Er zijn al honderd actieve uitnodigingen. Trek eerst oude toegang in.' };
      if ((a.toegang || []).length >= 1000) return { status: 409, error: 'Dit project heeft duizend uitnodigingen. Vraag RTG om beheer van de toegangshistorie.' };
      const code = crypto.randomBytes(24).toString('hex');
      const r = { id: crypto.randomBytes(12).toString('hex'), label: String(label || 'Genodigde').trim().slice(0, 60),
        codeHash: digest(code), key: null, at: nu(), tot: new Date(Date.parse(nu()) + dagen * 86400000).toISOString() };
      (a.toegang || (a.toegang = [])).push(r);
      boek('app-uitnodiging', sleutel, norm(org), { recht: r.id });
      return { status: 200, ok: true, code, id: r.id, tot: r.tot };
    });
  }
  function aanvaardUitnodiging(key, sleutel, code) {
    if (!key || typeof code !== 'string' || !/^[a-f0-9]{48}$/.test(code)) return nee();
    return bewerk(sleutel, (a, boek) => {
      const hash = digest(code);
      const r = vindOpHash(crypto, a.toegang || [], hash, 'codeHash');
      if (!r || r.ingetrokken || !(Date.parse(r.tot) > Date.parse(nu())) || (r.key && r.key !== key)) return nee();
      if (!r.key) { r.key = key; boek('app-uitnodiging-aanvaard', sleutel, null, { recht: r.id }); }
      return { status: 200, ok: true, sleutel, tot: r.tot, let: 'Toegang aanvaard. Kies in de Store zelf of je de app installeert en wat je haar geeft.' };
    });
  }
  function intrekken(org, sleutel, id) {
    return bewerk(sleutel, (a, boek) => {
      if (!eigenaar(a, org)) return nee();
      const r = (a.toegang || []).find(x => x.id === id);
      if (!r) return nee();
      if (!r.ingetrokken) { r.ingetrokken = nu(); boek('app-toegang-ingetrokken', sleutel, norm(org), { recht: r.id }); }
      return { status: 200, ok: true };
    });
  }
  return { stand, mag, bewijs, overzicht, nodigUit, aanvaard: aanvaardUitnodiging, intrekken };
}
module.exports = { maakDistributie };

/* E2E sociale naamdeling, onderdeel van de bestaande naamlaag. Deze eigenaar
   ziet uitsluitend envelopes. Iedere overdracht gebruikt actuele collecties
   onder hetzelfde slot als toestemming en toestelintrekking. Een leesrecht
   wordt beslist bij de transactie; reeds uitgeleverde bytes zijn niet terug te
   halen. Geen impliciete toestemming door een vriendschap of een herstelcode. */
'use strict';
const { randomUUID } = require('node:crypto');
const { contextGeldig } = require('./consent');
const { overdracht } = require('./sociaal/toelating');
const { idVan } = require('./identiteit/toestelsleutels');
const klok = require('../lib/klok');
const SLOT = { naamDelen: 'kaart', connections: 'lijst', blocks: 'lijst',
  connectionBlocks: 'kaart', toestelregister: 'kaart' };
const MAX = 500, DUUR = 30 * 24 * 3600000, VOORBEREIDING = 5 * 60000;
const fout = () => ({ status: 403, error: 'Deze naamdeling is niet toegestaan of niet meer beschikbaar.' });
const bevoegd = c => !!c && contextGeldig(c);
const nu = () => klok.datum().getTime();
const eigen = (o, k) => Object.hasOwn(o, k) ? o[k] : null;
function bytes(s, min, max = min) {
  if (typeof s !== 'string' || s.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(s)) return false;
  const b = Buffer.from(s, 'base64url');
  return b.length >= min && b.length <= max && b.toString('base64url') === s;
}
function envelopVan(e) {
  if (!e || e.versie !== 1 || Object.keys(e).sort().join() !== 'ciphertext,iv,salt,versie' ||
    !bytes(e.salt, 32) || !bytes(e.iv, 12) || !bytes(e.ciphertext, 17, 416)) return null;
  return { versie: 1, salt: e.salt, iv: e.iv, ciphertext: e.ciphertext };
}
module.exports = ({ db, bewerkCollectie }) => {
  const opslag = require('./eigencollectie')({ db, domein: 'kern/naamlaag', bezit: { naamDelen: 'kaart' } });
  function toestel(s, key, id) {
    const t = eigen(s.toestelregister, key + '|' + id);
    return t && t.lidKey === key && t.toestelId === id && !t.ingetrokkenOp && t.naamJwk ? t : null;
  }
  function relatie(s, a, b) {
    if (!overdracht(s, a, b)) return null;
    return s.connections.find(c => (c.a === a && c.b === b) || (c.a === b && c.b === a));
  }
  function geldig(s, r) {
    const c = relatie(s, r.van, r.naar), t = toestel(s, r.van, r.afzenderToestel);
    return r.status === 'actief' && r.tot > nu() && c && c.naamRelatieId === r.relatie &&
      t && idVan(t.naamJwk) === idVan(r.afzenderSleutel);
  }
  const doelpoort = require('./identiteit/doelpoort').maakDoelpoort({ naamdeling: {
    toegestaan: (key, c) => !!c && c.r.van === key && geldig(c.s, c.r)
  } });
  function voer(context, fn) {
    if (!bevoegd(context) || typeof bewerkCollectie !== 'function') return fout();
    return bewerkCollectie(SLOT, s => bevoegd(context) ? fn(s) : fout(), { duurzaam: true });
  }
  const kader = (r, id) => ({ id: r.id, van: r.van, naar: r.naar, toestel: id, tot: new Date(r.tot).toISOString() });
  const verlopen = (r, t) => r.tot <= t || (r.status === 'klaarzetten' && r.voorTot <= t);
  function wisVerlopen(bak) {
    const t = nu(); let verwijderd = 0;
    for (const [id, r] of Object.entries(bak)) if (verlopen(r, t)) { delete bak[id]; verwijderd++; }
    return verwijderd;
  }
  // Onderhoud gebruikt dezelfde collectiegrens als delen en intrekken. Geen
  // lokale snapshot terugschrijven over een nieuwere PostgreSQL-stand.
  // Is er hier niets verlopen, dan ook geen vastlegging: anders schreef elke start
  // en elke ronde een lege stand weg. De commit beslist opnieuw op de actuele rijen.
  function ruimVerlopen() {
    const t = nu();
    if (!Object.values(opslag.kijk('naamDelen') || {}).some(r => verlopen(r, t))) return 0;
    return bewerkCollectie({ naamDelen: 'kaart' }, s => wisVerlopen(s.naamDelen), { duurzaam: true });
  }
  function bereidNaamdeling(key, toestelId, naar, context) {
    return voer(context, s => {
      const c = relatie(s, key, naar), t = toestel(s, key, toestelId);
      if (!c || !t) return fout();
      wisVerlopen(s.naamDelen);
      if (Object.values(s.naamDelen).filter(r => r.van === key).length >= MAX) return fout();
      const ontvangers = Object.values(s.toestelregister).filter(x => x.lidKey === naar && !x.ingetrokkenOp && x.naamJwk);
      if (!ontvangers.length || ontvangers.length > 20) return fout();
      if (!c.naamRelatieId) c.naamRelatieId = randomUUID();
      const id = randomUUID(), r = { id, van: key, naar, relatie: c.naamRelatieId,
        afzenderToestel: toestelId, afzenderSleutel: structuredClone(t.naamJwk),
        status: 'klaarzetten', tot: nu() + DUUR, voorTot: nu() + VOORBEREIDING,
        ontvangers: Object.fromEntries(ontvangers.map(x => [x.toestelId, structuredClone(x.naamJwk)])), envelopes: {} };
      s.naamDelen[id] = r;
      return { ok: true, id, ontvangers: ontvangers.map(x => ({ sleutel: x.naamJwk, context: kader(r, x.toestelId) })) };
    });
  }
  function activeerNaamdeling(key, toestelId, id, envelopes, context) {
    return voer(context, s => {
      const r = eigen(s.naamDelen, id);
      if (!r || r.van !== key || r.afzenderToestel !== toestelId || r.status !== 'klaarzetten' || r.voorTot <= nu()) return fout();
      if (!geldig(s, { ...r, status: 'actief' }) || !envelopes || typeof envelopes !== 'object' || Array.isArray(envelopes)) return fout();
      const ids = Object.keys(r.ontvangers), uit = {};
      if (Object.keys(envelopes).length !== ids.length) return fout();
      for (const tid of ids) {
        const t = toestel(s, r.naar, tid), e = envelopVan(eigen(envelopes, tid));
        if (!t || idVan(t.naamJwk) !== idVan(r.ontvangers[tid]) || !e) return fout();
        uit[tid] = e;
      }
      // Vervangen trekt alle vorige afleveringen aan dit contact in.
      for (const oud of Object.values(s.naamDelen)) if (oud.van === key && oud.naar === r.naar && oud.id !== id) {
        oud.status = 'ingetrokken'; oud.envelopes = {}; oud.ontvangers = {};
      }
      r.status = 'actief';
      doelpoort.vereis(key, 'sociale-naam', ['socialeNaam'], { s, r });
      r.envelopes = uit;
      return { ok: true, id, tot: new Date(r.tot).toISOString() };
    });
  }
  function lees(key, toestelId, context) {
    return voer(context, s => {
      const t = toestel(s, key, toestelId);
      if (!t) return fout();
      return { ok: true, namen: Object.values(s.naamDelen).filter(r => r.naar === key && doelpoort.mag(r.van, 'sociale-naam', 'socialeNaam', { s, r }).mag === true &&
        r.ontvangers[toestelId] && idVan(r.ontvangers[toestelId]) === idVan(t.naamJwk) && r.envelopes[toestelId])
        .map(r => ({ context: kader(r, toestelId), afzenderSleutel: r.afzenderSleutel, envelop: r.envelopes[toestelId] })) };
    });
  }
  function trekIn(key, id, context) {
    return voer(context, s => {
      const r = eigen(s.naamDelen, id);
      if (!r || r.van !== key) return fout();
      r.status = 'ingetrokken'; r.envelopes = {}; r.ontvangers = {};
      return { ok: true };
    });
  }
  function uitvoer(key) {
    return Object.values(opslag.kijk('naamDelen')).filter(r => r.van === key || r.naar === key)
      .map(r => ({ id: r.id, van: r.van, naar: r.naar, status: r.status, tot: new Date(r.tot).toISOString() }));
  }
  function vergeet(key) {
    const bak = opslag.kijk('naamDelen');
    for (const [id, r] of Object.entries(bak)) if (r.van === key || r.naar === key) delete bak[id];
  }
  return { bereid: bereidNaamdeling, activeer: activeerNaamdeling, lees, trekIn, uitvoer, vergeet, ruimVerlopen };
};

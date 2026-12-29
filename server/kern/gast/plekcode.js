/* De gedrukte plekcode is een langdurige bearer credential, geen instelling.
   Daarom staat alleen haar afdruk in de opslag en heeft iedere uitgifte een
   eigenaar, doel, scope, eindtijd, intrekking en expliciet rotatiepad. */
'use strict';

const { eigenVeld, kanSleutel, NAAM_KAN_NIET } = require('../util');

const JAAR_MS = 366 * 24 * 60 * 60 * 1000;

module.exports = ({ db, save, crypto, horeca }) => {
  const { H, Hlees, nu } = horeca;
  const afdruk = (waarde) => crypto.createHash('sha256').update(String(waarde || '')).digest('hex');
  const datum = (waarde) => Number.isFinite(Date.parse(waarde)) ? new Date(waarde).toISOString() : null;
  const plusJaar = (waarde) => new Date(Date.parse(waarde) + JAAR_MS).toISOString();
  const uitgever = (wie) => ({
    soort: 'supplier-staff',
    id: String((wie && (wie.staffId || wie.id || wie.naam || wie.name)) || 'onbekend').slice(0, 80)
  });

  function gelijk(a, b) {
    if (!/^[a-f0-9]{64}$/.test(String(a || '')) || !/^[a-f0-9]{64}$/.test(String(b || ''))) return false;
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  }

  function normaliseer(zaakcode, plek, rij) {
    if (!rij || typeof rij !== 'object') return false;
    const voor = JSON.stringify(rij);
    if (!rij.hash && rij.token) rij.hash = afdruk(rij.token);
    delete rij.token;
    // Een expliciete Diner-uitgifte wordt niet door migratie gerepareerd of
    // verruimd. Een ongeldige scope blijft onbruikbaar voor accountloos gebruik.
    const dinerScope = rij.scope && Object.hasOwn(rij.scope, 'gastToegang');
    if (dinerScope) return voor !== JSON.stringify(rij);
    rij.soort = rij.soort === 'kamer' ? 'kamer' : 'tafel';
    rij.issuedAt = datum(rij.issuedAt) || datum(rij.at) || nu();
    rij.expiresAt = datum(rij.expiresAt) || plusJaar(rij.issuedAt);
    rij.issuer = rij.issuer || { soort: 'migratie', id: 'legacy' };
    rij.purpose = 'gast-horeca-plek';
    rij.scope = { zaakcode: String(zaakcode), plek: String(plek), soort: rij.soort };
    rij.maxUses = Number.isInteger(rij.maxUses) && rij.maxUses > 0 ? rij.maxUses : null;
    rij.useCount = Math.max(0, Number(rij.useCount) || 0);
    rij.revokedAt = datum(rij.revokedAt);
    return voor !== JSON.stringify(rij);
  }

  function migreerLeesbareCodes() {
    let gewijzigd = false;
    for (const [zaakcode, doos] of Object.entries(db.data.horeca || {})) {
      const qr = (doos.instel && doos.instel.qr) || {};
      for (const [plek, rij] of Object.entries(qr)) gewijzigd = normaliseer(zaakcode, plek, rij) || gewijzigd;
    }
    if (gewijzigd) save();
  }

  const actief = (rij) => !!rij && !rij.revokedAt && Date.parse(rij.expiresAt) > Date.parse(nu()) &&
    (rij.maxUses == null || rij.useCount < rij.maxUses);
  const clubtafel = (zaakcode, plek, rekening) => {
    const h = Hlees(zaakcode, true);
    const rekeningen = Object.values(h.rekeningen || {}).filter(r => r.tafel === plek && r.status === 'open');
    return Object.entries(h.club?.tafels || {}).some(([naam, t]) => t &&
      (naam === plek || t.tafel === plek || (t.rekeningId &&
        (t.rekeningId === rekening?.id || rekeningen.some(r => r.id === t.rekeningId)))));
  };
  // Bestaande deelnemers verbruiken geen nieuw QR-gebruik. Hun toegang blijft
  // wel gebonden aan de exacte uitgifte, het huidige doel en de actuele plek.
  function dinerGeldig(zaakcode, plek, bewijs, rekening) {
    try {
      const rij = Hlees(zaakcode, true).instel?.qr?.[plek];
      return !!bewijs && !!rij && gelijk(rij.hash, bewijs.hash) &&
        bewijs.zaakcode === String(zaakcode) && bewijs.plek === plek && bewijs.soort === 'tafel' &&
        bewijs.gastToegang === 'diner-tafel' && rij.scope?.gastToegang === 'diner-tafel' &&
        rij.scope.zaakcode === String(zaakcode) && rij.scope.plek === plek && rij.scope.soort === 'tafel' &&
        rij.soort === 'tafel' && rij.purpose === 'gast-horeca-plek' && !rij.revokedAt &&
        Date.parse(rij.expiresAt) > Date.parse(nu()) && !clubtafel(zaakcode, plek, rekening) &&
        (!rekening || (rekening.kanaal === 'tafel' && rekening.tafel === plek && !rekening.kamer));
    } catch (_) { return false; }
  }
  const publiek = (rij) => ({
    issuedAt: rij.issuedAt, expiresAt: rij.expiresAt, issuer: rij.issuer,
    purpose: rij.purpose, scope: rij.scope, maxUses: rij.maxUses,
    useCount: rij.useCount, revokedAt: rij.revokedAt
  });

  function bewaarOude(h, plek, rij, reden, door) {
    if (!rij) return;
    if (!Array.isArray(h.instel.qrHistorie)) h.instel.qrHistorie = [];
    h.instel.qrHistorie.unshift(Object.assign(publiek(rij), {
      plek, hash: rij.hash, revokedAt: rij.revokedAt || nu(), revokedBy: uitgever(door),
      revokeReason: String(reden || 'rotatie').slice(0, 120)
    }));
    h.instel.qrHistorie = h.instel.qrHistorie.slice(0, 250);
  }

  function geefPlekcodeUit(zaakcode, naam, { soort = 'tafel', vernieuw = false, door = null, gastToegang } = {}) {
    if (!['tafel', 'kamer'].includes(soort)) return { status: 400, error: 'Een QR hoort bij een tafel of een kamer.' };
    const plek = String(naam || '').trim();
    if (!plek) return { status: 400, error: soort === 'kamer' ? 'Voor welke kamer?' : 'Voor welke tafel?' };
    if (!kanSleutel(plek)) return { status: 400, error: NAAM_KAN_NIET };
    const huidig = Hlees(zaakcode, true).instel?.qr?.[plek];
    const toegang = gastToegang === undefined ? huidig?.scope?.gastToegang : gastToegang;
    if (toegang !== undefined && toegang !== 'diner-tafel')
      return { status: 400, code: 'qr-scope', error: 'Deze gastcontext bestaat niet.' };
    if (toegang === 'diner-tafel' && (soort !== 'tafel' || clubtafel(zaakcode, plek)))
      return { status: 409, code: 'qr-scope', error: 'Accountloos Diner hoort alleen bij een gewone tafel.' };
    if (huidig && !vernieuw && (huidig.soort !== soort || huidig.scope?.gastToegang !== toegang))
      return { status: 409, code: 'qr-vernieuwen', error: 'Een andere gastcontext vraagt een nieuwe QR-code.' };
    const h = H(zaakcode);
    if (!h.instel.qr) h.instel.qr = {};
    const bestaand = eigenVeld(h.instel.qr, plek);
    if (bestaand) normaliseer(zaakcode, plek, bestaand);
    if (bestaand && !vernieuw) {
      if (!actief(bestaand)) return { status: 409, code: 'qr-vernieuwen', error: 'Deze plekcode is verlopen of ingetrokken. Geef een nieuwe code uit.' };
      return Object.assign({ plek, tafel: plek, soort: bestaand.soort, token: null,
        bestaand: true, herdrukbaar: false }, publiek(bestaand));
    }
    if (bestaand) bewaarOude(h, plek, bestaand, 'rotatie', door);
    const token = crypto.randomBytes(16).toString('hex');
    const issuedAt = nu();
    const rij = {
      hash: afdruk(token), soort, issuedAt, expiresAt: plusJaar(issuedAt), issuer: uitgever(door),
      purpose: 'gast-horeca-plek', scope: { zaakcode: String(zaakcode), plek, soort,
        ...(toegang ? { gastToegang: toegang } : {}) },
      maxUses: null, useCount: 0, revokedAt: null
    };
    h.instel.qr[plek] = rij;
    save();
    return Object.assign({ plek, tafel: plek, soort, token, vernieuwd: !!bestaand,
      bestaand: false, herdrukbaar: true }, publiek(rij));
  }

  function trekIn(zaakcode, naam, { door = null, reden = null } = {}) {
    const plek = String(naam || '').trim();
    const h = Hlees(zaakcode);
    const rij = h.instel && eigenVeld(h.instel.qr, plek);
    if (!rij) return { status: 404, error: 'Voor deze plek bestaat geen code.' };
    normaliseer(zaakcode, plek, rij);
    if (!rij.revokedAt) {
      rij.revokedAt = nu();
      rij.revokedBy = uitgever(door);
      rij.revokeReason = String(reden || 'handmatig ingetrokken').slice(0, 120);
      save();
    }
    return Object.assign({ ok: true, plek, soort: rij.soort }, publiek(rij));
  }

  function vind(token, { account = true, verbruik = true } = {}) {
    const invoer = String(token || '').trim();
    if (invoer.length < 12) return null;
    const hash = afdruk(invoer);
    for (const [zaakcode, doos] of Object.entries(db.data.horeca || {})) {
      const qr = (doos.instel && doos.instel.qr) || {};
      for (const [plek, rij] of Object.entries(qr)) {
        const gelezen = { ...rij, ...(rij.scope ? { scope: { ...rij.scope } } : {}) };
        normaliseer(zaakcode, plek, gelezen);
        if (!gelijk(gelezen.hash, hash)) continue;
        if (gelezen.revokedAt || !(Date.parse(gelezen.expiresAt) > Date.parse(nu())) ||
            (verbruik && !actief(gelezen))) return null;
        const bewijs = { zaakcode, plek, soort: gelezen.soort, hash: gelezen.hash,
          ...(gelezen.scope?.gastToegang !== undefined ? { gastToegang: gelezen.scope.gastToegang } : {}) };
        if (!account && bewijs.gastToegang !== 'diner-tafel') return { status: 401,
          code: 'account-nodig', error: 'Voor deze plek heb je je RTG-account nodig.' };
        if (Object.hasOwn(bewijs, 'gastToegang') && !dinerGeldig(zaakcode, plek, bewijs)) return null;
        if (verbruik) {
          Object.assign(rij, gelezen); delete rij.token;
          rij.useCount += 1;
          rij.lastUsedAt = nu();
          save();
        }
        return { ...bewijs, tafel: plek };
      }
    }
    return null;
  }

  migreerLeesbareCodes();
  return { geefUit: geefPlekcodeUit, trekIn, vind, afdruk, actief, dinerGeldig, JAAR_MS };
};

/* Uitgifte en compositie van het beheer van personeelsuitnodigingen. */
'use strict';

module.exports = ctx => {
  const { db, crypto, bearer, transactie, lijstVan, publiek, geldig, idemHash,
    doel, scope, dagen, dubbeltikMs } = ctx;
  /* Alleen hele rijen tellen mee. Een beschadigde rij (null, of zonder toegang)
     laat de legacy-migratie bewust staan; hij is geen uitnodiging, maar mag het
     overzicht van de zaak ook niet breken. Hij blijft bewaard. */
  const hele = (bron, code) => lijstVan(bron, code).filter(x => x && typeof x === 'object' && x.toegang);
  const ALFABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const maakPrefix = () => {
    let c = '';
    for (let i = 0; i < 6; i++) c += ALFABET[crypto.randomInt(ALFABET.length)];
    return c;
  };
  const findSupplierByName = naam => {
    const n = String(naam || '').trim().toLowerCase();
    return n ? (db.data.suppliers || []).find(s => String(s.name || '').trim().toLowerCase() === n) || null : null;
  };
  /* Bearercode v2 met het oude gedrag: `dagen` geldig, een keer te claimen,
     en de code IS de uitnodiging (er ontstaat geen sessie uit). */
  const spec = (supplierCode, issuer) => ({ prefix: maakPrefix(), issuer, doel, scope,
    onderwerp: { soort: 'supplier', id: supplierCode },
    geldigheid: { duurMs: dagen * 86400000 }, gebruik: { max: 1 }, afgeleid: 'geen' });
  function nieuweCode(bron, maakEen) {
    const alle = Object.values(bron).flatMap(x => Array.isArray(x) ? x : []);
    for (let poging = 0; poging < 8; poging++) {
      const gemaakt = maakEen();
      const dubbel = alle.some(inv => bearer.zelfdeHash(inv && inv.toegang && inv.toegang.code_hash,
        gemaakt.toegang.code_hash) || (inv && inv.code_historie || []).some(oud =>
        bearer.zelfdeHash(oud && oud.code_hash, gemaakt.toegang.code_hash)));
      if (!dubbel) return gemaakt;
    }
    return null;
  }

  /* N52: de plek van wie de geldige code kent (uitgifte, rotatie). Een rij van
     voor N52 of van het bedrijfsaccount heeft er geen en is niet te herleiden. */
  const plekVan = actor => actor && actor.staffId != null ? Number(actor.staffId) : null;

  function maakInvite(supplier, actor, { naam, role, func, idem, aanname }) {
    // Alleen de sollicitatieroute levert deze bron uit haar opgeslagen rij.
    // Zij is geen credential en komt niet in publiek(inv) of het verzoeklichaam.
    if (aanname && (typeof aanname.sollicitatieId !== 'string' || !aanname.sollicitatieId ||
        aanname.sollicitatieId.length > 128 || !Number.isSafeInteger(aanname.memberId) ||
        aanname.memberId < 1 || idem !== 'sollicitatie:' + aanname.sollicitatieId))
      return { status: 400, error: 'De sollicitatiebron is ongeldig.' };
    const bronAanname = aanname ? { sollicitatieId: aanname.sollicitatieId, memberId: aanname.memberId } : null;
    const actorNaam = String(actor && actor.name || 'manager').slice(0, 100);
    const fingerprint = JSON.stringify({ naam: naam || null,
      role: role === 'manager' ? 'manager' : 'staff', func: func || null,
      ...(bronAanname ? { aanname: bronAanname } : {}) });
    const nu = Date.now();
    return transactie(bron => {
      const lijst = lijstVan(bron, supplier.code), heel = hele(bron, supplier.code);
      const ih = idem ? idemHash(supplier.code + '|' + idem) : null;
      const bestaand = ih ? heel.find(x => x.idem_hash === ih) : null;
      if (bestaand) {
        if (bestaand.idem_fingerprint !== fingerprint)
          return { status: 409, error: 'Deze herhaalsleutel hoort al bij een andere uitnodiging.' };
        return { status: 409,
          error: 'Deze code is al eenmalig uitgegeven en wordt niet opnieuw getoond. Roteer de uitnodiging als de ontvanger hem niet kreeg.',
          herhaald: true, invite: publiek(bestaand) };
      }
      const dubbelHash = idemHash('dubbel|' + supplier.code + '|' + fingerprint);
      const dubbel = !ih && heel.find(x => x.dubbel_hash === dubbelHash &&
        nu - Date.parse(x.toegang && x.toegang.issued_at) >= 0 &&
        nu - Date.parse(x.toegang && x.toegang.issued_at) < dubbeltikMs);
      if (dubbel) return { status: 409,
        error: 'Deze uitnodiging is zojuist al eenmalig uitgegeven en wordt niet opnieuw getoond. Roteer haar als de ontvanger de code niet kreeg.',
        herhaald: true, invite: publiek(dubbel) };
      if (ctx.kern?.zaakAbonnement?.magDienst?.(supplier.code, { nieuweBetaaldeDienst: true }) === false)
        return require('../../../kern/aanmeldingen/abonnementsdiensten').fout();
      if (heel.filter(x => !x.toegang.ingetrokken_at && !x.claim && !geldig(x)).length >= 500)
        return { status: 409, error: 'Trek eerst oude personeelsuitnodigingen in.' };
      const id = 'sinv-' + crypto.randomBytes(8).toString('hex');
      const gemaakt = nieuweCode(bron, () => bearer.maak(spec(supplier.code, actorNaam)));
      if (!gemaakt) return { status: 500, error: 'Kon geen unieke personeelsuitnodiging maken.' };
      const inv = { id, supplierCode: supplier.code, naam: naam || null,
        role: role === 'manager' ? 'manager' : 'staff', func: func || null,
        door: actorNaam, uitgever_staff: plekVan(actor), toegang: gemaakt.toegang, claim: null, code_historie: [],
        idem_hash: ih, idem_fingerprint: ih ? fingerprint : null, dubbel_hash: dubbelHash,
        ...(bronAanname ? { aanname: bronAanname } : {}) };
      lijst.push(inv);
      return Object.assign({ ok: true, kassacode: gemaakt.code }, publiek(inv));
    });
  }

  const beheer = require('./uitnodiging-beheer')({ bearer, transactie, hele, publiek, geldig,
    idemHash, dubbeltikMs, nieuweCode, spec, plekVan });

  return { maakKassacode: maakPrefix, findSupplierByName, maakInvite,
    ...beheer };
};

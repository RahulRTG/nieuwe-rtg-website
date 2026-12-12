/* Supplier-personeelsuitnodiging: 128-bit, hash-only en atomair geclaimd. */
'use strict';

const DOEL = 'workos-personeelsuitnodiging';
const SCOPE = ['supplier.staff.join'];
const DAGEN = 30;
const DUBBELTIK_MS = 5000;

module.exports = ({ kern }) => {
  const { accounts, bewerkCollectie, crypto, db, logActivity,
    notifySupplier, save } = kern;
  const bearer = require('../../../kern/bearercode')({
    crypto, namespace: 'supplier-staff-invite'
  });
  const supplierVanCode = code =>
    (db.data.suppliers || []).find(s => s.code === code) || null;
  const idemHash = waarde => crypto.createHash('sha256')
    .update('staff-invite-idem|' + String(waarde || '')).digest('hex');

  function migreerLegacy(bron) {
    for (const [supplierCode, lijst] of Object.entries(bron || {})) {
      if (!Array.isArray(lijst)) { bron[supplierCode] = []; continue; }
      for (const inv of lijst) {
        if (!inv || inv.toegang || !inv.kassacode) continue;
        const issued = Number.isFinite(Date.parse(inv.createdAt))
          ? inv.createdAt : new Date().toISOString();
        inv.id = inv.id || 'sinv-' + crypto.randomBytes(8).toString('hex');
        inv.supplierCode = supplierCode;
        inv.toegang = {
          code_hash: bearer.hash(inv.kassacode), issuer: inv.door || 'legacy', doel: DOEL,
          scope: [...SCOPE], onderwerp: { soort: 'supplier', id: supplierCode },
          issued_at: issued,
          expires_at: new Date(Number(inv.expires) ||
            (Date.parse(issued) + DAGEN * 86400000)).toISOString(),
          max_gebruik: 1, gebruik: inv.used ? 1 : 0,
          laatst_gebruikt_at: inv.usedAt || null,
          /* Een oude korte kassacode wordt niet stil als 128-bit credential
             bestempeld. Hij is direct nutteloos en moet expliciet roteren. */
          ingetrokken_at: issued, ingetrokken_door: 'migratie-n9',
          intrekreden: 'legacy credential vereist rotatie', rotatie: 1
        };
        if (inv.used) inv.claim = { memberId: inv.memberId || null, status: 'voltooid',
          at: inv.usedAt || issued, voltooid_at: inv.usedAt || issued };
        delete inv.kassacode;
        delete inv.expires;
        delete inv.used;
        delete inv.usedAt;
        delete inv.createdAt;
      }
    }
  }

  function transactie(werk, moetSlagen = false) {
    let afgewezen;
    const vang = e => { if (e === afgewezen) return e.antwoord; throw e; };
    const doe = bron => {
      if (!bron || typeof bron !== 'object' || Array.isArray(bron))
        throw new Error('staffInvites hoort een kaart te zijn');
      migreerLegacy(bron);
      const antwoord = werk(bron);
      // Bij claimbevestiging staan accountwrites klaar. Een domeinweigering
      // moet ook die deelnemer terugdraaien vóór de gezamenlijke COMMIT.
      if (moetSlagen && antwoord && antwoord.error) {
        afgewezen = Object.assign(new Error(antwoord.error),
          { code: 'PG_REQUEST_CONFLICT', antwoord });
        throw afgewezen;
      }
      return antwoord;
    };
    if (typeof bewerkCollectie === 'function') {
      try {
        const uit = bewerkCollectie('staffInvites', doe, { duurzaam: true, verzoekdeelnemers: true });
        return uit && typeof uit.then === 'function' ? uit.catch(vang) : uit;
      } catch (e) { return vang(e); }
    }
    // de claim is alleen atomair in een collectietransactie: in productie nooit zonder
    if (process.env.NODE_ENV === 'production')
      throw new Error('staffInvites vereist bewerkCollectie (opzet/kernlaag6b.js)');
    db.data.staffInvites = db.data.staffInvites && typeof db.data.staffInvites === 'object'
      ? db.data.staffInvites : {};
    const voor = JSON.stringify(db.data.staffInvites);
    let antwoord;
    try { antwoord = doe(db.data.staffInvites); }
    catch (e) { db.data.staffInvites = JSON.parse(voor); return vang(e); }
    if (antwoord && typeof antwoord.then === 'function')
      throw new Error('staffInvites-transactie mag niet asynchroon zijn');
    if (JSON.stringify(db.data.staffInvites) !== voor && typeof save === 'function') save();
    return antwoord;
  }

  const lijstVan = (bron, code) => {
    const c = String(code || '').toUpperCase();
    if (!Array.isArray(bron[c])) bron[c] = [];
    return bron[c];
  };
  const publiek = inv => ({ id: inv.id, naam: inv.naam || null, role: inv.role,
    func: inv.func || null, supplierCode: inv.supplierCode,
    expires: Date.parse(inv.toegang.expires_at), toegang: bearer.publiek(inv.toegang),
    claim: inv.claim ? { status: inv.claim.status, at: inv.claim.at,
      voltooid_at: inv.claim.voltooid_at || null } : null });
  const vindIn = (bron, code) => bearer.vind(
    Object.values(bron).flatMap(x => Array.isArray(x) ? x : []), code,
    inv => inv && inv.toegang && inv.toegang.code_hash);
  /* N52, tweede laag: een open code van een uitgever die hier niet meer werkt,
     geldt niet meer. Dat vangt een uitgifte die tegelijk met de verwijdering liep
     (op PostgreSQL zijn intrekken en uitgeven twee transacties) en een account dat
     SCIM of de AVG-wissing uitzette (N54). Geen stand: de plek en het account
     zijn de waarheid (accounts.plekWerkt), en wie roteert wordt de uitgever. */
  const uitgeverWeg = inv => {
    if (!inv || inv.claim || inv.uitgever_staff == null) return null;
    return accounts.plekWerkt(inv.uitgever_staff, inv.supplierCode) ? null : 'uitgever-niet-actief';
  };
  const geldig = inv => bearer.reden(inv && inv.toegang,
    { doel: DOEL, scope: SCOPE }) || uitgeverWeg(inv);
  const herstelGeldig = inv => bearer.reden(inv && inv.toegang,
    { doel: DOEL, scope: SCOPE, negeerGebruik: true });

  function wervingsBasis() {
    const vast = String(process.env.APP_URL || '').trim();
    if (!vast) return process.env.NODE_ENV === 'production'
      ? { ok: false, error: 'APP_URL ontbreekt voor personeelsuitnodigingen.' }
      : { ok: true, basis: '' };
    try {
      const url = new URL(vast);
      if (!/^https?:$/.test(url.protocol) || url.username || url.password ||
          url.search || url.hash)
        return { ok: false, error: 'APP_URL is geen veilige vaste oorsprong.' };
      if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')
        return { ok: false, error: 'APP_URL moet in productie HTTPS gebruiken.' };
      return { ok: true, basis: url.origin };
    } catch (e) { return { ok: false, error: 'APP_URL is geen geldige vaste oorsprong.' }; }
  }

  function wervingsLink(_req, kassacode) {
    const vast = wervingsBasis();
    if (!vast.ok) {
      const fout = new Error(vast.error);
      fout.code = 'RTG_WERVING_APP_URL';
      throw fout;
    }
    return vast.basis + '/apps/app.html#werving=' +
      encodeURIComponent(String(kassacode || ''));
  }

  /* HOORT DEZE KASSACODE BIJ DIT BEDRIJF, en is hij nog bruikbaar? Alleen een
     ja of nee, en er wordt niets geclaimd (N29). Zonder `lid` telt ook een code
     die al geclaimd is: zo kan de aanmeldroute de code toetsen VOORDAT zij het
     account bekijkt. Met `lid` alleen als die claim van dat lid is, precies
     zoals verbindCode hem hervat (./uitnodiging-claim.js).

     NIET ALLEEN LEZEN, ook al claimt hij niets. Hij loopt, net als elke andere
     opzoeking op deze collectie, door transactie() en dus door
     bewerkCollectie('staffInvites'), zoals ../../../kern/bearercode.js
     voorschrijft. In PostgreSQL neemt dat het advisory-slot en de rij met FOR
     UPDATE, in SQLite een schrijfslot (BEGIN IMMEDIATE), voor de duur van de
     opzoeking; en migreerLegacy kan een oude rij herschrijven. De aanmelding
     roept hem aan met alleen een bedrijfsnaam, dus ook een anonieme aanroeper
     neemt dat slot even (R5, gemeld). Een opzoeking buiten de transactie om
     zou een tweede, minder strikt leespad op deze collectie zijn; dat is een
     besluit en niet hier genomen. De rem per adres ('join:') begrenst het. */
  const kassacodeHoortBij = (kassacode, supplierCode, lid) => transactie(bron => {
    const inv = vindIn(bron, kassacode);
    if (!inv || inv.supplierCode !== supplierCode) return false;
    if (!inv.claim) return !geldig(inv);
    if (!['bezig', 'voltooid'].includes(inv.claim.status) || herstelGeldig(inv)) return false;
    return !lid || Number(inv.claim.memberId) === Number(lid.id);
  });

  const ctx = { accounts, db, crypto, bearer, logActivity, notifySupplier,
    transactie, lijstVan, publiek, vindIn, geldig, herstelGeldig, supplierVanCode,
    idemHash, doel: DOEL, scope: SCOPE, dagen: DAGEN, dubbeltikMs: DUBBELTIK_MS, kern };
  return Object.assign({ wervingsBasis, wervingsLink, kassacodeHoortBij },
    require('./uitnodiging-uitgifte')(ctx), require('./uitnodiging-claim')(ctx));
};

module.exports.DOEL = DOEL;
module.exports.SCOPE = SCOPE;

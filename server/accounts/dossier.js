/* Accounts, deel "dossier": alles wat OM een account heen hangt in plaats van het
   account zelf. De ledeninhoud per persoon (het dossier: gesprekken, boekingen,
   facturen, geboortedatum), de identiteitsverificatie, de twee lijsten die het
   kantoor eruit leest, en de AVG-vergetelheid.

   ./users.js exporteert deze functies door; aanroepers merken de knip niet.

   De kluiskolom member_state gaat via ./gebonden de database in: versleuteld EN
   gebonden aan de rij, zodat een dossier niet naar een ander lid te verplaatsen
   is. Selecteer daarom altijd `id` mee bij een member_state-query -- dat id is de
   helft van de context. */
const S = require('./state');
const gebonden = require('./gebonden');
const mirror = require('./mirror');
const duurzaamheid = require('./duurzaamheid');
const CONTINUITY = Symbol('workspace-continuity');

function maakDossier(getUserById) {
  /* ---------- ledeninhoud per persoon (eigen boekingen/betalingen) ---------- */
  function getMemberState(userId, { streng = false } = {}) {
    const row = S.zin('SELECT id, member_state FROM users WHERE id = ?').get(userId);
    return leesDossier(row, streng);
  }
  function leesDossier(row, streng = false) {
    if (!row || row.member_state == null) return null;
    try {
      const md = JSON.parse(gebonden.lees('member_state', row));
      if (streng && (!md || typeof md !== 'object' || Array.isArray(md)))
        throw new Error('Dossier heeft geen objectvorm.');
      return md;
    } catch (e) {
      if (streng) throw Object.assign(new Error('Het verificatiedossier is niet betrouwbaar leesbaar.'),
        { code: 'KYC_DOSSIER_ONLEESBAAR', status: 503 });
      return null;
    }
  }
  function verificatieWiswerk() {
    return S.zin('SELECT id, member_state FROM users WHERE member_state IS NOT NULL').all()
      .filter(row => leesDossier(row)?.verificatieWiswerk).map(row => row.id);
  }
  /* Het ledendossier gaat versleuteld de kolom in. Dat is geen luxe: hier staan
     de gesprekken met Rahul, de boekingen, de facturen en de geboortedatum, en
     ze staan in DEZELFDE rij als de identiteit: als platte tekst maakte dat het
     codenaam-ontwerp waardeloos.
     De Postgres-spiegel kopieert de kolom ongewijzigd en erft de bescherming. */
  function saveMemberState(userId, obj) {
    return bewaarMemberState(userId, obj);
  }
  function bewaarMemberState(userId, obj, vergunning) {
    // Wat geen sleutel opent, las de aanroeper als leeg. Bewaren zou dat lege dossier het enige maken.
    const er = S.zin('SELECT id, member_state FROM users WHERE id = ?').get(userId);
    if (er?.member_state != null && gebonden.lees('member_state', er) == null)
      throw Object.assign(new Error('Het ledendossier gaat met geen sleutel open en is niet overschreven.'),
        { code: 'DOSSIER_ONLEESBAAR', status: 503 });
    const vorige = getMemberState(userId, { streng: true });
    if (vergunning !== CONTINUITY && !require('node:util').isDeepStrictEqual(
      vorige?.interface?.continuityIntents, obj?.interface?.continuityIntents))
      throw Object.assign(new Error('De overdrachtsstaat is gewijzigd; lees het account opnieuw.'),
        { code: 'CONTINUITY_STATE_CHANGED', status: 409 });
    S.zin('UPDATE users SET member_state = ? WHERE id = ?').run(gebonden.zegel('member_state', userId, JSON.stringify(obj)), userId);
    mirror.markUser(userId);
  }

  /* Conditionele dossiermutatie voor voorkeuren met een revisiecontract.

     De callback blijft synchroon en draait onder precies dezelfde schrijfgrens
     als de accountwaarheid. In lokale SQLite neemt BEGIN IMMEDIATE het slot
     VOOR de lezing; in transactionele productie heeft duurzaamheid.eisMutatie
     dan al de request-lokale werkkopie geopend. Zo kunnen twee toestellen niet
     allebei dezelfde revision lezen en daarna allebei winnen. */
  function wijzigMemberState(userId, werk, vergunning) {
    if (typeof werk !== 'function' || (werk.constructor && werk.constructor.name === 'AsyncFunction'))
      throw new TypeError('wijzigMemberState verwacht een synchrone functie');
    duurzaamheid.eisMutatie('conditionele wijziging van member_state');
    const requestDb = duurzaamheid.transactieDatabase();
    const eigenTransactie = !requestDb;
    const db = requestDb || S.db;
    if (eigenTransactie) db.exec('BEGIN IMMEDIATE');
    try {
      // Onleesbaar is geen leeg dossier: ook intrekkingen en bonnen wonen hier.
      // Alleen een werkelijk ontbrekende member_state mag worden opgebouwd.
      const huidig = getMemberState(userId, { streng: true }) || {};
      const besluit = werk(huidig) || {};
      if (besluit.bewaar) bewaarMemberState(userId, huidig, vergunning);
      if (eigenTransactie) db.exec('COMMIT');
      return besluit.waarde;
    } catch (e) {
      if (eigenTransactie) { try { db.exec('ROLLBACK'); } catch (x) {} }
      throw e;
    }
  }
  function wijzigWorkspaceContinuity(userId, werk) {
    // Revocation and receipts cannot be published to a local cache before the
    // shared request commit, including a non-production PostgreSQL pilot.
    if (process.env.DATABASE_URL || process.env.PG_URL) require('./transactie').bindUserLezing(userId);
    return wijzigMemberState(userId, werk, CONTINUITY);
  }

  /* ---------- identiteitsverificatie ---------- */
  function setVerification(userId, status, docFilename) {
    if (docFilename !== undefined) S.zin('UPDATE users SET verified = ?, id_doc = ? WHERE id = ?').run(status, docFilename, userId);
    else S.zin('UPDATE users SET verified = ? WHERE id = ?').run(status, userId);
    mirror.markUser(userId);
    return getUserById(userId);
  }
  /* Verificatiestatus en het versleutelde ledenstaat horen bij één besluit.

     De oude route deed eerst setVerification() en daarna saveMemberState().
     In productie konden beide zinnen wel in dezelfde requesttransactie vallen,
     maar buiten die context (en bij een toekomstige route die een deel opvangt)
     kon een gedeeltelijk KYC-besluit blijven staan. Deze gevel maakt de
     schrijfgrens expliciet: SQLite krijgt één BEGIN/COMMIT en productie haakt
     aan op de al geopende PostgreSQL-requesttransactie. */
  function wijzigVerificatie(userId, { status, docFilename, memberState, verwacht } = {}) {
    duurzaamheid.eisMutatie('KYC-verificatie en ledenstaat');
    const schrijfDb = duurzaamheid.transactieDatabase() || S.db;
    const eigenTransactie = !duurzaamheid.transactieDatabase();
    if (eigenTransactie) schrijfDb.exec('BEGIN IMMEDIATE');
    try {
      if (verwacht) {
        const huidig = getUserById(userId);
        if (!huidig || ['verified', 'id_doc', 'member_state'].some(k => huidig[k] !== verwacht[k]))
          throw Object.assign(new Error('Het verificatiedossier is intussen gewijzigd. Beoordeel het actuele bewijs opnieuw.'),
            { code: 'KYC_DOSSIER_GEWIJZIGD', status: 409 });
      }
      if (docFilename !== undefined) S.zin('UPDATE users SET verified = ?, id_doc = ? WHERE id = ?').run(status, docFilename, userId);
      else S.zin('UPDATE users SET verified = ? WHERE id = ?').run(status, userId);
      if (memberState !== undefined) saveMemberState(userId, memberState);
      if (eigenTransactie) schrijfDb.exec('COMMIT');
      mirror.markUser(userId);
      return getUserById(userId);
    } catch (e) {
      if (eigenTransactie) { try { schrijfDb.exec('ROLLBACK'); } catch (x) {} }
      throw e;
    }
  }
  function listByVerification(status) {
    return S.zin('SELECT * FROM users WHERE verified = ? ORDER BY created_at DESC').all(status);
  }

  /* Gesprekken in de app per account, voor de concierge-inbox. */
  function conversations() {
    const rows = S.zin('SELECT id, tier, codename, member_state FROM users WHERE member_state IS NOT NULL').all();
    return rows.map(r => {
      let md = {}; try { md = JSON.parse(gebonden.lees('member_state', r)) || {}; } catch (e) {}
      return { id: r.id, tier: r.tier, codename: r.codename, conversation: md.conversation || [], needsConcierge: !!md.needsConcierge };
    }).filter(x => x.conversation.length);
  }

  /* De leden voor het ledenregister (kantoor): codenaam, pas en de facetten
     (geslacht v/m/x, land) uit de member_state. Nooit de echte naam -- die blijft
     in de kluis. Begrensd (de boardroom leest een venster, geen miljoenen rijen);
     met een echt grootboek (Postgres) zou dit aggregatie-per-facet worden. */
  function ledenRegisterRijen(limit) {
    const n = Math.max(1, Math.min(Number(limit) || 5000, 20000));
    const rows = S.zin('SELECT id, tier, codename, member_state FROM users ORDER BY codename ASC LIMIT ?').all(n);
    return rows.map(r => {
      let md = {}; try { md = r.member_state ? (JSON.parse(gebonden.lees('member_state', r)) || {}) : {}; } catch (e) {}
      const gs = String(md.geslacht || '').toLowerCase();
      /* De herkomst: via welk bedrijf dit lid binnenkwam (een wervingslink van
         een werkgever). Alleen de code en de naam van dat BEDRIJF -- dat is
         geen persoonsgegeven van het lid en het blijft dus binnen dezelfde
         regel als de rest van deze rij: facetten ja, echte naam nooit. */
      const via = md.via && md.via.code
        ? { soort: md.via.soort || 'zaak', code: md.via.code, naam: md.via.naam || md.via.code }
        : null;
      return { id: r.id, key: 'user-' + r.id, tier: r.tier || 'rtg', codename: r.codename || null,
        geslacht: (gs === 'v' || gs === 'm' || gs === 'x') ? gs : null, land: md.land || null, via };
    });
  }

  /* AVG-vergetelheid: verwijdert het account definitief. Geeft de bestandsnaam
     van een eventueel geupload identiteitsdocument terug, zodat de server die
     ook van schijf kan wissen. */
  function deleteUser(id) {
    const u = getUserById(id);
    if (!u) return null;
    S.zin('DELETE FROM users WHERE id = ?').run(id);
    mirror.markDelete(id);
    return u.id_doc || null;
  }

  return { getMemberState, saveMemberState, wijzigMemberState, wijzigWorkspaceContinuity, setVerification, wijzigVerificatie, listByVerification, verificatieWiswerk,
    conversations, ledenRegisterRijen, deleteUser };
}

module.exports = { maakDossier };

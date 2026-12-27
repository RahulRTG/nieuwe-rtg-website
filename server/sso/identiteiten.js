/* Wie iemand bij zijn provider is, en welk RTG-account daarbij hoort.

   We matchen op `sub` en niet op e-mail: een e-mailadres verandert (huwelijk,
   naamswijziging, een andere afdeling), `sub` is juist het veld dat de provider
   belooft stabiel te houden. Matchen op e-mail alleen zou betekenen dat iemand na
   een adreswijziging een tweede account krijgt -- en dat het oude, met alle gegevens
   erin, achterblijft zonder eigenaar.

   HET SUBJECT ZELF STAAT HIER NIET. Bij OIDC is het meestal een nummer van de
   provider, bij SAML vaak het e-mailadres en bij SCIM altijd. Naast user_id was een
   codenaam daarmee terug te voeren op een mens, in rtg.db en in elke back-up ervan.
   Niets in huis toont een subject; het hoeft alleen teruggevonden te worden. Er staat
   daarom een HMAC onder een eigen doelsleutel, en geen versleutelde kopie ernaast:
   wat niemand leest, bewaren we niet.

   De organisatie zit in de sleutel, zoals bij ./clientgeheim.js: hetzelfde adres bij
   twee klanten geeft twee waarden. De basis is S.VAULT en niet de sleutelring. Net als
   de zoek-hash op e-mail roteert deze dus niet mee; anders herkent de eerstvolgende
   inlog niemand meer. */
'use strict';
const crypto = require('crypto');
const S = require('../accounts/state');
const { afleidSleutel } = require('../accounts/kluis');

const MERK = 'RTGSUB1:';

function zorgTabel(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS sso_identiteiten (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org TEXT NOT NULL,
    subject TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    laatste_inlog TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (org, subject)
  )`);
  db.exec('CREATE INDEX IF NOT EXISTS idx_sso_ident_user ON sso_identiteiten(user_id)');
}

function zoekwaarde(org, subject) {
  const sleutel = afleidSleutel(S.VAULT, 'sso-subject-v1:' + String(org));
  return MERK + crypto.createHmac('sha256', sleutel).update(String(subject)).digest('base64url');
}

/* Rijen van voor december 2026 dragen het subject zelf. Die vinden we op de kale
   waarde, en legVast zet ze bij diezelfde inlog om. Een subject dat zelf op een
   zoekwaarde lijkt telt daarbij niet mee: anders kwam wie een zoekwaarde uit een
   back-up heeft, ermee binnen als die persoon. */
function rij(db, org, subject) {
  const zoek = db.prepare('SELECT * FROM sso_identiteiten WHERE org = ? AND subject = ?');
  return zoek.get(String(org), zoekwaarde(org, subject)) ||
    (String(subject).startsWith(MERK) ? null : zoek.get(String(org), String(subject))) || null;
}
const vindIdentiteit = (org, subject) => rij(S.huidigeDb(), org, subject);

/* De zoekwaarde op een oude rij. Staat die er al (iemand draaide tussendoor een
   vorige versie), dan geldt die rij, net als bij het zoeken, en vervalt de oude. */
function zetOm(db, oud) {
  const { changes } = db.prepare('UPDATE OR IGNORE sso_identiteiten SET subject = ? WHERE id = ?')
    .run(zoekwaarde(oud.org, oud.subject), oud.id);
  if (!Number(changes)) db.prepare('DELETE FROM sso_identiteiten WHERE id = ?').run(oud.id);
}

function legVast(org, subject, userId) {
  const db = S.huidigeDb(), nu = new Date().toISOString();
  const bekend = rij(db, org, subject);
  if (bekend && !bekend.subject.startsWith(MERK)) zetOm(db, bekend);
  db.prepare(`INSERT INTO sso_identiteiten (org, subject, user_id, laatste_inlog, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(org, subject) DO UPDATE SET user_id = excluded.user_id, laatste_inlog = excluded.laatste_inlog`)
    .run(String(org), zoekwaarde(org, subject), Number(userId), nu, nu);
}

const verwijder = id => S.huidigeDb().prepare('DELETE FROM sso_identiteiten WHERE id = ?').run(id);

/* Alles wat een organisatie via SSO heeft binnengebracht. De SCIM-laag gebruikt
   dit om iemand die uit dienst gaat ook echt overal weg te halen. */
function identiteitenVan(org) {
  return S.huidigeDb().prepare('SELECT * FROM sso_identiteiten WHERE org = ? ORDER BY created_at').all(String(org));
}

/* Voor `npm run kluisbeheer`: wie nooit meer inlogt, wordt anders nooit omgezet. */
const leesbaar = db => db.prepare('SELECT * FROM sso_identiteiten WHERE substr(subject, 1, ?) <> ?').all(MERK.length, MERK);
function zetAllesOm(db) {
  const oud = leesbaar(db);
  for (const r of oud) zetOm(db, r);
  return oud.length;
}

module.exports = { MERK, zorgTabel, vindIdentiteit, legVast, verwijder, identiteitenVan, leesbaar, zetAllesOm };

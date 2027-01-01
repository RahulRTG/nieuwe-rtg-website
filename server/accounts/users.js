/* Accounts, deel "users": de ledenaccounts. Aanmaken (async scrypt of de sync
   seed-variant), zoeken op login, het openbare profiel, de staatloze sessie- en
   actie-tokens, de e-mailbevestiging en het wachtwoord-herstel, de per-persoon
   ledeninhoud, de identiteitsverificatie en de AVG-vergetelheid. Afgesplitst uit
   accounts.js; crypto komt uit ./kluis, de Postgres-spiegel uit ./mirror. */
const S = require('./state');
const kluis = require('./kluis');
const gebonden = require('./gebonden'); // kluis, gebonden aan (kolom, rij-id)
const mirror = require('./mirror');
const { uitgezet } = require('./sessiegrens');

/* createUser is asynchroon (scrypt in de threadpool); createUserSync bestaat
   voor het opstart-seed en tests, waar blokkeren geen kwaad kan. */
async function createUser(gegevens) {
  return schrijfUser(gegevens, await kluis.hashPassword(gegevens.password));
}
function createUserSync(gegevens) {
  return schrijfUser(gegevens, kluis.hashPasswordSync(gegevens.password));
}
/* Alleen voor de demo-seed; waarom dat mag en waarom het buiten de demostand
   weigert, staat bij kluis.zaaiHash. */
function createUserZaai(gegevens) {
  return schrijfUser(gegevens, kluis.zaaiHash(gegevens.password));
}
/* DE PASOVERGANG MELDEN. Een pas ontstaat hier (schrijfUser) en verandert hier
   (setTier), en nergens anders -- dus hier wordt elke overgang gemeld. Er is EEN
   luisteraar (kern/pasgeschiedenis.js), en die krijgt alleen codenaam en passen:
   de kluis geeft geen naam of adres mee. Een luisteraar die gooit, houdt de
   overgang zelf niet tegen; hij telt wel mee in `pasMeldFouten`, zodat een
   gemiste regel zichtbaar is in plaats van stil. */
let pasLuisteraar = null;
let pasMeldFouten = 0;
/* Is deze codenaam nog ergens aan verbonden? Dan krijgt een nieuw lid hem niet (kern/pay/geldcode.js). */
let codenaamBezet = () => false;
function opCodenaamKeuze(fn) { codenaamBezet = typeof fn === 'function' ? fn : () => false; }
function opPasOvergang(fn) { pasLuisteraar = typeof fn === 'function' ? fn : null; }
function meldPas(u, van, bron) {
  if (!pasLuisteraar || !u) return;
  try { pasLuisteraar({ codenaam: u.codename, van, naar: u.tier, op: new Date().toISOString(), bron }); }
  catch (e) { pasMeldFouten += 1; }
}
const pasMeldStand = () => ({ luisteraar: !!pasLuisteraar, fouten: pasMeldFouten });

function schrijfUser({ email, username, tier, realName, phone }, passwordHash) {
  // 'guest' is de gratis (bestel/betaal) laag: een echt account met paspoort,
  // maar zonder betaalde pas. rtg/lifestyle/business zijn de betaalde passen.
  tier = ['rtg', 'lifestyle', 'business', 'guest'].includes(tier) ? tier : 'rtg';
  const vals = [
    email ? kluis.emailHash(email) : null,
    username || null,
    passwordHash,
    tier,
    null, // wordt samen met de botsingscontrole in dezelfde schrijfzin gekozen
    kluis.enc(realName),
    kluis.enc(email),
    phone ? kluis.enc(phone) : null,
    phone ? kluis.phoneHash(phone) : null,
    new Date().toISOString()
  ];
  const kolommen = 'email_hash, username, password_hash, tier, codename, enc_name, enc_email, enc_phone, phone_hash, created_at';
  // In Postgres-modus geven we een globaal uniek id mee (uit het gereserveerde
  // blok), zodat twee instances nooit hetzelfde id uitdelen. Anders SQLite-autoincrement.
  const id = mirror.nieuwId();
  let newId;
  // De codenaam is een adres voor uitnodigingen: toeval is geen uniciteit.
  // Eén SQLite-schrijfzin controleert én reserveert de naam; een losse SELECT
  // vooraf zou twee schrijvers dezelfde nog vrije naam kunnen laten kiezen.
  for (let poging = 0; poging < 32 && newId == null; poging++) {
    vals[4] = kluis.makeCodename();
    if (codenaamBezet(vals[4])) continue;
    const args = id != null ? [id, ...vals] : vals;
    const info = S.zin(`INSERT INTO users (${id != null ? 'id, ' : ''}${kolommen})
      SELECT ${args.map(() => '?').join(', ')}
      WHERE NOT EXISTS (SELECT 1 FROM users WHERE lower(codename) = lower(?))`).run(...args, vals[4]);
    if (Number(info.changes) > 0) newId = id != null ? id : info.lastInsertRowid;
  }
  if (newId == null) throw Object.assign(new Error('Er kon geen vrije codenaam worden uitgegeven; probeer opnieuw.'),
    { code: 'RTG_CODENAAM_BEZET', status: 503 });
  require('./onderhoud').herzegel(S.huidigeDb(), newId); // id is nu bekend: kolommen eraan binden
  mirror.markUser(newId);
  const nieuw = getUserById(newId);
  meldPas(nieuw, null, 'aanmaak');
  return nieuw;
}
function getUserById(id) { return S.zin('SELECT * FROM users WHERE id = ?').get(id) || null; }
/* MET EEN APENSTAARTJE IS HET EEN E-MAILADRES, en dan telt alleen het adres. Een gebruikersnaam kiest
   iemand zelf: zou dit dan ook daarop zoeken, dan is wie andermans adres als gebruikersnaam koos voor
   het hele huis die ander (ook voor sso, scim en de vraag wie de eigenaar is). */
function findByLogin(login) {
  const v = String(login || '').trim();
  if (!v) return null;
  const byEmail = S.zin('SELECT * FROM users WHERE email_hash = ?').get(kluis.emailHash(v));
  if (byEmail || v.includes('@')) return byEmail || null;
  return S.zin('SELECT * FROM users WHERE lower(username) = lower(?)').get(v) || null;
}
function count() { return S.zin('SELECT COUNT(*) AS c FROM users').get().c; }

/* Herstelkanalen verleggen vraagt de controle van de mens; die poort staat
   samen met de kanaalmutaties en de kluisbinding in ./herstelkanalen. */
const { setPhone, setEmail, renameUser } = require('./herstelkanalen')(getUserById);

/* De pas van een account wijzigen. Dit is de ENIGE manier waarop een account op
   Lifestyle of Business terechtkomt: zelf-registreren levert altijd hooguit RTG
   (zie routes/auth/account.js), en de merkregel eist een menselijk besluit voor
   de betaalde passen. Daarom wordt dit uitsluitend aangeroepen vanuit de
   goedkeuringsflow (kern/aanmeldingen.js beslis), nooit vanuit een client. */
function setTier(id, tier) {
  if (!['rtg', 'lifestyle', 'business', 'guest'].includes(tier)) return null;
  const u = getUserById(id);
  if (!u) return null;
  S.zin('UPDATE users SET tier = ? WHERE id = ?').run(tier, id);
  mirror.markUser(id);
  const na = getUserById(id);
  if (u.tier !== tier) meldPas(na, u.tier, 'besluit');
  return na;
}

/* Een account aan- of uitzetten (in/uit dienst bij een SSO-organisatie).

   Uitzetten is geen wissen: alles blijft staan, er komt alleen niemand meer
   mee binnen. Dat is precies wat je wilt bij uitdiensttreding -- de facturen
   en boekingen van die persoon horen bewaard te blijven, en als het een
   vergissing was, is het met een schakelaar terug te draaien. */
function zetActief(id, aan) {
  const u = getUserById(id);
  if (!u) return null;
  S.zin('UPDATE users SET actief = ? WHERE id = ?').run(aan ? 1 : 0, id);
  mirror.markUser(id);
  return getUserById(id);
}
// wat "uitgezet" is, staat binnen server/accounts/ op een plek: ook de tokens
// lezen het daar (wie het erbuiten zelf vergelijkt: ./sessiegrens.js)
const isActief = (u) => !!u && !uitgezet(u);

/* Wachtwoordonderhoud en sessiegrenzen hebben hun eigen eigenaar. */
const { zetSessiegrens, sluitDemo, setPasswordSync, setPasswordZaai, vernieuwWachtwoordHash } = require('./wachtwoordbeheer')(getUserById);

/* Ontsleutelde naam/e-mail (alleen voor de eigenaar zelf of de backoffice). */
const { realNameOf, emailOf, phoneOf } = gebonden; // lezen zit bij de binding

/* De staatloze tokens, de e-mailbevestiging en het wachtwoord-herstel staan
   in ./tokens.js; ze krijgen getUserById mee en verhuizen mee in de export,
   zodat aanroepers niets merken. */
const { issueToken, verifyToken, apparaatVanToken, sessieVan, trekIn, trekInActie, isIngetrokken, trekInSessie, sessieIngetrokken, wachtIntrekkingen, issueActionToken, verifyActionToken,
  setEmailVerified, createReset, findByReset, consumeReset, setPassword,
  maakSessiereferentie, controleerSessiereferentie, sessiereferentieActueel } = require('./tokens').maakTokens(getUserById);

// De clientprojectie kan geen account wijzigen of token uitgeven.
const { publicUser, pseudoniemProfiel, heetZo } = require('./profiel')({ realNameOf, emailOf, phoneOf });

/* Ledendossier, verificatie en AVG-vergetelheid wonen in ./dossier.js. */
const dossier = require('./dossier').maakDossier(getUserById);
const { getMemberState, saveMemberState, wijzigMemberState, setVerification, wijzigVerificatie, listByVerification, verificatieWiswerk,
  conversations, ledenRegisterRijen, deleteUser } = dossier;

const { findByPublicMail, reservePublicMail } = require('./publiekmail')({ getUserById, getMemberState, saveMemberState });

module.exports = {
  createUser, createUserSync, createUserZaai, getUserById, findByLogin, count, publicUser, pseudoniemProfiel, heetZo,
  /* uit ./publiekmail.js -- hier doorgegeven zodat de gevel (accounts/index.js)
     en alle bestaande aanroepers niets merken van de opsplitsing. */
  findByPublicMail, reservePublicMail,
  renameUser, setTier, opPasOvergang, opCodenaamKeuze, pasMeldStand, zetActief, isActief, realNameOf, emailOf, phoneOf, setPhone, setEmail,
  zetSessiegrens, sluitDemo,
  issueToken, verifyToken, apparaatVanToken, sessieVan, trekIn, trekInActie, isIngetrokken, trekInSessie, sessieIngetrokken, wachtIntrekkingen, issueActionToken, verifyActionToken,
  maakSessiereferentie, controleerSessiereferentie, sessiereferentieActueel,
  setEmailVerified, createReset, findByReset, consumeReset, setPassword, setPasswordSync, setPasswordZaai, vernieuwWachtwoordHash,
  ...dossier
};

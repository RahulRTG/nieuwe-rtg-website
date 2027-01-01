/* Kern-module "webauthn": passkeys. Leden loggen in met vingerafdruk, gezicht
   of hardwaresleutel in plaats van een wachtwoord: phishingbestendig, en er
   valt serverzijdig niets te stelen (wij bewaren alleen PUBLIEKE sleutels).

   Draait op de eigen WebAuthn-laag (server/webauthn.js): geen eigen crypto, maar
   de bekende protocolstappen op Node's crypto (SHA-256 + ECDSA/RSA/Ed25519-
   verificatie) plus een kleine CBOR-lezer. Zo verdwijnt @simplewebauthn/server
   als dependency zonder dat er ook maar iets aan crypto zelf geschreven is.
   Challenges leven kort en alleen in RAM; de credentials (publieke sleutel +
   teller) staan per account in de database, zonder enige echte naam erbij.

   maakWebauthn(state) volgt het vaste kern-patroon. */

const { generateRegistrationOptions, verifyRegistrationResponse,
  generateAuthenticationOptions, verifyAuthenticationResponse } = require('../webauthn');
const { maakCeremonieOpslag } = require('./webauthn-ceremonie');
const crypto = require('crypto');

const SLEUTELS_MAX = 8;                 // passkeys per account
const RP_NAAM = 'Rahul Travel Group';

function maakWebauthn({ db, accounts, schoon, bewerkCollectie }) {
  const ceremonies = maakCeremonieOpslag();
  const { bewerk, bewijsVan, bevestig } = require('./webauthn-vastlegging')({ bewerkCollectie });
  const b64 = buf => Buffer.from(buf).toString('base64url');
  const vanB64 = s => new Uint8Array(Buffer.from(String(s), 'base64url'));
  const eigen = require('./eigencollectie')({ db, domein: 'kern/webauthn', bezit: { webauthn: 'kaart', webauthnSpoor: 'kaart' } });

  // lezen schept niets: bak() gaf een 500 op de 1e passkey onder PG
  const kijkLijsten = () => eigen.kijk('webauthn');
  const credsVan = userId => kijkLijsten()[userId] || [];
  function zetChallenge(sleutel, challenge, extra) {
    ceremonies.zet(sleutel, challenge, extra);
  }
  function pakChallenge(sleutel) {
    return ceremonies.pak(sleutel);
  }

  /* Registreren (een nieuwe passkey aan het eigen account) staat in
     ./webauthn-registratie.js; daar staat ook waarom elke uitdaging een DOEL
     draagt. `publiekeLijst` gaat mee als getter: hij wordt hieronder pas gemaakt. */
  const { regOpties, regMaak } = require('./webauthn-registratie')({
    generateRegistrationOptions, verifyRegistrationResponse, credsVan, zetChallenge, pakChallenge,
    bewerk, b64, schoon, SLEUTELS_MAX, RP_NAAM, publiekeLijst: (u, r) => publiekeLijst(u, r) });

  /* ---- inloggen met een passkey ---- */
  const loginNaam = login => String(login || '').trim().toLowerCase();
  /* Zonder naam zegt het toestel van wie het is: een vindbare sleutel geeft altijd terug wat hij bij de
     registratie kreeg ('rtg-' + account). Dat is een aanwijzing en geen bewijs: de sleutel moet in de lijst van
     dat account staan, en pas de handtekening telt. Een eigen index in het geheugen van dit proces zou een
     passkey van een andere server niet kennen; zoeken langs alle accounts zou iedereen laten wachten. */
  function vindCredential(antwoord) {
    const hint = antwoord && antwoord.response && antwoord.response.userHandle;
    const wie = /^rtg-(\d{1,15})$/.exec(typeof hint === 'string' ? Buffer.from(hint, 'base64url').toString() : '');
    const cred = wie && credsVan(wie[1]).find(c => c.id === antwoord.id);
    const user = cred && accounts.getUserById(wie[1]);
    return user ? { user, cred } : { user: null, cred: null };
  }
  async function loginOpties(login, hostnaam) {
    const naam = loginNaam(login);
    const user = naam ? accounts.findByLogin(naam) : null;
    const creds = user ? credsVan(user.id) : [];
    // Zonder login blijft allowCredentials leeg: de authenticator kiest dan
    // zelf een vindbare sleutel voor dit domein. Met een login blijft de oude
    // gerichte route beschikbaar voor bestaande, niet-vindbare passkeys.
    let toegestaan = creds.map(c => ({ id: c.id }));
    // De oude, gerichte route geeft altijd exact acht ids terug. Zo verraadt
    // een antwoord niet of het genoemde account bestaat of hoeveel sleutels
    // eraan hangen; alleen de authenticator weet welke id echt van hem is.
    if (naam) while (toegestaan.length < SLEUTELS_MAX)
      toegestaan.push({ id: crypto.randomBytes(32).toString('base64url') });
    const opties = await generateAuthenticationOptions({
      rpID: hostnaam, userVerification: 'required',
      allowCredentials: toegestaan
    });
    const ceremonie = crypto.randomBytes(24).toString('base64url');
    zetChallenge('login:' + ceremonie, opties.challenge, { login: naam });
    return { status: 200, opties, ceremonie };
  }
  async function loginMaak(login, ceremonie, antwoord, origin, hostnaam) {
    const id = String(ceremonie || '');
    const aanvraag = /^[A-Za-z0-9_-]{32}$/.test(id) ? pakChallenge('login:' + id) : null;
    const naam = loginNaam(login);
    if (!aanvraag || aanvraag.login !== naam) return { status: 400, error: 'De aanvraag is verlopen; probeer het opnieuw.' };
    const challenge = aanvraag.challenge;
    const gevonden = naam
      ? { user: accounts.findByLogin(naam), cred: null }
      : vindCredential(antwoord);
    const user = gevonden.user;
    const cred = naam ? (user ? credsVan(user.id).find(c => c.id === (antwoord && antwoord.id)) : null) : gevonden.cred;
    if (!cred) return { status: 401, error: 'Onbekende passkey voor dit account.' };
    const pasToe = bewijsVan(cred);
    let uit;
    try {
      uit = await verifyAuthenticationResponse({ response: antwoord, expectedChallenge: challenge,
        expectedOrigin: origin, expectedRPID: hostnaam,
        credential: { id: cred.id, publicKey: vanB64(cred.publicKey), counter: cred.counter || 0, transports: cred.transports },
        requireUserVerification: true });
    } catch (e) { return { status: 401, error: e.vervang || 'De passkey kon niet worden geverifieerd.' }; }
    if (!uit.verified) return { status: 401, error: 'De passkey kon niet worden geverifieerd.' };
    if (!await bevestig(user.id, pasToe, uit.authenticationInfo.newCounter))
      return { status: 401, error: 'De passkey is gewijzigd of ingetrokken; begin opnieuw.' };
    /* WELKE sleutel inlogde, gaat mee terug. De route leidt daar een stabiele
       apparaatsleutel uit af (kern/isolatie/apparaatsleutel.js) -- dit is de
       enige plek in het huis waar een geverifieerd toestelkenmerk bestaat, en
       hij werd tot nu toe weggegooid. Let op: het veld `apparaat` op een
       credential betekent iets ANDERS (single- of multiDevice uit de
       registratie) en mag hier niet mee worden verward. */
    return { status: 200, ok: true, user, credentialId: cred.id };
  }

  /* De stap-op-ceremonie (een handeling bevestigen in plaats van inloggen)
     staat in ./webauthn-stapop.js; daar staat ook waarom die ceremonie aan een
     DOEL hangt en niet alleen aan een account. */
  const { stapOpOpties, stapOpMaak } = require('./webauthn-stapop')({
    credsVan, zetChallenge, pakChallenge, vanB64, bewijsVan, bevestig,
    generateAuthenticationOptions, verifyAuthenticationResponse });
  // twee poorten, een motor; woordenlijsten in ./webauthn-acties.js
  const aCtx = { crypto, generateAuthenticationOptions, verifyAuthenticationResponse,
    credsVan, zetChallenge, pakChallenge, vanB64, bewijsVan, bevestig };
  const A = require('./webauthn-acties'), poort = require('./webauthn-actie');
  const { webauthnActieNodig, webauthnActieOpties, webauthnActieMaak } = poort(aCtx, A.PIN_ACTIES);
  const zwaar = poort(aCtx, A.ZWARE_ACTIES);

  /* Beheer (welke sleutels heeft dit account, en wat is er weggehaald) staat in
     ./webauthn-beheer.js -- zie de kop daar voor de naad en voor het spoor. */
  const { publiekeLijst, weg, spoorLees } = require('./webauthn-beheer')({
    bewerk, credsVan, spoorKijk: () => eigen.kijk('webauthnSpoor') });

  const { webauthn, pinBeveiliging, zwaarBeveiliging } = require('./webauthn-poorten')({
    regOpties, regMaak, loginOpties, loginMaak, publiekeLijst, spoorLees, weg,
    actieNodig: webauthnActieNodig,
    actieOpties: webauthnActieOpties,
    actieMaak: webauthnActieMaak,
    zwaarNodig: zwaar.webauthnActieNodig,
    zwaarOpties: zwaar.webauthnActieOpties,
    zwaarMaak: zwaar.webauthnActieMaak
  });

  return { webauthnRegOpties: regOpties, webauthnRegMaak: regMaak, webauthnLoginOpties: loginOpties,
    webauthnLoginMaak: loginMaak, webauthnLijst: user => ({ status: 200, sleutels: publiekeLijst(user), spoor: spoorLees(user) }),
    webauthnWeg: weg, webauthnStapOpOpties: stapOpOpties, webauthnStapOpMaak: stapOpMaak,
    webauthnSpoor: spoorLees,
    webauthnAantal: user => (user ? credsVan(user.id).length : 0),
    webauthnActieNodig, webauthnActieOpties, webauthnActieMaak, webauthn, pinBeveiliging,
    zwaarBeveiliging };
}

module.exports = { maakWebauthn, maakCeremonieOpslag };
